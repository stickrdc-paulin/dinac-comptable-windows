import { NextResponse } from "next/server";
import { carteComptes, insererBrouillard } from "@/lib/saisie-assistee-db";
import { parserLotCsv } from "@/lib/saisie-assistee";
import { erreurJson, exigerSaisie } from "@/lib/saisie-assistee-api";

export async function POST(req: Request) {
  const acces = await exigerSaisie();
  if (acces.erreur) return acces.erreur;
  const body = (await req.json().catch(() => null)) as {
    texte?: string;
    axeProjetId?: string;
    confirmerDoublon?: boolean;
  } | null;
  try {
    if (!body?.axeProjetId) {
      return NextResponse.json({ erreur: "Axe projet obligatoire sur chaque écriture." }, { status: 400 });
    }
    const comptes = await carteComptes();
    const lu = parserLotCsv(String(body?.texte || ""), comptes);
    if (lu.erreurs.length > 0) {
      return NextResponse.json({ erreur: lu.erreurs.join(" ") }, { status: 400 });
    }
    const ids: string[] = [];
    for (const piece of lu.pieces) {
      ids.push(
        await insererBrouillard(
          {
            journalCode: piece.journalCode,
            dateEcriture: piece.dateEcriture,
            piece: piece.piece,
            libelle: piece.libelle,
            lignes: piece.lignes,
            axeProjetId: body?.axeProjetId,
            motifAbsence: "Saisie par lot",
            confirmerDoublon: body?.confirmerDoublon === true,
          },
          { origine: "lot", utilisateurId: acces.user.id }
        )
      );
    }
    return NextResponse.json({ pieces: ids.length, livres: false }, { status: 201 });
  } catch (e) {
    return erreurJson(e);
  }
}
