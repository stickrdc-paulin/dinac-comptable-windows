import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canManageUsers } from "@/lib/roles";
import {
  enregistrerPortesAutorisees,
  lirePortesAutorisees,
} from "@/lib/droits-journaux";
import { query } from "@/lib/db";

export async function GET(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  const url = new URL(req.url);
  const userId = String(url.searchParams.get("userId") || user.id);
  if (userId !== user.id && !canManageUsers(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  const portes = await lirePortesAutorisees(userId);
  return NextResponse.json({
    userId,
    restreint: Boolean(portes && portes.length > 0),
    journaux: portes || [],
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canManageUsers(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  const body = (await req.json().catch(() => null)) as {
    userId?: string;
    journaux?: string[];
  } | null;
  const userId = String(body?.userId || "").trim();
  if (!userId) {
    return NextResponse.json({ erreur: "Compte manquant." }, { status: 400 });
  }
  const cible = await query<{ id: string; role: string }>(
    `SELECT id, role FROM utilisateurs WHERE id = $1`,
    [userId]
  );
  if (!cible.rows[0]) {
    return NextResponse.json({ erreur: "Compte introuvable." }, { status: 404 });
  }
  const journaux = Array.isArray(body?.journaux) ? body.journaux.map(String) : [];
  const enregistres = await enregistrerPortesAutorisees(userId, journaux);
  return NextResponse.json({
    userId,
    restreint: enregistres.length > 0,
    journaux: enregistres,
  });
}
