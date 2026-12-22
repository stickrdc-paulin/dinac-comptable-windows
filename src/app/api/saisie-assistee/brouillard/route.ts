import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import {
  completerComptesBrouillard,
  insererBrouillard,
} from "@/lib/saisie-assistee-db";
import { erreurJson, exigerJournalSaisie, exigerSaisie, lirePiece } from "@/lib/saisie-assistee-api";
import { alerteDepassementBudget } from "@/lib/budget-saisie";
import {
  filtrerBrouillardPourProjets,
  idsProjetsRestriction,
} from "@/lib/droits-projets";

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
  const ids = await idsProjetsRestriction();
  const lignes = await completerComptesBrouillard(
    res.rows as { lignes?: { axeProjetId?: string | null; axe_projet_id?: string | null }[] }[]
  );
  return NextResponse.json({
    brouillard: filtrerBrouillardPourProjets(lignes, ids),
  });
}

export async function POST(req: Request) {
  const acces = await exigerSaisie();
  if (acces.erreur) return acces.erreur;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const piece = lirePiece(body);
  const refusJournal = await exigerJournalSaisie(acces.user, piece.journalCode);
  if (refusJournal) return refusJournal;
  const dupliquerId = body?.dupliquerEcritureId
    ? String(body.dupliquerEcritureId)
    : "";
  if (dupliquerId && !piece.budgetLigneId) {
    await ensureSycebnlSchema();
    const orig = await query<{ budget_ligne_id: string | null }>(
      `SELECT budget_ligne_id::text
       FROM lignes_ecriture
       WHERE ecriture_id = $1
       ORDER BY id
       LIMIT 1`,
      [dupliquerId]
    );
    if (!orig.rows[0]) {
      return NextResponse.json({ erreur: "Pièce d’origine introuvable." }, { status: 400 });
    }
    if (orig.rows[0].budget_ligne_id) {
      piece.budgetLigneId = orig.rows[0].budget_ligne_id;
    } else {
      return NextResponse.json(
        {
          erreur:
            "La pièce d’origine n’a pas de ligne budgétaire. Choisissez une ligne avant de la dupliquer.",
        },
        { status: 400 }
      );
    }
  }
  try {
    const id = await insererBrouillard(piece, {
      origine: "manuel",
      utilisateurId: acces.user.id,
    });
    const alerteDepassement = await alerteDepassementBudget({
      axeProjetId: piece.axeProjetId,
      budgetLigneId: piece.budgetLigneId,
      lignes: piece.lignes,
    });
    return NextResponse.json({ id, livres: false, alerteDepassement }, { status: 201 });
  } catch (e) {
    return erreurJson(e);
  }
}
