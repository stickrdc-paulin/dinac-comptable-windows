import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteMetier } from "@/lib/roles";
import { query } from "@/lib/db";
import { isTiersType, refusTypeTiersEcriture } from "@/lib/tiers";

export async function PUT(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteMetier(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const nom = String(body?.nom || "").trim();
  const typeTiers = String(body?.typeTiers || body?.type_tiers || "");
  const compteId = body?.compteId ? String(body.compteId) : null;
  const telephone = body?.telephone != null ? String(body.telephone) : null;
  const email = body?.email != null ? String(body.email) : null;
  const actif = body?.actif !== false;

  if (!nom || !isTiersType(typeTiers)) {
    return NextResponse.json(
      { erreur: "Champs incomplets ou type de tiers invalide." },
      { status: 400 }
    );
  }

  const actuel = await query<{ type_tiers: string }>(
    `SELECT type_tiers FROM tiers WHERE id = $1`,
    [id]
  );
  if (!actuel.rows[0]) {
    return NextResponse.json({ erreur: "Tiers introuvable." }, { status: 404 });
  }
  const refusAgent = refusTypeTiersEcriture(typeTiers, actuel.rows[0].type_tiers);
  if (refusAgent) {
    return NextResponse.json({ erreur: refusAgent }, { status: 400 });
  }

  const res = await query(
    `UPDATE tiers
     SET nom = $2, type_tiers = $3, compte_id = $4, telephone = $5, email = $6, actif = $7
     WHERE id = $1
     RETURNING id, code, nom, type_tiers, actif`,
    [id, nom, typeTiers, compteId, telephone, email, actif]
  );
  if (!res.rows[0]) {
    return NextResponse.json({ erreur: "Tiers introuvable." }, { status: 404 });
  }
  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id)
     VALUES ($1, 'modification', 'tiers', $2)`,
    [user.id, id]
  );
  return NextResponse.json({ tiers: res.rows[0] });
}

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteMetier(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  const { id } = await ctx.params;
  await query(`UPDATE tiers SET actif = FALSE WHERE id = $1`, [id]);
  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id)
     VALUES ($1, 'desactivation', 'tiers', $2)`,
    [user.id, id]
  );
  return NextResponse.json({ ok: true });
}
