import { NextResponse } from "next/server";
import { proposerReleve } from "@/lib/saisie-assistee-db";
import { deviseNative } from "@/lib/saisie-assistee";
import { erreurJson, exigerSaisie } from "@/lib/saisie-assistee-api";

export async function POST(req: Request) {
  const acces = await exigerSaisie();
  if (acces.erreur) return acces.erreur;
  const body = (await req.json().catch(() => null)) as {
    releveId?: string;
    compteContrepartieId?: string;
    devise?: string;
    axeProjetId?: string;
    budgetLigneId?: string;
  } | null;
  try {
    const id = await proposerReleve({
      releveId: String(body?.releveId || ""),
      compteContrepartieId: String(body?.compteContrepartieId || ""),
      devise: deviseNative(body?.devise || "USD"),
      axeProjetId: String(body?.axeProjetId || ""),
      budgetLigneId: String(body?.budgetLigneId || ""),
      utilisateurId: acces.user.id,
    });
    return NextResponse.json({ id, livres: false }, { status: 201 });
  } catch (e) {
    return erreurJson(e);
  }
}
