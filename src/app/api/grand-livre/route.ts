import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getGrandLivre } from "@/lib/accounting";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const compteId = searchParams.get("compteId") || undefined;
  const dateDebut = searchParams.get("debut") || undefined;
  const dateFin = searchParams.get("fin") || undefined;
  const exerciceId = searchParams.get("exerciceId") || undefined;
  const res = await getGrandLivre({
    compteId,
    dateDebut,
    dateFin,
    exerciceId,
    axeProjetId: searchParams.get("projet") || undefined,
    axeFondsId: searchParams.get("fonds") || undefined,
    axeBailleurId: searchParams.get("bailleur") || undefined,
  });
  return NextResponse.json({ mouvements: res.rows });
}
