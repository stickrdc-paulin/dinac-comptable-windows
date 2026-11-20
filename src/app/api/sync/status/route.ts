import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { SYNC_ENTITIES } from "@/lib/sync";

export async function GET(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  return NextResponse.json({
    ok: true,
    serveur_heure: new Date().toISOString(),
    utilisateur: user,
    sync: {
      entities: [...SYNC_ENTITIES],
      version: 2,
      push: ["comptes", "ecritures", "tiers"],
    },
  });
}
