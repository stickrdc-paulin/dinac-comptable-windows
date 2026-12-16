import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteRh } from "@/lib/roles";
import { createEcritureEquilibree } from "@/lib/accounting";
import { query } from "@/lib/db";

/**
 * Comptabilise un lot de paiements RH validés :
 * Débit compte de charge (ex. 641) / Crédit compte de règlement (ex. 421 ou 512).
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteRh(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const ids: string[] = Array.isArray(body?.paiementIds)
    ? body.paiementIds.map((x: unknown) => String(x))
    : [];
  const compteChargeId = String(body?.compteChargeId || "").trim();
  const compteReglementId = String(body?.compteReglementId || "").trim();
  const dateEcriture = String(body?.dateEcriture || "").trim();
  const journalCode = String(body?.journalCode || "OD").trim() || "OD";
  const axeProjetId = body?.axeProjetId
    ? String(body.axeProjetId).trim()
    : "";

  if (!ids.length || !compteChargeId || !compteReglementId || !dateEcriture) {
    return NextResponse.json(
      {
        erreur:
          "Paiements, compte de charge, compte de règlement et date d’écriture requis.",
      },
      { status: 400 }
    );
  }

  const rows = await query<{
    id: string;
    libelle: string;
    montant: string;
    statut: string;
    ecriture_id: string | null;
    agent_nom: string;
    periode: string;
  }>(
    `SELECT p.id, p.libelle, p.montant::text, p.statut, p.ecriture_id,
            a.nom AS agent_nom, p.periode
     FROM rh_paiements p
     JOIN rh_agents a ON a.id = p.agent_id
     WHERE p.id = ANY($1::uuid[])`,
    [ids]
  );

  if (rows.rows.length !== ids.length) {
    return NextResponse.json({ erreur: "Un paiement est introuvable." }, { status: 404 });
  }
  for (const r of rows.rows) {
    if (r.statut !== "valide") {
      return NextResponse.json(
        { erreur: `Le paiement « ${r.libelle} » n’est pas au statut Validé.` },
        { status: 400 }
      );
    }
    if (r.ecriture_id) {
      return NextResponse.json(
        { erreur: `Le paiement « ${r.libelle} » est déjà comptabilisé.` },
        { status: 400 }
      );
    }
  }

  const total = rows.rows.reduce((s, r) => s + Number(r.montant), 0);
  if (!(total > 0)) {
    return NextResponse.json({ erreur: "Montant total invalide." }, { status: 400 });
  }

  const libelle = `RH paiements ${rows.rows[0].periode} (${rows.rows.length} ligne${
    rows.rows.length > 1 ? "s" : ""
  })`;

  try {
    const ecriture = await createEcritureEquilibree({
      journalCode,
      dateEcriture,
      piece: `RH-${rows.rows[0].periode}`,
      libelle,
      lignes: [
        {
          compteId: compteChargeId,
          libelle,
          debit: total,
          credit: 0,
        },
        {
          compteId: compteReglementId,
          libelle,
          debit: 0,
          credit: total,
        },
      ],
      utilisateurId: user.id,
      axeProjetId: axeProjetId || undefined,
      motifAbsencePiece: "Comptabilisation RH",
      pieceJustifieeAbsence: true,
    });

    await query(
      `UPDATE rh_paiements
       SET statut = 'paye',
           ecriture_id = $2,
           date_paiement = $3::date,
           modifie_le = NOW()
       WHERE id = ANY($1::uuid[])`,
      [ids, ecriture.id, dateEcriture]
    );

    await query(
      `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
       VALUES ($1, 'comptabilisation', 'rh_paiement', $2, $3::jsonb)`,
      [
        user.id,
        ecriture.id,
        JSON.stringify({ paiementIds: ids, total, periode: rows.rows[0].periode }),
      ]
    );

    return NextResponse.json({
      ecriture,
      total,
      paiements: ids.length,
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    const map: Record<string, string> = {
      ECRITURE_NON_EQUILIBREE:
        "Écriture refusée : pièce non équilibrée (débit ≠ crédit).",
      BILAN_DESEQUILIBRE:
        "Écriture refusée : elle déséquilibrerait le bilan (actif ≠ passif).",
      LIGNE_INVALIDE: "Lignes d’écriture invalides.",
      AUCUN_EXERCICE: "Aucun exercice ouvert.",
      JOURNAL_INCONNU: "Journal inconnu (utiliser OD).",
      COMPTE_NON_AUTORISE: "Compte non autorisé ou inactif.",
      AXE_PROJET_REQUIS:
        "Axe projet requis pour comptabiliser (profil projet de développement).",
    };
    let erreur = map[msg] || msg;
    if (msg.startsWith("COMPTE_INACTIF:")) {
      erreur = `Compte inactif ${msg.slice("COMPTE_INACTIF:".length)} — réactivation requise.`;
    } else if (msg.startsWith("COMPTE_HORS_BILAN:")) {
      erreur = `Compte hors bilan ${msg.slice("COMPTE_HORS_BILAN:".length)}.`;
    }
    return NextResponse.json({ erreur }, { status: 400 });
  }
}
