import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { insererBrouillard } from "@/lib/saisie-assistee-db";
import { dateDuJourLubumbashi, dateIsoValide, deviseNative, type LigneAssistee } from "@/lib/saisie-assistee";
import { erreurJson, exigerJournalSaisie, exigerSaisie } from "@/lib/saisie-assistee-api";

export async function POST(req: Request) {
  const acces = await exigerSaisie();
  if (acces.erreur) return acces.erreur;
  const body = (await req.json().catch(() => null)) as { id?: string; dateEcriture?: string } | null;
  try {
    await ensureSycebnlSchema();
    const res = await query<{
      id: string;
      libelle: string;
      journal_code: string;
      lignes: LigneAssistee[];
      axe_projet_id: string | null;
      axe_fonds_id: string | null;
      axe_bailleur_id: string | null;
      budget_ligne_id: string | null;
      motif_absence: string | null;
    }>(
      `SELECT id, libelle, journal_code, lignes, axe_projet_id, axe_fonds_id, axe_bailleur_id, budget_ligne_id, motif_absence
       FROM modeles_ecriture WHERE id = $1`,
      [String(body?.id || "")]
    );
    const modele = res.rows[0];
    if (!modele) return NextResponse.json({ erreur: "Modèle introuvable." }, { status: 404 });
    if (!modele.budget_ligne_id) {
      return NextResponse.json(
        { erreur: "Ligne budgétaire obligatoire sur chaque écriture." },
        { status: 400 }
      );
    }
    const refusJournal = await exigerJournalSaisie(acces.user, modele.journal_code);
    if (refusJournal) return refusJournal;
    const lignes = (Array.isArray(modele.lignes) ? modele.lignes : []).map((l) => ({
      ...l,
      devise: deviseNative(l.devise),
    }));
    const dateDemandee = String(body?.dateEcriture || "");
    const id = await insererBrouillard(
      {
        journalCode: modele.journal_code,
        dateEcriture: dateIsoValide(dateDemandee) ? dateDemandee : dateDuJourLubumbashi(),
        libelle: modele.libelle,
        lignes,
        axeProjetId: modele.axe_projet_id || undefined,
        axeFondsId: modele.axe_fonds_id || undefined,
        axeBailleurId: modele.axe_bailleur_id || undefined,
        budgetLigneId: modele.budget_ligne_id,
        motifAbsence: modele.motif_absence || "Modèle d’écriture",
      },
      { origine: "modele", origineId: modele.id, utilisateurId: acces.user.id }
    );
    return NextResponse.json({ id }, { status: 201 });
  } catch (e) {
    return erreurJson(e);
  }
}
