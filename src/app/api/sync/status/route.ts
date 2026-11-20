import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

export async function GET(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  return NextResponse.json({
    ok: true,
    serveur_heure: new Date().toISOString(),
    utilisateur: user,
    sync: { entities: ["comptes"], version: 1 },
  });
}
