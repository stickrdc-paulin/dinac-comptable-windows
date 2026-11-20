import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteComptes } from "@/lib/roles";
import { query } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteComptes(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const libelle = String(body?.libelle || "").trim();
  const actif = Boolean(body?.actif ?? true);
  if (!libelle) {
    return NextResponse.json({ erreur: "Libellé requis." }, { status: 400 });
  }
  const res = await query(
    `UPDATE comptes
     SET libelle = $1, actif = $2, modifie_le = NOW()
     WHERE id = $3
     RETURNING id, numero, libelle, classe, type_compte, sens_solde, actif`,
    [libelle, actif, id]
  );
  if (!res.rows[0]) {
    return NextResponse.json({ erreur: "Compte introuvable." }, { status: 404 });
  }
  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
     VALUES ($1, 'modification', 'compte', $2, $3::jsonb)`,
    [user.id, id, JSON.stringify({ libelle, actif })]
  );
  return NextResponse.json({ compte: res.rows[0] });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteComptes(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  const { id } = await ctx.params;
  const used = await query(
    `SELECT 1 FROM lignes_ecriture WHERE compte_id = $1 LIMIT 1`,
    [id]
  );
  if (used.rows[0]) {
    await query(
      `UPDATE comptes SET actif = FALSE, modifie_le = NOW() WHERE id = $1`,
      [id]
    );
    return NextResponse.json({
      ok: true,
      message: "Compte désactivé (mouvements existants).",
    });
  }
  await query(`DELETE FROM comptes WHERE id = $1`, [id]);
  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id)
     VALUES ($1, 'suppression', 'compte', $2)`,
    [user.id, id]
  );
  return NextResponse.json({ ok: true });
}
