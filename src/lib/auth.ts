import { cookies, headers } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import type { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { query } from "./db";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";
import { fixerLivreRequete } from "./livres-contexte";
import {
  clientDeclareLivres,
  ENTETE_LIVRES,
  estClientNatif,
  livreAutorisePourLogin,
  livreDefautPourLogin,
  livreEffectifSession,
  peutChoisirLivre,
  peutEcrireDansLivreReel,
  sessionsIllimiteesPourLogin,
  type LivreCode,
} from "./livres";
import type { Role } from "./roles";

export type InscriptionStatut = "en_attente" | "actif" | "refuse";

export type ClientCategorie = "web" | "windows" | "android";

export type SessionUser = {
  id: string;
  login: string;
  nomComplet: string;
  role: Role;
  livre: LivreCode;
  peutChoisirLivre: boolean;
  livresDeclares: boolean;
  clientCategorie: ClientCategorie;
};

export type LoginResult = {
  user: SessionUser;
  token: string;
  expireLe: string;
};

export const CLIENT_CATEGORIE_LABELS: Record<ClientCategorie, string> = {
  web: "navigateur web",
  windows: "application Windows",
  android: "application Android",
};

export type LoginFailure =
  | { kind: "invalid" }
  | { kind: "pending"; email?: string | null }
  | { kind: "refuse"; email?: string | null }
  | { kind: "google_only" }
  | {
      kind: "session_limit";
      message: string;
      categories: ClientCategorie[];
    };

export type PasswordLoginOutcome =
  | { ok: true; result: LoginResult }
  | { ok: false; failure: LoginFailure };

export type GoogleAuthOutcome =
  | { status: "ok"; result: LoginResult }
  | {
      status: "pending";
      email: string;
      nomComplet: string;
      created: boolean;
    }
  | {
      status: "refuse";
      email: string;
      nomComplet: string;
      created: boolean;
    }
  | {
      status: "domain_refuse";
      email: string;
      message: string;
    }
  | {
      status: "session_limit";
      message: string;
      categories: ClientCategorie[];
    };

export class SessionLimitError extends Error {
  categories: ClientCategorie[];
  constructor(message: string, categories: ClientCategorie[]) {
    super(message);
    this.name = "SessionLimitError";
    this.categories = categories;
  }
}

export const SESSION_COOKIE = "dinac_session";
const COOKIE = SESSION_COOKIE;
const DAYS = 7;
const MAX_SESSIONS = 2;

export function parseClientCategorie(
  raw: string | null | undefined
): ClientCategorie {
  const c = String(raw || "web").toLowerCase();
  if (c === "desktop" || c === "windows") return "windows";
  if (c === "android" || c === "mobile" || c === "ios") return "android";
  return "web";
}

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

function sessionUserFromRow(
  user: {
    id: string;
    login: string;
    nom_complet: string;
    role: Role;
    livre?: string | null;
    client_categorie?: string | null;
  },
  livresDeclares: boolean
): SessionUser {
  const categorie = parseClientCategorie(user.client_categorie);
  const declare = categorie === "web" ? true : livresDeclares;
  const livre = livreEffectifSession({
    login: user.login,
    livreSession: user.livre,
    clientCategorie: categorie,
    livresDeclares: declare,
  });
  return {
    id: user.id,
    login: user.login,
    nomComplet: user.nom_complet,
    role: user.role,
    livre,
    peutChoisirLivre: peutChoisirLivre(user.login),
    livresDeclares: declare,
    clientCategorie: categorie,
  };
}

async function declarationLivresDepuisRequete(
  req?: Request
): Promise<boolean> {
  const bearer = await bearerFromIncomingRequest(req);
  if (!bearer) return true;
  if (req) return clientDeclareLivres(req.headers.get(ENTETE_LIVRES));
  try {
    const incoming = await headers();
    return clientDeclareLivres(incoming.get(ENTETE_LIVRES));
  } catch {
    return false;
  }
}

async function userFromRawToken(
  token: string,
  livresDeclares: boolean
): Promise<SessionUser | null> {
  await ensureSycebnlSchema();
  const res = await query<{
    id: string;
    login: string;
    nom_complet: string;
    role: Role;
    actif: boolean;
    livre: string | null;
    client_categorie: string | null;
  }>(
    `SELECT u.id, u.login, u.nom_complet, u.role, u.actif, s.livre, s.client_categorie
     FROM sessions s
     JOIN utilisateurs u ON u.id = s.utilisateur_id
     WHERE s.jeton = $1 AND s.expire_le > NOW()`,
    [hashToken(token)]
  );
  const user = res.rows[0];
  if (!user || !user.actif) return null;
  const session = sessionUserFromRow(user, livresDeclares);
  fixerLivreRequete(session.livre, session.livresDeclares);
  return session;
}

function bearerFromAuthorization(auth: string | null): string | null {
  if (!auth) return null;
  if (!auth.toLowerCase().startsWith("bearer ")) return null;
  const bearer = auth.slice(7).trim();
  return bearer || null;
}

async function bearerFromIncomingRequest(req?: Request): Promise<string | null> {
  if (req) {
    const fromReq = bearerFromAuthorization(req.headers.get("authorization"));
    if (fromReq) return fromReq;
  }
  try {
    const incoming = await headers();
    return bearerFromAuthorization(incoming.get("authorization"));
  } catch {
    return null;
  }
}

/** Extrait le jeton cookie ou Authorization: Bearer (Windows / Android). */
export async function extractSessionToken(
  req?: Request
): Promise<string | null> {
  const bearer = await bearerFromIncomingRequest(req);
  if (bearer) return bearer;
  const jar = await cookies();
  return jar.get(COOKIE)?.value ?? null;
}

async function listActiveSessions(userId: string) {
  await query(
    `DELETE FROM sessions WHERE utilisateur_id = $1 AND expire_le <= NOW()`,
    [userId]
  );
  const res = await query<{
    id: string;
    client_categorie: ClientCategorie;
    expire_le: string;
  }>(
    `SELECT id, client_categorie, expire_le
     FROM sessions
     WHERE utilisateur_id = $1 AND expire_le > NOW()
     ORDER BY cree_le ASC`,
    [userId]
  );
  return res.rows;
}

function sessionLimitMessage(
  kind: "same_category" | "max_reached",
  categorie: ClientCategorie,
  active: ClientCategorie[]
): string {
  const list = active
    .map((c) => CLIENT_CATEGORIE_LABELS[c] || c)
    .join(" + ");
  if (kind === "same_category") {
    return (
      `Vous êtes déjà connecté sur ${CLIENT_CATEGORIE_LABELS[categorie]}. ` +
      `Déconnectez cette session avant d’en ouvrir une autre sur le même type d’appareil. ` +
      `(Sessions actives : ${list || CLIENT_CATEGORIE_LABELS[categorie]}.)`
    );
  }
  return (
    `Maximum ${MAX_SESSIONS} sessions actives, sur des appareils de catégories différentes ` +
    `(ex. Windows + web, ou Android + web). ` +
    `Sessions actuelles : ${list}. Déconnectez-en une avant de continuer.`
  );
}

/**
 * Crée une session.
 * Règles Stick : max 2 sessions ; catégories distinctes (web | windows | android) ;
 * doublon de catégorie ou 3ᵉ session → refus (message clair).
 */
async function createSessionForUser(
  user: {
    id: string;
    login: string;
    nom_complet: string;
    role: Role;
    livre?: string | null;
  },
  options?: {
    setCookie?: boolean;
    auditAction?: string;
    clientCategorie?: ClientCategorie;
    livresDeclares?: boolean;
  }
): Promise<LoginResult> {
  await ensureSycebnlSchema();
  const categorie = options?.clientCategorie || "web";
  const livresDeclares =
    categorie === "web" ? true : options?.livresDeclares === true;
  const active = await listActiveSessions(user.id);
  const categories = active.map((s) => s.client_categorie);

  if (!sessionsIllimiteesPourLogin(user.login)) {
    if (categories.includes(categorie)) {
      throw new SessionLimitError(
        sessionLimitMessage("same_category", categorie, categories),
        categories
      );
    }
    if (active.length >= MAX_SESSIONS) {
      throw new SessionLimitError(
        sessionLimitMessage("max_reached", categorie, categories),
        categories
      );
    }
  }

  const token = randomBytes(32).toString("hex");
  const expire = new Date(Date.now() + DAYS * 24 * 60 * 60 * 1000);
  const expireLe = expire.toISOString();
  const livre = livreEffectifSession({
    login: user.login,
    livreSession: user.livre || livreDefautPourLogin(user.login),
    clientCategorie: categorie,
    livresDeclares,
  });
  await query(
    `INSERT INTO sessions (utilisateur_id, jeton, expire_le, client_categorie, livre, livre_declare)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [user.id, hashToken(token), expireLe, categorie, livre, livresDeclares]
  );
  fixerLivreRequete(livre, livresDeclares);

  if (options?.setCookie !== false) {
    const jar = await cookies();
    jar.set(COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: cookieSecure(),
      path: "/",
      expires: expire,
    });
  }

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
    user: sessionUserFromRow(
      { ...user, livre, client_categorie: categorie },
      livresDeclares
    ),
    token,
    expireLe,
  };
}

export async function loginWithPassword(
  loginName: string,
  password: string,
  options?: {
    setCookie?: boolean;
    clientCategorie?: ClientCategorie;
    livresDeclares?: boolean;
  }
): Promise<PasswordLoginOutcome> {
  const res = await query<{
    id: string;
    login: string;
    nom_complet: string;
    mot_de_passe: string | null;
    role: Role;
    actif: boolean;
    email: string | null;
    auth_provider: string;
    inscription_statut: InscriptionStatut;
  }>(
    `SELECT id, login, nom_complet, mot_de_passe, role, actif,
            email, auth_provider, inscription_statut
     FROM utilisateurs WHERE login = $1`,
    [loginName.trim()]
  );
  const user = res.rows[0];
  if (!user) return { ok: false, failure: { kind: "invalid" } };

  if (user.inscription_statut === "en_attente" || !user.actif) {
    if (user.inscription_statut === "refuse") {
      return {
        ok: false,
        failure: { kind: "refuse", email: user.email },
      };
    }
    if (user.inscription_statut === "en_attente" || !user.actif) {
      return {
        ok: false,
        failure: { kind: "pending", email: user.email },
      };
    }
  }

  if (!user.mot_de_passe) {
    return { ok: false, failure: { kind: "google_only" } };
  }
  const ok = await bcrypt.compare(password, user.mot_de_passe);
  if (!ok) return { ok: false, failure: { kind: "invalid" } };

  try {
    const result = await createSessionForUser(user, {
      setCookie: options?.setCookie,
      auditAction: "connexion",
      clientCategorie: options?.clientCategorie || "web",
      livresDeclares: options?.livresDeclares === true,
    });
    return { ok: true, result };
  } catch (e) {
    if (e instanceof SessionLimitError) {
      return {
        ok: false,
        failure: {
          kind: "session_limit",
          message: e.message,
          categories: e.categories,
        },
      };
    }
    throw e;
  }
}

/** Compat : null si échec (sans distinguer le motif). */
export async function login(
  loginName: string,
  password: string,
  options?: {
    setCookie?: boolean;
    clientCategorie?: ClientCategorie;
    livresDeclares?: boolean;
  }
): Promise<LoginResult | null> {
  const outcome = await loginWithPassword(loginName, password, options);
  return outcome.ok ? outcome.result : null;
}

function loginFromEmail(email: string): string {
  const local = email.split("@")[0] || "user";
  const base = local
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 40);
  return base || "gmail.user";
}

async function uniqueGoogleLogin(email: string): Promise<string> {
  const base = loginFromEmail(email);
  for (let i = 0; i < 40; i++) {
    const candidate = i === 0 ? base : `${base}${i + 1}`;
    const exists = await query<{ id: string }>(
      `SELECT id FROM utilisateurs WHERE login = $1 LIMIT 1`,
      [candidate]
    );
    if (!exists.rows[0]) return candidate;
  }
  return `g${randomBytes(6).toString("hex")}`;
}

/**
 * Connexion / inscription Gmail (chemin Google OAuth).
 * Coexiste avec le chemin UNESCO (code secret e-mail).
 * Nouveau compte → non opérationnel (en_attente). Rôle technique provisoire
 * `consultation` ; l’Ordonnateur attribue le rôle réel à la validation.
 * Compte déjà actif lié → session immédiate (sous réserve des limites sessions).
 */
export async function loginOrRegisterWithGoogle(
  profile: { sub: string; email: string; name: string },
  options?: {
    setCookie?: boolean;
    clientCategorie?: ClientCategorie;
    livresDeclares?: boolean;
  }
): Promise<GoogleAuthOutcome> {
  type UserAuthRow = {
    id: string;
    login: string;
    nom_complet: string;
    role: Role;
    actif: boolean;
    email: string | null;
    inscription_statut: InscriptionStatut;
    google_sub: string | null;
  };

  const bySub = await query<UserAuthRow>(
    `SELECT id, login, nom_complet, role, actif, email, inscription_statut, google_sub
     FROM utilisateurs WHERE google_sub = $1`,
    [profile.sub]
  );
  let user: UserAuthRow | undefined = bySub.rows[0];

  if (!user) {
    const byEmail = await query<UserAuthRow>(
      `SELECT id, login, nom_complet, role, actif, email, inscription_statut, google_sub
       FROM utilisateurs WHERE lower(email) = lower($1)`,
      [profile.email]
    );
    user = byEmail.rows[0];
    if (user && !user.google_sub) {
      await query(
        `UPDATE utilisateurs
         SET google_sub = $2,
             auth_provider = CASE
               WHEN auth_provider = 'password' AND mot_de_passe IS NOT NULL THEN auth_provider
               ELSE 'google'
             END,
             email = COALESCE(email, $3),
             modifie_le = NOW()
         WHERE id = $1`,
        [user.id, profile.sub, profile.email]
      );
    }
  }

  if (!user) {
    const loginName = await uniqueGoogleLogin(profile.email);
    const inserted = await query<{
      id: string;
      login: string;
      nom_complet: string;
      role: Role;
      actif: boolean;
      email: string | null;
      inscription_statut: InscriptionStatut;
    }>(
      `INSERT INTO utilisateurs (
         login, nom_complet, mot_de_passe, role, actif,
         email, google_sub, auth_provider, inscription_statut
       ) VALUES (
         $1, $2, NULL, 'consultation', FALSE,
         $3, $4, 'google', 'en_attente'
       )
       RETURNING id, login, nom_complet, role, actif, email, inscription_statut`,
      [loginName, profile.name, profile.email, profile.sub]
    );
    const created = inserted.rows[0];
    // $1 uuid (utilisateur_id) et $2 text (entite_id) — ne pas réutiliser le même
    // paramètre sinon Postgres 42P08 « uuid versus text ».
    await query(
      `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
       VALUES ($1, 'inscription_google', 'utilisateur', $2, $3::jsonb)`,
      [
        created.id,
        created.id,
        JSON.stringify({
          email: profile.email,
          role_provisoire: "consultation",
          role_attribue_par_admin: false,
          statut: "en_attente",
        }),
      ]
    );
    return {
      status: "pending",
      email: profile.email,
      nomComplet: created.nom_complet,
      created: true,
    };
  }

  if (user.inscription_statut === "refuse") {
    return {
      status: "refuse",
      email: user.email || profile.email,
      nomComplet: user.nom_complet,
      created: false,
    };
  }

  if (user.inscription_statut === "en_attente" || !user.actif) {
    await query(
      `UPDATE utilisateurs
       SET nom_complet = COALESCE(NULLIF($2, ''), nom_complet),
           email = COALESCE(email, $3),
           google_sub = COALESCE(google_sub, $4),
           modifie_le = NOW()
       WHERE id = $1`,
      [user.id, profile.name, profile.email, profile.sub]
    );
    return {
      status: "pending",
      email: user.email || profile.email,
      nomComplet: user.nom_complet,
      created: false,
    };
  }

  await query(
    `UPDATE utilisateurs
     SET nom_complet = COALESCE(NULLIF($2, ''), nom_complet),
         email = COALESCE(email, $3),
         google_sub = COALESCE(google_sub, $4),
         modifie_le = NOW()
     WHERE id = $1`,
    [user.id, profile.name, profile.email, profile.sub]
  );

  try {
    const result = await createSessionForUser(
      {
        id: user.id,
        login: user.login,
        nom_complet: user.nom_complet || profile.name,
        role: user.role,
      },
      {
        setCookie: options?.setCookie,
        auditAction: "connexion_google",
        clientCategorie: options?.clientCategorie || "web",
        livresDeclares: options?.livresDeclares === true,
      }
    );
    return { status: "ok", result };
  } catch (e) {
    if (e instanceof SessionLimitError) {
      return {
        status: "session_limit",
        message: e.message,
        categories: e.categories,
      };
    }
    throw e;
  }
}

export { createSessionForUser };

export type UNESCOAuthOutcome =
  | { status: "ok"; result: LoginResult }
  | {
      status: "pending";
      email: string;
      nomComplet: string;
      created: boolean;
    }
  | {
      status: "refuse";
      email: string;
      nomComplet: string;
      created: boolean;
    }
  | {
      status: "session_limit";
      message: string;
      categories: ClientCategorie[];
    };

/**
 * Après validation du code secret UNESCO :
 * - nouveau compte → demande en_attente (Ordonnateur)
 * - compte actif → session
 * - en_attente / refuse → messages correspondants
 */
export async function loginOrRegisterWithUNESCO(
  profile: { email: string; name: string },
  options?: {
    setCookie?: boolean;
    clientCategorie?: ClientCategorie;
    livresDeclares?: boolean;
  }
): Promise<UNESCOAuthOutcome> {
  type UserAuthRow = {
    id: string;
    login: string;
    nom_complet: string;
    role: Role;
    actif: boolean;
    email: string | null;
    inscription_statut: InscriptionStatut;
  };

  const byEmail = await query<UserAuthRow>(
    `SELECT id, login, nom_complet, role, actif, email, inscription_statut
     FROM utilisateurs WHERE lower(email) = lower($1)`,
    [profile.email]
  );
  const user: UserAuthRow | undefined = byEmail.rows[0];

  if (!user) {
    const loginName = await uniqueGoogleLogin(profile.email);
    const inserted = await query<{
      id: string;
      login: string;
      nom_complet: string;
      role: Role;
      actif: boolean;
      email: string | null;
      inscription_statut: InscriptionStatut;
    }>(
      `INSERT INTO utilisateurs (
         login, nom_complet, mot_de_passe, role, actif,
         email, auth_provider, inscription_statut
       ) VALUES (
         $1, $2, NULL, 'consultation', FALSE,
         $3, 'unesco', 'en_attente'
       )
       RETURNING id, login, nom_complet, role, actif, email, inscription_statut`,
      [loginName, profile.name, profile.email]
    );
    const created = inserted.rows[0];
    await query(
      `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
       VALUES ($1, 'inscription_unesco', 'utilisateur', $2, $3::jsonb)`,
      [
        created.id,
        created.id,
        JSON.stringify({
          email: profile.email,
          role_provisoire: "consultation",
          role_attribue_par_admin: false,
          statut: "en_attente",
        }),
      ]
    );
    return {
      status: "pending",
      email: profile.email,
      nomComplet: created.nom_complet,
      created: true,
    };
  }

  await query(
    `UPDATE utilisateurs
     SET nom_complet = COALESCE(NULLIF($2, ''), nom_complet),
         auth_provider = CASE
           WHEN auth_provider = 'password' AND mot_de_passe IS NOT NULL THEN auth_provider
           WHEN auth_provider = 'google' THEN auth_provider
           ELSE 'unesco'
         END,
         modifie_le = NOW()
     WHERE id = $1`,
    [user.id, profile.name]
  );

  if (user.inscription_statut === "refuse") {
    return {
      status: "refuse",
      email: user.email || profile.email,
      nomComplet: user.nom_complet,
      created: false,
    };
  }

  if (user.inscription_statut === "en_attente" || !user.actif) {
    return {
      status: "pending",
      email: user.email || profile.email,
      nomComplet: user.nom_complet,
      created: false,
    };
  }

  try {
    const result = await createSessionForUser(
      {
        id: user.id,
        login: user.login,
        nom_complet: user.nom_complet || profile.name,
        role: user.role,
      },
      {
        setCookie: options?.setCookie,
        auditAction: "connexion_unesco",
        clientCategorie: options?.clientCategorie || "web",
        livresDeclares: options?.livresDeclares === true,
      }
    );
    return { status: "ok", result };
  } catch (e) {
    if (e instanceof SessionLimitError) {
      return {
        status: "session_limit",
        message: e.message,
        categories: e.categories,
      };
    }
    throw e;
  }
}

/**
 * Session navigateur (cookie) → nouveau Bearer pour l’app native (deep link).
 * Ne réutilise pas le cookie httpOnly côté client.
 */
export async function handoffNativeSession(
  req?: Request,
  options?: { clientCategorie?: ClientCategorie; livresDeclares?: boolean }
): Promise<LoginResult | null> {
  const current = await getCurrentUser(req);
  if (!current) return null;
  return createSessionForUser(
    {
      id: current.id,
      login: current.login,
      nom_complet: current.nomComplet,
      role: current.role,
      livre: current.livre,
    },
    {
      setCookie: false,
      auditAction: "handoff_native",
      clientCategorie: options?.clientCategorie || "android",
      // La session naît du web. Un client natif ancien, sans en-tête, reste en exercice.
      livresDeclares: true,
    }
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
  const livresDeclares = await declarationLivresDepuisRequete(req);
  return userFromRawToken(token, livresDeclares);
}

export async function requireUser(req?: Request) {
  const user = await getCurrentUser(req);
  if (!user) {
    throw new Error("NON_AUTHENTIFIE");
  }
  return user;
}

/** Change le livre de la session courante. Un compte démo reste en exercice. */
export async function changerLivreSession(
  livreDemande: unknown,
  req?: Request
): Promise<SessionUser> {
  const user = await requireUser(req);
  const livre = livreAutorisePourLogin(user.login, livreDemande);
  if (!user.peutChoisirLivre && livre !== "exercice") {
    throw new Error("LIVRE_DEMO_SEULEMENT");
  }
  if (livre === "reel" && !peutEcrireDansLivreReel({ ...user, livre: "reel" })) {
    throw new Error("LIVRE_REEL_REFUSE");
  }
  if (estClientNatif(user.clientCategorie) && !user.livresDeclares) {
    throw new Error("LIVRE_REEL_REFUSE");
  }
  const token = await extractSessionToken(req);
  if (!token) throw new Error("NON_AUTHENTIFIE");
  await query(
    `UPDATE sessions SET livre = $2, livre_declare = TRUE WHERE jeton = $1`,
    [hashToken(token), livre]
  );
  fixerLivreRequete(livre, true);
  return { ...user, livre, livresDeclares: true };
}
