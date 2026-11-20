import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canManageUsers, isRole, ROLE_LABELS, type Role } from "@/lib/roles";
import { query } from "@/lib/db";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canManageUsers(user.role)) {
    return NextResponse.json(
      { erreur: "Seul l’administrateur peut changer un rôle." },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  const userId = String(body?.userId || "").trim();
  const nouveauRole = String(body?.role || "").trim();

  if (!userId || !isRole(nouveauRole)) {
    return NextResponse.json(
      { erreur: "Utilisateur ou rôle invalide." },
      { status: 400 }
    );
  }

  const cible = await query<{
    id: string;
    login: string;
    role: Role;
  }>(`SELECT id, login, role FROM utilisateurs WHERE id = $1`, [userId]);
  const row = cible.rows[0];
  if (!row) {
    return NextResponse.json({ erreur: "Utilisateur introuvable." }, { status: 404 });
  }

  if (row.id === user.id && nouveauRole !== "administrateur") {
    return NextResponse.json(
      {
        erreur:
          "Vous ne pouvez pas retirer votre propre rôle administrateur.",
      },
      { status: 400 }
    );
  }

  if (row.role === nouveauRole) {
    return NextResponse.json({
      utilisateur: {
        id: row.id,
        login: row.login,
        role: row.role,
        label: ROLE_LABELS[row.role],
      },
      inchange: true,
    });
  }

  const updated = await query<{ id: string; login: string; role: Role }>(
    `UPDATE utilisateurs
     SET role = $2, modifie_le = NOW()
     WHERE id = $1
     RETURNING id, login, role`,
    [userId, nouveauRole]
  );

  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
     VALUES ($1, 'changement_role', 'utilisateur', $2, $3::jsonb)`,
    [
      user.id,
      userId,
      JSON.stringify({
        login: row.login,
        ancien: row.role,
        nouveau: nouveauRole,
      }),
    ]
  );

  const u = updated.rows[0];
  return NextResponse.json({
    utilisateur: {
      id: u.id,
      login: u.login,
      role: u.role,
      label: ROLE_LABELS[u.role],
    },
  });
}
