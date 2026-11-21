import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

/** Valide cookie ou Authorization: Bearer — utilisé par l’app après handoff. */
export async function GET(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  return NextResponse.json({ utilisateur: user });
}
