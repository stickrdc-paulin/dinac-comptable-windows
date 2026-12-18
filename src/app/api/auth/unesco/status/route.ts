import { NextResponse } from "next/server";
import { mailConfigured } from "@/lib/mail";

/** GET /api/auth/unesco/status — SMTP / sendmail prêt ? */
export async function GET() {
  return NextResponse.json({
    enabled: mailConfigured(),
    transport: (process.env.MAIL_TRANSPORT || "sendmail").toLowerCase(),
  });
}
