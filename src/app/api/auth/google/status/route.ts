import { NextResponse } from "next/server";
import { googleOAuthConfigured } from "@/lib/google-oauth";

/** GET /api/auth/google/status → { enabled } */
export async function GET() {
  return NextResponse.json({ enabled: googleOAuthConfigured() });
}
