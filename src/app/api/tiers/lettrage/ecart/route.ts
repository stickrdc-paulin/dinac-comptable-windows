import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  createEcritureEquilibree,
  getMouvementsTiers,
} from "@/lib/accounting";
import { CANAL_JOURNAL } from "@/lib/canal-journal";
import { query } from "@/lib/db";
import {
  analyserSelectionLettrage,
  COMPTE_ECART_CHARGE,
  COMPTE_ECART_PRODUIT,
  dateEcartDansExercice,
  mouvementLettrageDepuisLigne,
} from "@/lib/lettrage-auto";
import { getExerciceCourant } from "@/lib/exercice";
import { canEcrireDirectement, canWriteMetier } from "@/lib/roles";
import { normalizeDevise, roundMoney } from "@/lib/currency";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteMetier(user.role) || !canEcrireDirectement(user.role)) {
    return NextResponse.json(
      {
        erreur:
          "L’écart de lettrage écrit dans les livres. Il est réservé à l’ordonnateur et au validateur.",
      },
      { status: 403 }
    );
  }
  const body = await req.json().catch(() => null);
  const tiersId = String(body?.tiersId || "").trim();
  const ligneIds: string[] = Array.isArray(body?.ligneIds)
    ? body.ligneIds.map(String)
    : [];
  const code = String(body?.code || "")
    .trim()
    .toUpperCase()
    .slice(0, 12);
  const seuil = body?.seuilEcart == null ? 1 : Number(body.seuilEcart);
  if (!tiersId || ligneIds.length < 2 || !code) {
    return NextResponse.json(
      { erreur: "Sélection, tiers et code de lettrage requis." },
      { status: 400 }
    );
  }

  const tiers = await query<{
    id: string;
    code: string;
    nom: string;
    compte_id: string | null;
  }>(`SELECT id, code, nom, compte_id FROM tiers WHERE id = $1`, [tiersId]);
  if (!tiers.rows[0]) {
    return NextResponse.json({ erreur: "Tiers introuvable." }, { status: 404 });
  }

  const mouvements = await getMouvementsTiers({
    tiersId,
    compteId: tiers.rows[0].compte_id || undefined,
  });
  const selection = mouvements.rows.filter((m) => ligneIds.includes(m.ligne_id));
  if (selection.length !== ligneIds.length) {
    return NextResponse.json(
      { erreur: "Certaines lignes n’appartiennent pas à ce tiers." },
      { status: 400 }
    );
  }
  if (selection.some((m) => String(m.lettrage || "").trim())) {
    return NextResponse.json(
      { erreur: "Une ligne sélectionnée est déjà lettrée." },
      { status: 409 }
    );
  }

  const groupes = analyserSelectionLettrage(
    mouvements.rows.map(mouvementLettrageDepuisLigne),
    ligneIds,
    Number.isFinite(seuil) ? seuil : 1
  ).filter((g) => g.ecritureEcart);
  if (groupes.length !== 1) {
    return NextResponse.json(
      {
        erreur:
          "L’écart de règlement doit concerner une seule devise, et rester dans le seuil indiqué.",
      },
      { status: 400 }
    );
  }
  const groupe = groupes[0];
  const proposition = groupe.ecritureEcart;
  if (!proposition) {
    return NextResponse.json({ erreur: "Aucun écart à enregistrer." }, { status: 400 });
  }

  const comptes = await query<{ id: string; numero: string }>(
    `SELECT id, numero FROM comptes
     WHERE numero IN ($1, $2) AND actif = TRUE`,
    [COMPTE_ECART_CHARGE, COMPTE_ECART_PRODUIT]
  );
  const compteEcart = comptes.rows.find((c) => c.numero === proposition.compteEcart);
  const compteTiersId =
    tiers.rows[0].compte_id ||
    (
      await query<{ compte_id: string }>(
        `SELECT compte_id FROM lignes_ecriture WHERE id = $1`,
        [groupe.ligneIds[0]]
      )
    ).rows[0]?.compte_id;
  if (!compteEcart || !compteTiersId) {
    return NextResponse.json(
      { erreur: "Compte d’écart ou compte du tiers introuvable." },
      { status: 400 }
    );
  }

  const axes = await query<{ axe_projet_id: string | null }>(
    `SELECT axe_projet_id FROM lignes_ecriture
     WHERE id = ANY($1::uuid[]) AND axe_projet_id IS NOT NULL
     LIMIT 1`,
    [groupe.ligneIds]
  );
  const axeProjetId = axes.rows[0]?.axe_projet_id || null;
  if (!axeProjetId) {
    return NextResponse.json(
      { erreur: "Axe projet obligatoire pour l’écriture d’écart." },
      { status: 400 }
    );
  }
  const lignesBudget = await query<{ budget_ligne_id: string | null }>(
    `SELECT DISTINCT budget_ligne_id::text
     FROM lignes_ecriture
     WHERE id = ANY($1::uuid[]) AND budget_ligne_id IS NOT NULL`,
    [groupe.ligneIds]
  );
  const budgetLigneId =
    lignesBudget.rows.length === 1 ? lignesBudget.rows[0].budget_ligne_id : null;

  const exercice = await getExerciceCourant();
  if (!exercice) {
    return NextResponse.json({ erreur: "Aucun exercice ouvert." }, { status: 400 });
  }
  const dateEcriture = dateEcartDansExercice(
    selection.map((m) => m.date_ecriture),
    exercice.dateDebut,
    exercice.dateFin
  );
  const devise = normalizeDevise(groupe.devise);
  const montant = roundMoney(proposition.montant);
  const debitTiers = proposition.sens === "produit" ? montant : 0;
  const creditTiers = proposition.sens === "charge" ? montant : 0;

  try {
    const created = await createEcritureEquilibree({
      canal: CANAL_JOURNAL,
      journalCode: "OD",
      dateEcriture,
      libelle: `Écart de règlement — ${tiers.rows[0].code} ${tiers.rows[0].nom}`,
      utilisateurId: user.id,
      axeProjetId,
      budgetLigneId: budgetLigneId || undefined,
      requireBudgetLigne: Boolean(budgetLigneId),
      horsBudget: !budgetLigneId,
      pieceJustifieeAbsence: true,
      motifAbsencePiece: budgetLigneId
        ? "Écart de règlement constaté au lettrage du tiers"
        : "Écart de règlement hors budget — ligne non unique sur les mouvements lettrés",
      skipAutoNeutralisation: true,
      lignes: [
        {
          compteId: compteTiersId,
          libelle: proposition.libelle,
          debit: debitTiers,
          credit: creditTiers,
          tiersId,
          devise,
        },
        {
          compteId: compteEcart.id,
          libelle: proposition.libelle,
          debit: creditTiers,
          credit: debitTiers,
          devise,
        },
      ],
    });

    const nouvelle = await query<{ id: string }>(
      `SELECT id FROM lignes_ecriture
       WHERE ecriture_id = $1 AND compte_id = $2
       LIMIT 1`,
      [created.id, compteTiersId]
    );
    const aLettrer = [...groupe.ligneIds];
    if (nouvelle.rows[0]) aLettrer.push(nouvelle.rows[0].id);
    await query(
      `UPDATE lignes_ecriture
       SET lettrage = $1
       WHERE id = ANY($2::uuid[])`,
      [code, aLettrer]
    );
    await query(
      `INSERT INTO journal_audit (utilisateur_id, action, entite, detail)
       VALUES ($1, 'lettrage_ecart', 'lettrage', $2::jsonb)`,
      [
        user.id,
        JSON.stringify({
          tiersId,
          code,
          ligneIds: aLettrer,
          ecritureId: created.id,
          montant,
          devise,
        }),
      ]
    );
    return NextResponse.json({
      ok: true,
      ecritureId: created.id,
      numero: created.numero,
      code,
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    const lisible =
      msg === "REEVAL_USD_APRES"
        ? "La réévaluation des devises est déjà enregistrée. Aucune nouvelle pièce USD n’est acceptée sur cet exercice."
        : msg;
    return NextResponse.json(
      { erreur: `Écriture d’écart refusée : ${lisible}` },
      { status: 400 }
    );
  }
}
