import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteBanque } from "@/lib/roles";
import { query } from "@/lib/db";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  const res = await query(
    `SELECT b.id, b.code, b.libelle, b.iban, b.compte_id,
            c.numero AS compte_numero, c.libelle AS compte_libelle
     FROM comptes_bancaires b
     LEFT JOIN comptes c ON c.id = b.compte_id
     ORDER BY b.code`
  );
  return NextResponse.json({ comptes: res.rows });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteBanque(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const code = String(body?.code || "").trim().toUpperCase();
  const libelle = String(body?.libelle || "").trim();
  const compteId = body?.compteId ? String(body.compteId) : null;
  const iban = body?.iban ? String(body.iban) : null;
  if (!code || !libelle) {
    return NextResponse.json({ erreur: "Code et libellé requis." }, { status: 400 });
  }
  try {
    const res = await query(
      `INSERT INTO comptes_bancaires (code, libelle, compte_id, iban)
       VALUES ($1, $2, $3, $4)
       RETURNING id, code, libelle`,
      [code, libelle, compteId, iban]
    );
    return NextResponse.json({ compte: res.rows[0] }, { status: 201 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    if (/unique|duplicate/i.test(msg)) {
      return NextResponse.json({ erreur: "Code déjà utilisé." }, { status: 409 });
    }
    return NextResponse.json({ erreur: msg }, { status: 400 });
  }
}
