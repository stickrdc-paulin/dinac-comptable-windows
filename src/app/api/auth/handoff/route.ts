import { NextResponse } from "next/server";
import { handoffNativeSession } from "@/lib/auth";

/**
 * Cookie web → Bearer pour ouvrir l’app Android/Windows déjà installée.
 * POST /api/auth/handoff → { token, expire_le, openUrl, utilisateur }
 */
export async function POST(req: Request) {
  const result = await handoffNativeSession(req);
  if (!result) {
    return NextResponse.json(
      { erreur: "Session web requise. Connectez-vous d’abord sur le site." },
      { status: 401 }
    );
  }
  const openUrl =
    `dinac://open?token=${encodeURIComponent(result.token)}` +
    `&expire_le=${encodeURIComponent(result.expireLe)}`;
  return NextResponse.json({
    utilisateur: result.user,
    token: result.token,
    expire_le: result.expireLe,
    openUrl,
  });
}
