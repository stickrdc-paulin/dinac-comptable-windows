import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteRh } from "@/lib/roles";
import { query } from "@/lib/db";

/**
 * Rattache des paiements RH validés à une écriture déjà saisie
 * dans le journal unique. Ne crée aucune pièce.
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
  const ecritureId = String(body?.ecritureId || "").trim();
  if (!ids.length || !ecritureId) {
    return NextResponse.json(
      { erreur: "Paiements et identifiant d’écriture requis." },
      { status: 400 }
    );
  }

  const piece = await query<{
    id: string;
    numero: number;
    date_ecriture: string;
    total_debit: string;
    total_641: string;
  }>(
    `SELECT e.id, e.numero, e.date_ecriture::text,
            COALESCE(SUM(l.debit), 0)::text AS total_debit,
            COALESCE(SUM(
              CASE WHEN c.numero LIKE '641%' THEN l.debit - l.credit ELSE 0 END
            ), 0)::text AS total_641
     FROM ecritures e
     LEFT JOIN lignes_ecriture l ON l.ecriture_id = e.id
     LEFT JOIN comptes c ON c.id = l.compte_id
     WHERE e.id = $1
     GROUP BY e.id`,
    [ecritureId]
  );
  if (!piece.rows[0]) {
    return NextResponse.json(
      { erreur: "Écriture introuvable. Saisissez-la d’abord dans le journal." },
      { status: 404 }
    );
  }

  const rows = await query<{
    id: string;
    libelle: string;
    montant: string;
    statut: string;
    ecriture_id: string | null;
    periode: string;
  }>(
    `SELECT id, libelle, montant::text, statut, ecriture_id, periode
     FROM rh_paiements
     WHERE id = ANY($1::uuid[])`,
    [ids]
  );
  if (rows.rows.length !== ids.length) {
    return NextResponse.json(
      { erreur: "Un paiement est introuvable." },
      { status: 404 }
    );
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
        { erreur: `Le paiement « ${r.libelle} » est déjà lié à une écriture.` },
        { status: 400 }
      );
    }
  }

  const total = rows.rows.reduce((s, r) => s + Number(r.montant), 0);
  const charge = Number(piece.rows[0].total_641);
  const debit = Number(piece.rows[0].total_debit);
  const montantPiece = Math.abs(charge) > 0.009 ? charge : debit;
  if (Math.abs(montantPiece - total) > 0.009) {
    return NextResponse.json(
      {
        erreur: `Le montant de rémunération de l’écriture (${montantPiece}) ne correspond pas au total des paiements (${total}).`,
      },
      { status: 400 }
    );
  }

  await query(
    `UPDATE rh_paiements
     SET statut = 'paye',
         ecriture_id = $2,
         date_paiement = $3::date,
         modifie_le = NOW()
     WHERE id = ANY($1::uuid[])`,
    [ids, piece.rows[0].id, piece.rows[0].date_ecriture]
  );

  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
     VALUES ($1, 'liaison', 'rh_paiement', $2, $3::jsonb)`,
    [
      user.id,
      piece.rows[0].id,
      JSON.stringify({
        paiementIds: ids,
        total,
        periode: rows.rows[0].periode,
        numero: piece.rows[0].numero,
      }),
    ]
  );

  return NextResponse.json({
    ecriture: { id: piece.rows[0].id, numero: piece.rows[0].numero },
    total,
    paiements: ids.length,
  });
}
