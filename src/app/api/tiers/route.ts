import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteMetier } from "@/lib/roles";
import { query } from "@/lib/db";
import {
  isTiersType,
  prochainCodeTiers,
  refusTypeTiersEcriture,
} from "@/lib/tiers";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  const res = await query(
    `SELECT t.id, t.code, t.nom, t.type_tiers, t.actif, t.telephone, t.email,
            t.compte_id, c.numero AS compte_numero, c.libelle AS compte_libelle
     FROM tiers t
     LEFT JOIN comptes c ON c.id = t.compte_id
     ORDER BY t.code`
  );
  return NextResponse.json({ tiers: res.rows });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteMetier(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const nom = String(body?.nom || "").trim();
  const typeTiers = String(body?.typeTiers || body?.type_tiers || "");
  const compteId = body?.compteId ? String(body.compteId) : null;
  const telephone = body?.telephone ? String(body.telephone) : null;
  const email = body?.email ? String(body.email) : null;

  if (!nom || !isTiersType(typeTiers)) {
    return NextResponse.json(
      { erreur: "Champs incomplets ou type de tiers invalide." },
      { status: 400 }
    );
  }
  const refusAgent = refusTypeTiersEcriture(typeTiers);
  if (refusAgent) {
    return NextResponse.json({ erreur: refusAgent }, { status: 400 });
  }

  for (let essai = 0; essai < 8; essai += 1) {
    const existants = await query<{ code: string; type_tiers: string }>(
      `SELECT code, type_tiers FROM tiers`
    );
    const code = prochainCodeTiers(typeTiers, existants.rows);
    try {
      const res = await query(
        `INSERT INTO tiers (code, nom, type_tiers, compte_id, telephone, email)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, code, nom, type_tiers, actif`,
        [code, nom, typeTiers, compteId, telephone, email]
      );
      await query(
        `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
         VALUES ($1, 'creation', 'tiers', $2, $3::jsonb)`,
        [user.id, res.rows[0].id, JSON.stringify({ code, nom, typeTiers })]
      );
      return NextResponse.json({ tiers: res.rows[0] }, { status: 201 });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Erreur";
      if (/unique|duplicate/i.test(msg)) continue;
      return NextResponse.json({ erreur: msg }, { status: 400 });
    }
  }
  return NextResponse.json(
    { erreur: "Code tiers indisponible. Réessayer." },
    { status: 409 }
  );
}
