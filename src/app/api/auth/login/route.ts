import { NextResponse } from "next/server";
import { loginWithPassword, parseClientCategorie } from "@/lib/auth";

/** Clients natifs : Bearer token (pas de cookie WebView). */
function isNativeClient(client: string) {
  return ["desktop", "android", "windows", "mobile", "ios"].includes(client);
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const loginName = String(body?.login || "");
  const password = String(body?.password || "");
  const client = String(body?.client || "web").toLowerCase();
  if (!loginName || !password) {
    return NextResponse.json(
      { erreur: "Identifiant et mot de passe requis." },
      { status: 400 }
    );
  }
  const native = isNativeClient(client);
  const clientCategorie = parseClientCategorie(client);
  const outcome = await loginWithPassword(loginName, password, {
    setCookie: !native,
    clientCategorie,
    livresDeclares: body?.livres === true || body?.livres === "true",
  });

  if (!outcome.ok) {
    const f = outcome.failure;
    if (f.kind === "pending") {
      return NextResponse.json(
        {
          erreur:
            "Compte en attente de validation par un Ordonnateur. Aucun accès tant que le compte n’est pas validé et qu’un rôle n’a pas été attribué.",
          code: "EN_ATTENTE",
          email: f.email || undefined,
        },
        { status: 403 }
      );
    }
    if (f.kind === "refuse") {
      return NextResponse.json(
        {
          erreur:
            "Inscription refusée par l’Ordonnateur. Contactez l’administration DINAC.",
          code: "REFUSE",
        },
        { status: 403 }
      );
    }
    if (f.kind === "google_only") {
      return NextResponse.json(
        {
          erreur:
            "Ce compte utilise Gmail. Cliquez sur « Continuer avec Google ».",
          code: "GOOGLE_ONLY",
        },
        { status: 401 }
      );
    }
    if (f.kind === "session_limit") {
      return NextResponse.json(
        {
          erreur: f.message,
          code: "SESSION_LIMIT",
          categories: f.categories,
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { erreur: "Identifiants incorrects." },
      { status: 401 }
    );
  }

  const result = outcome.result;
  const payload: Record<string, unknown> = {
    utilisateur: result.user,
    livre: result.user.livre,
    peut_choisir_livre: result.user.peutChoisirLivre,
  };
  if (native) {
    payload.token = result.token;
    payload.expire_le = result.expireLe;
  }
  return NextResponse.json(payload);
}
