import { NextResponse } from "next/server";
import { login } from "@/lib/auth";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const loginName = String(body?.login || "");
  const password = String(body?.password || "");
  if (!loginName || !password) {
    return NextResponse.json(
      { erreur: "Identifiant et mot de passe requis." },
      { status: 400 }
    );
  }
  const user = await login(loginName, password);
  if (!user) {
    return NextResponse.json(
      { erreur: "Identifiants incorrects." },
      { status: 401 }
    );
  }
  return NextResponse.json({ utilisateur: user });
}
