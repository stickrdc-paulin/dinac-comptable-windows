import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getMouvementsCompte } from "@/lib/accounting";
import { query } from "@/lib/db";
import {
  mouvementLettrageDepuisLigne,
  proposerLettrageAuto,
} from "@/lib/lettrage-auto";
import { canWriteMetier } from "@/lib/roles";

export async function POST(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteMetier(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const compteId = String(body?.compteId || "").trim();
  const demandes: { ligneIds: string[]; code: string }[] = Array.isArray(
    body?.groupes
  )
    ? body.groupes.map((g: { ligneIds?: unknown; code?: unknown }) => ({
        ligneIds: Array.isArray(g?.ligneIds) ? g.ligneIds.map(String) : [],
        code: String(g?.code || "")
          .trim()
          .toUpperCase()
          .slice(0, 12),
      }))
    : [];
  if (!compteId || demandes.length === 0) {
    return NextResponse.json(
      { erreur: "Aucun rapprochement à valider." },
      { status: 400 }
    );
  }
  const compte = await query<{ id: string }>(
    `SELECT id FROM comptes WHERE id = $1 AND actif = TRUE`,
    [compteId]
  );
  if (!compte.rows[0]) {
    return NextResponse.json({ erreur: "Compte introuvable." }, { status: 404 });
  }
  const mouvements = await getMouvementsCompte({ compteId });
  const propositions = proposerLettrageAuto(
    mouvements.rows.map(mouvementLettrageDepuisLigne),
    { seuilEcart: 0, compteGeneral: true }
  ).groupes.filter((g) => g.equilibre);

  const appliques: string[] = [];
  for (const demande of demandes) {
    const cle = [...demande.ligneIds].sort().join(",");
    const ok = propositions.find(
      (g) => [...g.ligneIds].sort().join(",") === cle && g.equilibre
    );
    if (!ok || !demande.code) {
      return NextResponse.json(
        {
          erreur:
            "Ce rapprochement n’est plus proposé, ou les montants ne se compensent pas dans la même devise.",
        },
        { status: 409 }
      );
    }
    await query(
      `UPDATE lignes_ecriture
       SET lettrage = $1
       WHERE compte_id = $2
         AND id = ANY($3::uuid[])
         AND COALESCE(lettrage, '') = ''`,
      [demande.code, compteId, ok.ligneIds]
    );
    appliques.push(demande.code);
  }
  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, detail)
     VALUES ($1, 'lettrage_auto', 'lettrage_compte', $2::jsonb)`,
    [user.id, JSON.stringify({ compteId, groupes: demandes })]
  );
  return NextResponse.json({ ok: true, codes: appliques });
}
