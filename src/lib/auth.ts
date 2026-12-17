import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import type { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { query } from "./db";
import type { Role } from "./roles";

export type SessionUser = {
  id: string;
  login: string;
  nomComplet: string;
  role: Role;
};

export type LoginResult = {
  user: SessionUser;
  token: string;
  expireLe: string;
};

export const SESSION_COOKIE = "dinac_session";
const COOKIE = SESSION_COOKIE;
const DAYS = 7;

function cookieSecure() {
  return process.env.NODE_ENV === "production";
}

/** Efface le cookie sur la réponse HTTP (fiable en route handler). */
export function clearSessionCookieOnResponse(res: NextResponse) {
  res.cookies.set(COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(),
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function sessionUserFromRow(user: {
  id: string;
  login: string;
  nom_complet: string;
  role: Role;
}): SessionUser {
  return {
    id: user.id,
    login: user.login,
    nomComplet: user.nom_complet,
    role: user.role,
  };
}

async function userFromRawToken(token: string): Promise<SessionUser | null> {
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
  return sessionUserFromRow(user);
}

/** Extrait le jeton cookie ou Authorization: Bearer */
export async function extractSessionToken(
  req?: Request
): Promise<string | null> {
  if (req) {
    const auth = req.headers.get("authorization");
    if (auth && auth.toLowerCase().startsWith("bearer ")) {
      const bearer = auth.slice(7).trim();
      if (bearer) return bearer;
    }
  }
  const jar = await cookies();
  return jar.get(COOKIE)?.value ?? null;
}

async function createSessionForUser(
  user: { id: string; login: string; nom_complet: string; role: Role },
  options?: { auditAction?: string; clientCategorie?: string }
): Promise<LoginResult> {
  const token = randomBytes(32).toString("hex");
  const expire = new Date(Date.now() + DAYS * 24 * 60 * 60 * 1000);
  const expireLe = expire.toISOString();
  const categorie = options?.clientCategorie || "web";
  // Une seule session active par catégorie (contrainte idx_sessions_user_categorie).
  await query(
    `DELETE FROM sessions
     WHERE utilisateur_id = $1
       AND (client_categorie = $2 OR expire_le <= NOW())`,
    [user.id, categorie]
  );
  await query(
    `INSERT INTO sessions (utilisateur_id, jeton, expire_le, client_categorie)
     VALUES ($1, $2, $3, $4)`,
    [user.id, hashToken(token), expireLe, categorie]
  );

  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
     VALUES ($1, $2, 'utilisateur', $3, $4::jsonb)`,
    [
      user.id,
      options?.auditAction || "connexion",
      user.id,
      JSON.stringify({ login: user.login, client: categorie }),
    ]
  );

  return {
    user: sessionUserFromRow(user),
    token,
    expireLe,
  };
}

/** Pose le cookie de session sur la réponse HTTP (fiable en route handler). */
export function setSessionCookieOnResponse(
  res: NextResponse,
  token: string,
  expireLe: string
) {
  res.cookies.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(),
    path: "/",
    expires: new Date(expireLe),
  });
}

export async function login(
  loginName: string,
  password: string,
  options?: { clientCategorie?: string }
): Promise<LoginResult | null> {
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

  return createSessionForUser(user, {
    auditAction: "connexion",
    clientCategorie: options?.clientCategorie || "web",
  });
}

/**
 * Session navigateur (cookie) → nouveau Bearer pour l’app native (deep link).
 * Ne réutilise pas le cookie httpOnly côté client.
 */
export async function handoffNativeSession(
  req?: Request
): Promise<LoginResult | null> {
  const current = await getCurrentUser(req);
  if (!current) return null;
  return createSessionForUser(
    {
      id: current.id,
      login: current.login,
      nom_complet: current.nomComplet,
      role: current.role,
    },
    { auditAction: "handoff_native", clientCategorie: "windows" }
  );
}

export async function logout(req?: Request) {
  const token = await extractSessionToken(req);
  if (token) {
    await query(`DELETE FROM sessions WHERE jeton = $1`, [hashToken(token)]);
  }
  const jar = await cookies();
  jar.set(COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(),
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });
  jar.delete(COOKIE);
}

export async function getCurrentUser(
  req?: Request
): Promise<SessionUser | null> {
  const token = await extractSessionToken(req);
  if (!token) return null;
  return userFromRawToken(token);
}

export async function requireUser(req?: Request) {
  const user = await getCurrentUser(req);
  if (!user) {
    throw new Error("NON_AUTHENTIFIE");
  }
  return user;
}
