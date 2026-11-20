import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteBanque } from "@/lib/roles";
import { query } from "@/lib/db";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteBanque(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const ligneIds: string[] = Array.isArray(body?.ligneIds)
    ? body.ligneIds.map(String)
    : [];
  const pointe = body?.pointe !== false;
  if (ligneIds.length === 0) {
    return NextResponse.json({ erreur: "Aucune ligne." }, { status: 400 });
  }
  await query(
    `UPDATE lignes_ecriture SET pointe = $1 WHERE id = ANY($2::uuid[])`,
    [pointe, ligneIds]
  );
  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, detail)
     VALUES ($1, $2, 'pointage_banque', $3::jsonb)`,
    [
      user.id,
      pointe ? "pointage" : "depointage",
      JSON.stringify({ ligneIds }),
    ]
  );
  return NextResponse.json({ ok: true });
}
