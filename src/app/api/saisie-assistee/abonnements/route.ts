import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { dateIsoValide, lignesValides, type PeriodiciteAbonnement } from "@/lib/saisie-assistee";
import { erreurJson, exigerJournalSaisie, exigerSaisie, lirePiece } from "@/lib/saisie-assistee-api";

const PERIODES: PeriodiciteAbonnement[] = ["mensuel", "trimestriel", "annuel"];

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  await ensureSycebnlSchema();
  const res = await query(
    `SELECT id, libelle, journal_code, periodicite, date_prochaine::text, date_fin::text, actif
     FROM abonnements_ecriture ORDER BY date_prochaine, libelle`
  );
  return NextResponse.json({ abonnements: res.rows });
}

export async function POST(req: Request) {
  const acces = await exigerSaisie();
  if (acces.erreur) return acces.erreur;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const piece = lirePiece(body);
  const refusJournal = await exigerJournalSaisie(acces.user, piece.journalCode);
  if (refusJournal) return refusJournal;
  const periodicite = String(body?.periodicite || "") as PeriodiciteAbonnement;
  if (!PERIODES.includes(periodicite)) {
    return NextResponse.json({ erreur: "Périodicité : mensuel, trimestriel ou annuel." }, { status: 400 });
  }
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
  const dateProchaine = String(body?.dateProchaine || piece.dateEcriture);
  if (!dateIsoValide(dateProchaine)) {
    return NextResponse.json({ erreur: "La première échéance est obligatoire." }, { status: 400 });
  }
  try {
    await ensureSycebnlSchema();
    const res = await query<{ id: string }>(
      `INSERT INTO abonnements_ecriture (
         libelle, journal_code, periodicite, date_prochaine, date_fin, lignes,
         axe_projet_id, axe_fonds_id, axe_bailleur_id, budget_ligne_id, motif_absence, cree_par
       ) VALUES ($1,$2,$3,$4::date,$5::date,$6::jsonb,$7,$8,$9,$10,$11,$12)
       RETURNING id`,
      [
        piece.libelle,
        piece.journalCode,
        periodicite,
        dateProchaine,
        body?.dateFin ? String(body.dateFin) : null,
        JSON.stringify(piece.lignes),
        piece.axeProjetId || null,
        piece.axeFondsId || null,
        piece.axeBailleurId || null,
        piece.budgetLigneId || null,
        piece.motifAbsence || "Abonnement comptable",
        acces.user.id,
      ]
    );
    return NextResponse.json({ id: res.rows[0].id }, { status: 201 });
  } catch (e) {
    return erreurJson(e);
  }
}
