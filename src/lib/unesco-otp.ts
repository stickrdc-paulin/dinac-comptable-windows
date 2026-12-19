import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { query } from "./db";
import { sendMail, mailConfigured } from "./mail";
import {
  isUNESCOEmail,
  UNESCO_EMAIL_REFUS_MESSAGE,
} from "./unesco-email";
import type { ClientCategorie } from "./auth";
// type-only import — pas de cycle runtime avec auth.ts

const CODE_TTL_MS = 15 * 60 * 1000;
const MAX_SEND_PER_HOUR = 5;
const MAX_VERIFY_ATTEMPTS = 5;

function authPepper(): string {
  return process.env.AUTH_SECRET || process.env.GOOGLE_CLIENT_SECRET || "dinac";
}

export function hashAuthCode(email: string, code: string): string {
  return createHash("sha256")
    .update(`${authPepper()}|${email.trim().toLowerCase()}|${code}`)
    .digest("hex");
}

function codesEqual(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a);
    const bb = Buffer.from(b);
    if (ba.length !== bb.length) return false;
    return timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

function generateCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export type UnescoStartResult =
  | { ok: true; email: string; expireLe: string; message: string }
  | { ok: false; erreur: string; code?: string };

export async function startUNESCOCode(opts: {
  email: string;
  nomComplet?: string;
  clientCategorie?: ClientCategorie;
}): Promise<UnescoStartResult> {
  const email = String(opts.email || "")
    .trim()
    .toLowerCase();
  if (!email || !email.includes("@")) {
    return { ok: false, erreur: "Indiquez une adresse e-mail UNESCO valide." };
  }
  if (!isUNESCOEmail(email)) {
    return {
      ok: false,
      erreur: UNESCO_EMAIL_REFUS_MESSAGE,
      code: "domaine",
    };
  }
  if (!mailConfigured()) {
    return {
      ok: false,
      erreur:
        "Envoi d’e-mail non configuré sur le serveur. Contactez l’administrateur STICK.",
      code: "mail",
    };
  }

  const recent = await query<{ n: string }>(
    `SELECT COUNT(*)::text AS n FROM auth_codes
     WHERE lower(email) = lower($1)
       AND cree_le > NOW() - INTERVAL '1 hour'`,
    [email]
  );
  if (Number(recent.rows[0]?.n || 0) >= MAX_SEND_PER_HOUR) {
    return {
      ok: false,
      erreur:
        "Trop de codes demandés pour cette adresse. Réessayez dans une heure.",
      code: "rate",
    };
  }

  const code = generateCode();
  const expire = new Date(Date.now() + CODE_TTL_MS);
  const nom = String(opts.nomComplet || "")
    .trim()
    .slice(0, 120);
  const categorie = opts.clientCategorie || "web";

  await query(
    `INSERT INTO auth_codes (email, code_hash, nom_complet, client_categorie, expire_le)
     VALUES ($1, $2, $3, $4, $5)`,
    [email, hashAuthCode(email, code), nom || null, categorie, expire.toISOString()]
  );

  const subject = "DINAC — votre code secret";
  const text =
    `Bonjour${nom ? ` ${nom}` : ""},\n\n` +
    `Votre code secret DINAC Comptable est : ${code}\n\n` +
    `Il expire dans 15 minutes.\n` +
    `Si vous n’avez pas demandé ce code, ignorez ce message.\n\n` +
    `— DINAC Comptable (STICK RDC)`;
  const html =
    `<p>Bonjour${nom ? ` <strong>${escapeHtml(nom)}</strong>` : ""},</p>` +
    `<p>Votre code secret DINAC Comptable est :</p>` +
    `<p style="font-size:1.6rem;font-weight:700;letter-spacing:0.2em">${code}</p>` +
    `<p>Il expire dans <strong>15 minutes</strong>.</p>` +
    `<p>Si vous n’avez pas demandé ce code, ignorez ce message.</p>` +
    `<p>— DINAC Comptable (STICK RDC)</p>`;

  try {
    await sendMail({ to: email, subject, text, html });
  } catch (e) {
    console.error("[unesco-otp] sendMail", e);
    return {
      ok: false,
      erreur:
        "Impossible d’envoyer le code à cette boîte pour le moment. Réessayez plus tard.",
      code: "send",
    };
  }

  return {
    ok: true,
    email,
    expireLe: expire.toISOString(),
    message:
      `Un code secret a été envoyé à ${email}. ` +
      `Saisissez-le ci-dessous pour confirmer votre adresse UNESCO.`,
  };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export type UnescoVerifyLookup = {
  id: string;
  email: string;
  code_hash: string;
  nom_complet: string | null;
  client_categorie: ClientCategorie;
  tentatives: number;
  expire_le: string;
};

export async function consumeUNESCOCode(opts: {
  email: string;
  code: string;
}): Promise<
  | { ok: true; email: string; nomComplet: string; clientCategorie: ClientCategorie }
  | { ok: false; erreur: string; code?: string }
> {
  const email = String(opts.email || "")
    .trim()
    .toLowerCase();
  const code = String(opts.code || "")
    .trim()
    .replace(/\s+/g, "");
  if (!isUNESCOEmail(email)) {
    return { ok: false, erreur: UNESCO_EMAIL_REFUS_MESSAGE, code: "domaine" };
  }
  if (!/^\d{6}$/.test(code)) {
    return {
      ok: false,
      erreur: "Le code doit comporter 6 chiffres.",
      code: "format",
    };
  }

  const res = await query<UnescoVerifyLookup>(
    `SELECT id, email, code_hash, nom_complet, client_categorie, tentatives, expire_le
     FROM auth_codes
     WHERE lower(email) = lower($1)
       AND consomme_le IS NULL
       AND expire_le > NOW()
     ORDER BY cree_le DESC
     LIMIT 1`,
    [email]
  );
  const row = res.rows[0];
  if (!row) {
    return {
      ok: false,
      erreur: "Aucun code valide. Demandez un nouveau code.",
      code: "missing",
    };
  }
  if (row.tentatives >= MAX_VERIFY_ATTEMPTS) {
    return {
      ok: false,
      erreur: "Trop d’essais incorrects. Demandez un nouveau code.",
      code: "locked",
    };
  }

  const expected = hashAuthCode(email, code);
  if (!codesEqual(expected, row.code_hash)) {
    await query(
      `UPDATE auth_codes SET tentatives = tentatives + 1 WHERE id = $1`,
      [row.id]
    );
    return {
      ok: false,
      erreur: "Code incorrect. Vérifiez votre boîte UNESCO.",
      code: "invalid",
    };
  }

  await query(
    `UPDATE auth_codes SET consomme_le = NOW() WHERE id = $1`,
    [row.id]
  );

  return {
    ok: true,
    email: row.email,
    nomComplet: row.nom_complet || email.split("@")[0] || "Utilisateur UNESCO",
    clientCategorie: row.client_categorie || "web",
  };
}
