import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getExerciceCourant } from "@/lib/exercice";
import { getSoldesFondsParProjets } from "@/lib/projet-fonds";

export const dynamic = "force-dynamic";

/** Disponibles projet natifs USD et CDF, sans contrevaleur. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  const exercice = await getExerciceCourant();
  const soldes = await getSoldesFondsParProjets(exercice?.id || null);
  const fonds: Record<string, { disponibleUsd: number; disponibleCdf: number }> =
    {};
  for (const [id, s] of Object.entries(soldes)) {
    fonds[id] = {
      disponibleUsd: Number(s.natif?.disponibleUsd || 0),
      disponibleCdf: Number(s.natif?.disponibleCdf || 0),
    };
  }
  return NextResponse.json({ fonds });
}
