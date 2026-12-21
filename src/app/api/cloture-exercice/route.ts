import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { lireEtatClotureExercice } from "@/lib/cloture-exercice-db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  const url = new URL(req.url);
  const etat = await lireEtatClotureExercice(url.searchParams.get("exercice"));
  return NextResponse.json({
    ...etat,
    enregistre: false,
  });
}
