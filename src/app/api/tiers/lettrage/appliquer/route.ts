import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getMouvementsTiers } from "@/lib/accounting";
import { query } from "@/lib/db";
import { proposerLettrageAuto } from "@/lib/lettrage-auto";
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
  if (!tiersId || demandes.length === 0) {
    return NextResponse.json(
      { erreur: "Aucun rapprochement à valider." },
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
  const propositions = proposerLettrageAuto(
    mouvements.rows.map((m) => ({
      ligneId: m.ligne_id,
      date: m.date_ecriture,
      debit: m.debit,
      credit: m.credit,
      devise: m.devise,
      lettrage: m.lettrage,
      numero: m.numero_ecriture,
    })),
    { seuilEcart: 0 }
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
       WHERE id = ANY($2::uuid[])
         AND COALESCE(lettrage, '') = ''`,
      [demande.code, ok.ligneIds]
    );
    appliques.push(demande.code);
  }
  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, detail)
     VALUES ($1, 'lettrage_auto', 'lettrage', $2::jsonb)`,
    [user.id, JSON.stringify({ tiersId, groupes: demandes })]
  );
  return NextResponse.json({ ok: true, codes: appliques });
}
