import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getMouvementsTiers } from "@/lib/accounting";
import { query } from "@/lib/db";
import { estCodePreLettrage } from "@/lib/lettrage-auto";
import { canWriteMetier } from "@/lib/roles";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteMetier(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const tiersId = String(body?.tiersId || "").trim();
  const codes: string[] = Array.isArray(body?.codes)
    ? body.codes.map((c: unknown) => String(c || "").trim().toLowerCase())
    : [];
  if (!tiersId || codes.length === 0) {
    return NextResponse.json(
      { erreur: "Aucun pré-lettrage à confirmer." },
      { status: 400 }
    );
  }
  const tiers = await query<{ id: string; compte_id: string | null }>(
    `SELECT id, compte_id FROM tiers WHERE id = $1`,
    [tiersId]
  );
  if (!tiers.rows[0]) {
    return NextResponse.json({ erreur: "Tiers introuvable." }, { status: 404 });
  }
  const mouvements = await getMouvementsTiers({
    tiersId,
    compteId: tiers.rows[0].compte_id || undefined,
  });
  const confirmes: string[] = [];
  for (const code of codes) {
    if (!estCodePreLettrage(code)) {
      return NextResponse.json(
        { erreur: "Seul un pré-lettrage peut passer en lettrage définitif." },
        { status: 400 }
      );
    }
    const lignes = mouvements.rows.filter(
      (m) => String(m.lettrage || "").trim().toLowerCase() === code
    );
    if (lignes.length === 0) {
      return NextResponse.json(
        { erreur: `Aucun pré-lettrage ${code} sur ce tiers.` },
        { status: 409 }
      );
    }
    const definitif = code.toUpperCase();
    await query(
      `UPDATE lignes_ecriture
       SET lettrage = $1
       WHERE id = ANY($2::uuid[])`,
      [definitif, lignes.map((l) => l.ligne_id)]
    );
    confirmes.push(definitif);
  }
  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, detail)
     VALUES ($1, 'prelettrage_confirme', 'lettrage', $2::jsonb)`,
    [user.id, JSON.stringify({ tiersId, codes: confirmes })]
  );
  return NextResponse.json({ ok: true, codes: confirmes, definitif: true });
}
