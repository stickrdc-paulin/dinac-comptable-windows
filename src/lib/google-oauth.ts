import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { publicOrigin } from "./public-url";

export type GoogleProfile = {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
};

export type OAuthClientKind = "web" | "desktop" | "android";

const STATE_TTL_MS = 15 * 60 * 1000;

function authSecret() {
  return process.env.AUTH_SECRET || process.env.GOOGLE_CLIENT_SECRET || "";
}

export function googleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

export function googleRedirectUri(req: Request): string {
  const explicit = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (explicit) return explicit;
  return `${publicOrigin(req)}/api/auth/google/callback`;
}

export function parseOAuthClient(raw: string | null | undefined): OAuthClientKind {
  const c = String(raw || "web").toLowerCase();
  if (c === "desktop" || c === "windows") return "desktop";
  if (c === "android" || c === "mobile") return "android";
  return "web";
}

type StatePayload = {
  n: string;
  c: OAuthClientKind;
  exp: number;
  l?: boolean;
};

export function buildOAuthState(
  client: OAuthClientKind,
  livres = false
): string {
  const payload: StatePayload = {
    n: randomBytes(16).toString("hex"),
    c: client,
    exp: Date.now() + STATE_TTL_MS,
    l: livres === true,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", authSecret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function parseOAuthState(
  state: string | null
):
  | { ok: true; client: OAuthClientKind; livres: boolean }
  | { ok: false; erreur: string } {
  if (!state || !state.includes(".")) {
    return { ok: false, erreur: "État OAuth manquant." };
  }
  const [body, sig] = state.split(".");
  if (!body || !sig) {
    return { ok: false, erreur: "État OAuth invalide." };
  }
  const expected = createHmac("sha256", authSecret())
    .update(body)
    .digest("base64url");
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return { ok: false, erreur: "État OAuth falsifié." };
    }
  } catch {
    return { ok: false, erreur: "État OAuth falsifié." };
  }
  try {
    const payload = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8")
    ) as StatePayload;
    if (!payload?.exp || payload.exp < Date.now()) {
      return { ok: false, erreur: "État OAuth expiré — recommencez." };
    }
    return {
      ok: true,
      client: parseOAuthClient(payload.c),
      livres: payload.l === true,
    };
  } catch {
    return { ok: false, erreur: "État OAuth illisible." };
  }
}

export function googleAuthorizeUrl(
  req: Request,
  client: OAuthClientKind,
  livres = false
): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
    redirect_uri: googleRedirectUri(req),
    response_type: "code",
    scope: "openid email profile",
    access_type: "online",
    include_granted_scopes: "true",
    prompt: "select_account",
    state: buildOAuthState(client, livres),
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleCode(
  req: Request,
  code: string
): Promise<GoogleProfile> {
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
      client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
      redirect_uri: googleRedirectUri(req),
      grant_type: "authorization_code",
    }),
  });
  const tokenData = (await tokenRes.json().catch(() => ({}))) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(
      tokenData.error_description ||
        tokenData.error ||
        "Échange du code Google impossible."
    );
  }

  const infoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  const info = (await infoRes.json().catch(() => ({}))) as {
    sub?: string;
    email?: string;
    email_verified?: boolean | string;
    name?: string;
  };
  if (!infoRes.ok || !info.sub || !info.email) {
    throw new Error("Profil Google incomplet.");
  }
  const verified =
    info.email_verified === true || info.email_verified === "true";
  if (!verified) {
    throw new Error("Adresse Gmail non vérifiée chez Google.");
  }

  return {
    sub: String(info.sub),
    email: String(info.email).trim().toLowerCase(),
    emailVerified: true,
    name: String(info.name || info.email).trim() || String(info.email),
  };
}

/** Deep link natif après OAuth (Windows / Android). */
export function nativeDeepLink(opts: {
  status: "ok" | "pending" | "refuse" | "domain_refuse" | "error";
  token?: string;
  expireLe?: string;
  email?: string;
  message?: string;
}): string {
  if (opts.status === "ok" && opts.token) {
    return (
      `dinac://open?token=${encodeURIComponent(opts.token)}` +
      `&expire_le=${encodeURIComponent(opts.expireLe || "")}`
    );
  }
  const q = new URLSearchParams({ status: opts.status });
  if (opts.email) q.set("email", opts.email);
  if (opts.message) q.set("message", opts.message);
  return `dinac://auth?${q.toString()}`;
}
