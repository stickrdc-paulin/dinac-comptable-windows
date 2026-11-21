import { NextResponse } from "next/server";
import { login } from "@/lib/auth";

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
  const result = await login(loginName, password, {
    // Cookie uniquement pour le navigateur ; Android/Desktop utilisent Bearer.
    setCookie: !native,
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
  return NextResponse.json(payload);
}
