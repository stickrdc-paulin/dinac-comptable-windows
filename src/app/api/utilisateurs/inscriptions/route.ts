import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { canManageUsers, isRole, ROLE_LABELS, type Role } from "@/lib/roles";

type DemandeRow = {
  id: string;
  login: string;
  nom_complet: string;
  email: string | null;
  role: Role;
  auth_provider: string;
  inscription_statut: string;
  actif: boolean;
  cree_le: string;
};

/** GET — liste des demandes en attente (Ordonnateur). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canManageUsers(user.role)) {
    return NextResponse.json(
      { erreur: "Seul l’Ordonnateur peut voir les demandes d’enregistrement." },
      { status: 403 }
    );
  }

  const res = await query<DemandeRow>(
    `SELECT id, login, nom_complet, email, role, auth_provider,
            inscription_statut, actif, cree_le
     FROM utilisateurs
     WHERE inscription_statut = 'en_attente'
     ORDER BY cree_le ASC`
  );

  return NextResponse.json({
    demandes: res.rows.map((r) => ({
      id: r.id,
      login: r.login,
      nomComplet: r.nom_complet,
      email: r.email,
      roleProvisoire: r.role,
      authProvider: r.auth_provider,
      creeLe: r.cree_le,
    })),
  });
}

/**
 * POST — valider ou refuser.
 * Validation : l’Ordonnateur **doit** attribuer le rôle (pas de rôle opérationnel auto).
 * Body: { userId, action: 'valider'|'refuser', role?: Role }
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canManageUsers(user.role)) {
    return NextResponse.json(
      {
        erreur:
          "Seul l’Ordonnateur peut valider ou refuser une demande d’enregistrement.",
      },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  const userId = String(body?.userId || "").trim();
  const action = String(body?.action || "").trim().toLowerCase();
  const roleRaw = String(body?.role || "").trim();

  if (!userId || (action !== "valider" && action !== "refuser")) {
    return NextResponse.json(
      { erreur: "Paramètres invalides (userId, action)." },
      { status: 400 }
    );
  }

  const cible = await query<DemandeRow>(
    `SELECT id, login, nom_complet, email, role, auth_provider,
            inscription_statut, actif, cree_le
     FROM utilisateurs WHERE id = $1`,
    [userId]
  );
  const row = cible.rows[0];
  if (!row) {
    return NextResponse.json({ erreur: "Utilisateur introuvable." }, { status: 404 });
  }
  if (row.inscription_statut !== "en_attente") {
    return NextResponse.json(
      { erreur: "Cette demande n’est plus en attente." },
      { status: 409 }
    );
  }

  if (action === "refuser") {
    await query(
      `UPDATE utilisateurs
       SET inscription_statut = 'refuse', actif = FALSE, modifie_le = NOW()
       WHERE id = $1`,
      [userId]
    );
    await query(`DELETE FROM sessions WHERE utilisateur_id = $1`, [userId]);
    await query(
      `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
       VALUES ($1, 'inscription_refusee', 'utilisateur', $2, $3::jsonb)`,
      [
        user.id,
        userId,
        JSON.stringify({ login: row.login, email: row.email }),
      ]
    );
    return NextResponse.json({
      ok: true,
      action: "refuser",
      utilisateur: { id: row.id, login: row.login, email: row.email },
    });
  }

  // valider — rôle obligatoire, choisi par l’admin
  if (!isRole(roleRaw)) {
    return NextResponse.json(
      {
        erreur:
          "Choisissez le rôle à attribuer (Ordonnateur, Validateur, Préparateur, Vérificateur ou Lecteur). Aucun rôle opérationnel n’est attribué automatiquement.",
      },
      { status: 400 }
    );
  }
  const role = roleRaw as Role;

  const updated = await query<{
    id: string;
    login: string;
    role: Role;
    email: string | null;
    nom_complet: string;
  }>(
    `UPDATE utilisateurs
     SET inscription_statut = 'actif',
         actif = TRUE,
         role = $2,
         modifie_le = NOW()
     WHERE id = $1
     RETURNING id, login, role, email, nom_complet`,
    [userId, role]
  );
  const u = updated.rows[0];

  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
     VALUES ($1, 'inscription_validee', 'utilisateur', $2, $3::jsonb)`,
    [
      user.id,
      userId,
      JSON.stringify({
        login: u.login,
        email: u.email,
        role,
        label: ROLE_LABELS[role],
      }),
    ]
  );

  return NextResponse.json({
    ok: true,
    action: "valider",
    utilisateur: {
      id: u.id,
      login: u.login,
      nomComplet: u.nom_complet,
      email: u.email,
      role: u.role,
      label: ROLE_LABELS[u.role],
    },
  });
}
