import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getMouvementsCompte } from "@/lib/accounting";
import { query } from "@/lib/db";
import {
  mouvementLettrageDepuisLigne,
  proposerPreLettrage,
} from "@/lib/lettrage-auto";

export async function POST(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  const compteId = String(body?.compteId || "").trim();
  if (!compteId) {
    return NextResponse.json({ erreur: "Compte requis." }, { status: 400 });
  }
  const compte = await query<{ id: string }>(
    `SELECT id FROM comptes WHERE id = $1 AND actif = TRUE`,
    [compteId]
  );
  if (!compte.rows[0]) {
    return NextResponse.json({ erreur: "Compte introuvable." }, { status: 404 });
  }
  const mouvements = await getMouvementsCompte({ compteId });
  const seuil = body?.seuilEcart == null ? undefined : Number(body.seuilEcart);
  const resultat = proposerPreLettrage(
    mouvements.rows.map(mouvementLettrageDepuisLigne),
    { seuilEcart: seuil, compteGeneral: true }
  );
  return NextResponse.json({
    ok: true,
    enregistre: false,
    groupes: resultat.groupes,
    ecartes: resultat.ecartes,
    seuilEcart: resultat.seuilEcart,
  });
}
