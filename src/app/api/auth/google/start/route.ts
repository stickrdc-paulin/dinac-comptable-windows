import { NextResponse } from "next/server";
import {
  googleAuthorizeUrl,
  googleOAuthConfigured,
  parseOAuthClient,
} from "@/lib/google-oauth";
import { publicOrigin } from "@/lib/public-url";

/**
 * GET /api/auth/google/start?client=web|desktop|android
 * Redirige vers Google OAuth (pas de mot de passe Gmail stocké).
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const client = parseOAuthClient(url.searchParams.get("client"));
  const livres =
    url.searchParams.get("livres") === "1" ||
    url.searchParams.get("livres") === "true";

  if (!googleOAuthConfigured()) {
    const dest = new URL("/login", publicOrigin(req));
    dest.searchParams.set("gmail", "config");
    return NextResponse.redirect(dest);
  }

  return NextResponse.redirect(googleAuthorizeUrl(req, client, livres));
}
