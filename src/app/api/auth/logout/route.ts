import { NextResponse } from "next/server";
import { clearSessionCookieOnResponse, logout } from "@/lib/auth";

/** Base publique derrière reverse-proxy (évite 0.0.0.0:3000). */
function publicOrigin(req: Request): string {
  const env = process.env.DINAC_PUBLIC_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (env) {
    try {
      return new URL(env).origin;
    } catch {
      /* ignore */
    }
  }
  const xfProto = req.headers.get("x-forwarded-proto") || "https";
  const xfHost =
    req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (xfHost) return `${xfProto.split(",")[0].trim()}://${xfHost.split(",")[0].trim()}`;
  return new URL(req.url).origin;
}

/**
 * POST /api/auth/logout
 * - JSON : { ok: true } (fetch SPA)
 * - Formulaire HTML (?redirect=/login) : redirection 303 après invalidation
 */
export async function POST(req: Request) {
  await logout(req);

  const url = new URL(req.url);
  const redirectParam = url.searchParams.get("redirect");
  const accept = req.headers.get("accept") || "";
  const contentType = req.headers.get("content-type") || "";
  const wantsRedirect =
    !!redirectParam ||
    contentType.includes("application/x-www-form-urlencoded") ||
    contentType.includes("multipart/form-data") ||
    accept.includes("text/html");

  if (wantsRedirect) {
    const dest =
      redirectParam && redirectParam.startsWith("/") ? redirectParam : "/login";
    const res = NextResponse.redirect(new URL(dest, publicOrigin(req)), 303);
    clearSessionCookieOnResponse(res);
    return res;
  }

  const res = NextResponse.json({ ok: true });
  clearSessionCookieOnResponse(res);
  return res;
}
