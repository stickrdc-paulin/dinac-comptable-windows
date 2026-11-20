import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { query } from "./db";
import type { Role } from "./roles";

export type SessionUser = {
  id: string;
  login: string;
  nomComplet: string;
  role: Role;
};

const COOKIE = "dinac_session";
const DAYS = 7;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function login(
  loginName: string,
  password: string
): Promise<SessionUser | null> {
  const res = await query<{
    id: string;
    login: string;
    nom_complet: string;
    mot_de_passe: string;
    role: Role;
    actif: boolean;
  }>(
    `SELECT id, login, nom_complet, mot_de_passe, role, actif
     FROM utilisateurs WHERE login = $1`,
    [loginName.trim()]
  );
  const user = res.rows[0];
  if (!user || !user.actif) return null;
  const ok = await bcrypt.compare(password, user.mot_de_passe);
  if (!ok) return null;

  const token = randomBytes(32).toString("hex");
  const expire = new Date(Date.now() + DAYS * 24 * 60 * 60 * 1000);
  await query(
    `INSERT INTO sessions (utilisateur_id, jeton, expire_le)
     VALUES ($1, $2, $3)`,
    [user.id, hashToken(token), expire.toISOString()]
  );

  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expire,
  });

  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
     VALUES ($1, 'connexion', 'utilisateur', $2, $3::jsonb)`,
    [user.id, user.id, JSON.stringify({ login: user.login })]
  );

  return {
    id: user.id,
    login: user.login,
    nomComplet: user.nom_complet,
    role: user.role,
  };
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    await query(`DELETE FROM sessions WHERE jeton = $1`, [hashToken(token)]);
  }
  jar.delete(COOKIE);
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;

  const res = await query<{
    id: string;
    login: string;
    nom_complet: string;
    role: Role;
    actif: boolean;
  }>(
    `SELECT u.id, u.login, u.nom_complet, u.role, u.actif
     FROM sessions s
     JOIN utilisateurs u ON u.id = s.utilisateur_id
     WHERE s.jeton = $1 AND s.expire_le > NOW()`,
    [hashToken(token)]
  );
  const user = res.rows[0];
  if (!user || !user.actif) return null;
  return {
    id: user.id,
    login: user.login,
    nomComplet: user.nom_complet,
    role: user.role,
  };
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("NON_AUTHENTIFIE");
  }
  return user;
}
