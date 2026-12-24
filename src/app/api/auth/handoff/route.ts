import { NextResponse } from "next/server";
import {
  handoffNativeSession,
  parseClientCategorie,
  SessionLimitError,
} from "@/lib/auth";

/**
 * Cookie web → Bearer pour ouvrir l’app Android/Windows déjà installée.
 * POST /api/auth/handoff → { token, expire_le, openUrl, utilisateur }
 * Body optionnel : { client: 'android'|'desktop' }
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const client = String(
    (body as { client?: string })?.client || "android"
  ).toLowerCase();
  const clientCategorie = parseClientCategorie(client);

  try {
    const result = await handoffNativeSession(req, {
      clientCategorie,
      livresDeclares: true,
    });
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
  } catch (e) {
    if (e instanceof SessionLimitError) {
      return NextResponse.json(
        {
          erreur: e.message,
          code: "SESSION_LIMIT",
          categories: e.categories,
        },
        { status: 409 }
      );
    }
    throw e;
  }
}
