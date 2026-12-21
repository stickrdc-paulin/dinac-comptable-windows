import { NextResponse } from "next/server";
import { abandonnerBrouillons, carteComptes, insererBrouillard, verifierLotSansDoublon } from "@/lib/saisie-assistee-db";
import { parserLotCsv } from "@/lib/saisie-assistee";
import { erreurJson, exigerJournalSaisie, exigerSaisie } from "@/lib/saisie-assistee-api";

export async function POST(req: Request) {
  const acces = await exigerSaisie();
  if (acces.erreur) return acces.erreur;
  const body = (await req.json().catch(() => null)) as {
    texte?: string;
    axeProjetId?: string;
    budgetLigneId?: string;
    confirmerDoublon?: boolean;
  } | null;
  try {
    if (!body?.axeProjetId) {
      return NextResponse.json({ erreur: "Axe projet obligatoire sur chaque écriture." }, { status: 400 });
    }
    if (!body?.budgetLigneId) {
      return NextResponse.json({ erreur: "Ligne budgétaire obligatoire sur chaque écriture." }, { status: 400 });
    }
    const comptes = await carteComptes();
    const lu = parserLotCsv(String(body?.texte || ""), comptes);
    if (lu.erreurs.length > 0) {
      return NextResponse.json({ erreur: lu.erreurs.join(" ") }, { status: 400 });
    }
    const aPlacer = lu.pieces.map((piece) => ({
      journalCode: piece.journalCode,
      dateEcriture: piece.dateEcriture,
      piece: piece.piece,
      libelle: piece.libelle,
      lignes: piece.lignes,
      axeProjetId: body?.axeProjetId,
      budgetLigneId: body?.budgetLigneId,
      motifAbsence: "Saisie par lot",
      confirmerDoublon: body?.confirmerDoublon === true,
    }));
    if (body?.confirmerDoublon !== true) {
      await verifierLotSansDoublon(aPlacer);
    }
    for (const piece of aPlacer) {
      const refusJournal = await exigerJournalSaisie(acces.user, piece.journalCode);
      if (refusJournal) return refusJournal;
    }
    const ids: string[] = [];
    try {
      for (const piece of aPlacer) {
        ids.push(await insererBrouillard(piece, { origine: "lot", utilisateurId: acces.user.id }));
      }
    } catch (e) {
      await abandonnerBrouillons(ids);
      throw e;
    }
    return NextResponse.json({ pieces: ids.length, livres: false }, { status: 201 });
  } catch (e) {
    return erreurJson(e);
  }
}
