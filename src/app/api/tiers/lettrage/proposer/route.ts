import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getMouvementsTiers } from "@/lib/accounting";
import { query } from "@/lib/db";
import {
  mouvementLettrageDepuisLigne,
  proposerLettrageAuto,
} from "@/lib/lettrage-auto";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  const tiersId = String(body?.tiersId || "").trim();
  if (!tiersId) {
    return NextResponse.json({ erreur: "Tiers requis." }, { status: 400 });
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
  const seuil = body?.seuilEcart == null ? undefined : Number(body.seuilEcart);
  const resultat = proposerLettrageAuto(
    mouvements.rows.map(mouvementLettrageDepuisLigne),
    { seuilEcart: seuil }
  );
  return NextResponse.json({
    ok: true,
    enregistre: false,
    groupes: resultat.groupes,
    ecartes: resultat.ecartes,
    seuilEcart: resultat.seuilEcart,
  });
}
