import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { lignesValides } from "@/lib/saisie-assistee";
import { erreurJson, exigerJournalSaisie, exigerSaisie, lirePiece } from "@/lib/saisie-assistee-api";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  await ensureSycebnlSchema();
  const res = await query(
    `SELECT id, code, libelle, journal_code, lignes, axe_projet_id, motif_absence
     FROM modeles_ecriture ORDER BY code`
  );
  return NextResponse.json({ modeles: res.rows });
}

export async function POST(req: Request) {
  const acces = await exigerSaisie();
  if (acces.erreur) return acces.erreur;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const piece = lirePiece(body);
  const refusJournal = await exigerJournalSaisie(acces.user, piece.journalCode);
  if (refusJournal) return refusJournal;
  const code = String(body?.code || "").trim().toUpperCase();
  if (!code) return NextResponse.json({ erreur: "Le code du modèle est obligatoire." }, { status: 400 });
  const refus = lignesValides(piece.lignes);
  if (refus) return NextResponse.json({ erreur: refus }, { status: 400 });
  if (!piece.libelle.trim()) {
    return NextResponse.json({ erreur: "Le libellé est obligatoire." }, { status: 400 });
  }
  if (!piece.axeProjetId) {
    return NextResponse.json({ erreur: "Axe projet obligatoire sur chaque écriture." }, { status: 400 });
  }
  if (!piece.budgetLigneId) {
    return NextResponse.json({ erreur: "Ligne budgétaire obligatoire sur chaque écriture." }, { status: 400 });
  }
  try {
    await ensureSycebnlSchema();
    const res = await query<{ id: string }>(
      `INSERT INTO modeles_ecriture (
         code, libelle, journal_code, lignes, axe_projet_id, axe_fonds_id, axe_bailleur_id, budget_ligne_id, motif_absence, cree_par
       ) VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10)
       RETURNING id`,
      [
        code,
        piece.libelle,
        piece.journalCode,
        JSON.stringify(piece.lignes),
        piece.axeProjetId || null,
        piece.axeFondsId || null,
        piece.axeBailleurId || null,
        piece.budgetLigneId || null,
        piece.motifAbsence || null,
        acces.user.id,
      ]
    );
    return NextResponse.json({ id: res.rows[0].id }, { status: 201 });
  } catch (e) {
    return erreurJson(e);
  }
}
