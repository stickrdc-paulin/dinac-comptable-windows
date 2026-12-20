import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { insererBrouillard } from "@/lib/saisie-assistee-db";
import { erreurJson, exigerJournalSaisie, exigerSaisie, lirePiece } from "@/lib/saisie-assistee-api";

export async function GET(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  await ensureSycebnlSchema();
  const res = await query(
    `SELECT id, origine, journal_code, date_ecriture::text, piece, libelle, statut, lignes,
            motif_absence, piece_jointe_nom
     FROM brouillard_ecritures
     WHERE statut = 'brouillon'
     ORDER BY date_ecriture, cree_le`
  );
  return NextResponse.json({ brouillard: res.rows });
}

export async function POST(req: Request) {
  const acces = await exigerSaisie();
  if (acces.erreur) return acces.erreur;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const piece = lirePiece(body);
  const refusJournal = await exigerJournalSaisie(acces.user, piece.journalCode);
  if (refusJournal) return refusJournal;
  try {
    const id = await insererBrouillard(piece, {
      origine: "manuel",
      utilisateurId: acces.user.id,
    });
    return NextResponse.json({ id, livres: false }, { status: 201 });
  } catch (e) {
    return erreurJson(e);
  }
}
