import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getBalance } from "@/lib/accounting";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const res = await getBalance({
    dateDebut: searchParams.get("debut") || undefined,
    dateFin: searchParams.get("fin") || undefined,
    exerciceId: searchParams.get("exerciceId") || undefined,
    axeProjetId: searchParams.get("projet") || undefined,
    axeFondsId: searchParams.get("fonds") || undefined,
    axeBailleurId: searchParams.get("bailleur") || undefined,
    strictDates: true,
  });
  return NextResponse.json({ balance: res.rows });
}
