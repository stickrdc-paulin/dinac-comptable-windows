import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteMetier } from "@/lib/roles";
import { query } from "@/lib/db";
import { marquerRegleesDetectees } from "@/lib/achat-credit-echeance-db";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteMetier(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const ligneIds: string[] = Array.isArray(body?.ligneIds)
    ? body.ligneIds.map(String)
    : [];
  const code = String(body?.code || "")
    .trim()
    .toUpperCase()
    .slice(0, 12);
  const clear = Boolean(body?.clear);

  if (ligneIds.length === 0) {
    return NextResponse.json({ erreur: "Aucune ligne sélectionnée." }, { status: 400 });
  }
  if (!clear && !code) {
    return NextResponse.json({ erreur: "Code de lettrage requis." }, { status: 400 });
  }

  await query(
    `UPDATE lignes_ecriture
     SET lettrage = $1
     WHERE id = ANY($2::uuid[])`,
    [clear ? null : code, ligneIds]
  );
  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, detail)
     VALUES ($1, $2, 'lettrage', $3::jsonb)`,
    [
      user.id,
      clear ? "delettrage" : "lettrage",
      JSON.stringify({ code: clear ? null : code, ligneIds }),
    ]
  );
  await marquerRegleesDetectees();
  return NextResponse.json({ ok: true });
}
