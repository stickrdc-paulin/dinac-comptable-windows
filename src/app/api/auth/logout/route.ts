import { NextResponse } from "next/server";
import { clearSessionCookieOnResponse, logout } from "@/lib/auth";
import { publicOrigin } from "@/lib/public-url";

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
