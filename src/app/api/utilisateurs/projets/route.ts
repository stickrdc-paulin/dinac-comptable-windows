import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canManageUsers } from "@/lib/roles";
import {
  enregistrerProjetsAffectes,
  lireProjetsAffectes,
} from "@/lib/droits-projets";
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
  const projets = await lireProjetsAffectes(userId);
  return NextResponse.json({
    userId,
    projets,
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
    projets?: string[];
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
  if (cible.rows[0].role === "administrateur") {
    return NextResponse.json(
      {
        erreur:
          "L’administrateur voit tous les projets, sans affectation.",
      },
      { status: 400 }
    );
  }
  const projets = Array.isArray(body?.projets) ? body.projets.map(String) : [];
  const enregistres = await enregistrerProjetsAffectes(userId, projets);
  return NextResponse.json({
    userId,
    projets: enregistres,
  });
}
