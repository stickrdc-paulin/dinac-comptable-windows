import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canValiderPaie, canWriteRh } from "@/lib/roles";
import { isRhStatut, type RhStatut } from "@/lib/rh";
import { query } from "@/lib/db";
import { refusLiaisonSalaire } from "@/lib/rh-paie-rdc";
import { assertProjetEcritureAutorise } from "@/lib/droits-projets";

const TRANSITIONS: Record<RhStatut, RhStatut[]> = {
  prepare: ["valide", "annule"],
  valide: ["paye", "prepare", "annule"],
  paye: [],
  annule: ["prepare"],
};

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteRh(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const statut = body?.statut != null ? String(body.statut) : null;
  const notes = body?.notes !== undefined ? String(body.notes || "").trim() || null : undefined;
  const datePaiement =
    body?.datePaiement !== undefined || body?.date_paiement !== undefined
      ? String(body?.datePaiement || body?.date_paiement || "") || null
      : undefined;

  const cur = await query<{ id: string; statut: RhStatut; ecriture_id: string | null }>(
    `SELECT id, statut, ecriture_id FROM rh_paiements WHERE id = $1`,
    [id]
  );
  if (!cur.rows[0]) {
    return NextResponse.json({ erreur: "Paiement introuvable." }, { status: 404 });
  }

  if (statut != null) {
    if (!isRhStatut(statut)) {
      return NextResponse.json({ erreur: "Statut invalide." }, { status: 400 });
    }
    if (!TRANSITIONS[cur.rows[0].statut].includes(statut)) {
      return NextResponse.json(
        {
          erreur: `Transition ${cur.rows[0].statut} → ${statut} non autorisée.`,
        },
        { status: 400 }
      );
    }
    if ((statut === "valide" || statut === "paye") && !canValiderPaie(user.role)) {
      return NextResponse.json(
        {
          erreur:
            "La validation du paiement est réservée à l’ordonnateur et au validateur. Le préparateur prépare le paiement.",
        },
        { status: 403 }
      );
    }
    if (statut === "paye" && !cur.rows[0].ecriture_id) {
      return NextResponse.json(
        {
          erreur:
            "Marquer payé est interdit sans écriture liée. Saisissez la pièce dans le journal, puis liez-la.",
        },
        { status: 400 }
      );
    }
    if (statut === "paye" && cur.rows[0].ecriture_id) {
      const lignes = await query<{
        numero: string;
        classe: number;
        devise: string;
        axe_projet_id: string | null;
        budget_ligne_id: string | null;
      }>(
        `SELECT c.numero, c.classe, COALESCE(NULLIF(TRIM(l.devise), ''), 'CDF') AS devise,
                l.axe_projet_id::text, l.budget_ligne_id::text
         FROM lignes_ecriture l
         JOIN comptes c ON c.id = l.compte_id
         WHERE l.ecriture_id = $1`,
        [cur.rows[0].ecriture_id]
      );
      const paiement = await query<{
        devise: string;
        axe_projet_id: string | null;
      }>(
        `SELECT COALESCE(p.devise, a.devise, 'CDF') AS devise,
                a.axe_projet_id::text AS axe_projet_id
         FROM rh_paiements p
         JOIN rh_agents a ON a.id = p.agent_id
         WHERE p.id = $1`,
        [id]
      );
      const refus = refusLiaisonSalaire({
        devisePaiement: paiement.rows[0]?.devise || "CDF",
        projetFiche: paiement.rows[0]?.axe_projet_id,
        lignes: lignes.rows.map((l) => ({
          numero: l.numero,
          classe: Number(l.classe || 0),
          devise: l.devise,
          axeProjetId: l.axe_projet_id,
          budgetLigneId: l.budget_ligne_id,
        })),
      });
      if (refus) {
        return NextResponse.json({ erreur: refus }, { status: 400 });
      }
      if (paiement.rows[0]?.axe_projet_id) {
        try {
          await assertProjetEcritureAutorise(
            user.id,
            lignes.rows.map((l) => l.axe_projet_id)
          );
        } catch (e) {
          const msg = e instanceof Error ? e.message : "Projet non autorisé pour ce compte.";
          return NextResponse.json({ erreur: msg }, { status: 403 });
        }
      }
    }
  }

  const res = await query(
    `UPDATE rh_paiements
     SET statut = COALESCE($2, statut),
         notes = CASE WHEN $3::boolean THEN $4 ELSE notes END,
         date_paiement = CASE
           WHEN $2 = 'paye' THEN COALESCE($5::date, CURRENT_DATE)
           WHEN $5::text IS NOT NULL THEN $5::date
           ELSE date_paiement
         END,
         modifie_le = NOW()
     WHERE id = $1
     RETURNING id, agent_id, periode, type_element, libelle, montant::text,
               statut, date_prevue::text, date_paiement::text, notes, ecriture_id`,
    [
      id,
      statut,
      notes !== undefined,
      notes ?? null,
      datePaiement ?? null,
    ]
  );

  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
     VALUES ($1, 'modification', 'rh_paiement', $2, $3::jsonb)`,
    [
      user.id,
      id,
      JSON.stringify({
        ancien: cur.rows[0].statut,
        nouveau: res.rows[0].statut,
      }),
    ]
  );
  return NextResponse.json({ paiement: res.rows[0] });
}
