import { NextResponse } from "next/server";
import { login, setSessionCookieOnResponse } from "@/lib/auth";

/** Clients natifs : Bearer token (pas de cookie WebView). */
function isNativeClient(client: string) {
  return ["desktop", "android", "windows", "mobile", "ios"].includes(client);
}

function clientCategorie(client: string): "web" | "windows" | "android" {
  if (client === "android" || client === "mobile" || client === "ios") {
    return "android";
  }
  if (client === "desktop" || client === "windows") {
    return "windows";
  }
  return "web";
}

export async function POST(req: Request) {
  try {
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
    const result = await login(loginName, password, {
      clientCategorie: clientCategorie(client),
    });
    if (!result) {
      return NextResponse.json(
        { erreur: "Identifiants incorrects." },
        { status: 401 }
      );
    }
    const payload: Record<string, unknown> = {
      utilisateur: result.user,
    };
    if (native) {
      payload.token = result.token;
      payload.expire_le = result.expireLe;
    }
    const res = NextResponse.json(payload);
    if (!native) {
      setSessionCookieOnResponse(res, result.token, result.expireLe);
    }
    return res;
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("LOGIN_ERROR", msg);
    return NextResponse.json(
      { erreur: `Erreur connexion: ${msg}`, code: "LOGIN_CRASH" },
      { status: 500 }
    );
  }
}
