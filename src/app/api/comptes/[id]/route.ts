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
  if (!actif) {
    const solde = await query<{ solde: string }>(
      `SELECT ROUND(COALESCE(SUM(debit - credit), 0)::numeric, 2)::text AS solde
       FROM lignes_ecriture WHERE compte_id = $1`,
      [id]
    );
    if (Math.abs(Number(solde.rows[0]?.solde || 0)) >= 0.02) {
      return NextResponse.json(
        {
          erreur:
            "Impossible de désactiver un compte avec un solde non nul — cela déséquilibrerait le bilan. Soldez le compte d’abord.",
        },
        { status: 400 }
      );
    }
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
    const solde = await query<{ solde: string }>(
      `SELECT ROUND(COALESCE(SUM(debit - credit), 0)::numeric, 2)::text AS solde
       FROM lignes_ecriture WHERE compte_id = $1`,
      [id]
    );
    if (Math.abs(Number(solde.rows[0]?.solde || 0)) >= 0.02) {
      return NextResponse.json(
        {
          erreur:
            "Impossible de désactiver ce compte : solde non nul. Une désactivation exclurait le compte du bilan et créerait un écart actif/passif.",
        },
        { status: 400 }
      );
    }
    await query(
      `UPDATE comptes SET actif = FALSE, modifie_le = NOW() WHERE id = $1`,
      [id]
    );
    return NextResponse.json({
      ok: true,
      message:
        "Compte désactivé (mouvements soldés à zéro — historique conservé).",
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
