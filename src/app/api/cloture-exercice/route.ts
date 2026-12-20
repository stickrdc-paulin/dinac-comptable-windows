import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { lireEtatClotureExercice } from "@/lib/cloture-exercice-db";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  const etat = await lireEtatClotureExercice();
  return NextResponse.json({
    ...etat,
    enregistre: false,
  });
}
