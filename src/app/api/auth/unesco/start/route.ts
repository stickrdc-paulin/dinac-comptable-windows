import { NextResponse } from "next/server";
import { parseClientCategorie } from "@/lib/auth";
import { startUNESCOCode } from "@/lib/unesco-otp";

/**
 * POST /api/auth/unesco/start
 * Body: { email, nomComplet?, client? }
 * Envoie un code secret à la boîte UNESCO.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    email?: string;
    nomComplet?: string;
    nom_complet?: string;
    client?: string;
  };
  const outcome = await startUNESCOCode({
    email: body.email || "",
    nomComplet: body.nomComplet || body.nom_complet || "",
    clientCategorie: parseClientCategorie(body.client),
  });
  if (!outcome.ok) {
    return NextResponse.json(
      { ok: false, erreur: outcome.erreur, code: outcome.code || null },
      { status: 400 }
    );
  }
  return NextResponse.json({
    ok: true,
    email: outcome.email,
    expire_le: outcome.expireLe,
    message: outcome.message,
  });
}
