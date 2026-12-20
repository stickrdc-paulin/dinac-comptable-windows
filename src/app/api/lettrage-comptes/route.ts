import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteMetier } from "@/lib/roles";
import { query } from "@/lib/db";
import { normalizeDevise } from "@/lib/currency";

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
  const ligneIds: string[] = Array.isArray(body?.ligneIds)
    ? body.ligneIds.map(String)
    : [];
  const code = String(body?.code || "")
    .trim()
    .toUpperCase()
    .slice(0, 12);
  const clear = Boolean(body?.clear);

  if (!compteId) {
    return NextResponse.json({ erreur: "Compte requis." }, { status: 400 });
  }
  if (ligneIds.length === 0) {
    return NextResponse.json({ erreur: "Aucune ligne sélectionnée." }, { status: 400 });
  }
  if (!clear && ligneIds.length < 2) {
    return NextResponse.json(
      { erreur: "Cochez au moins deux mouvements du même compte." },
      { status: 400 }
    );
  }
  if (!clear && !code) {
    return NextResponse.json({ erreur: "Code de lettrage requis." }, { status: 400 });
  }

  const compte = await query<{ id: string }>(
    `SELECT id FROM comptes WHERE id = $1 AND actif = TRUE`,
    [compteId]
  );
  if (!compte.rows[0]) {
    return NextResponse.json({ erreur: "Compte introuvable." }, { status: 404 });
  }

  const lignes = await query<{ id: string; devise: string }>(
    `SELECT id, COALESCE(NULLIF(devise, ''), 'CDF') AS devise
     FROM lignes_ecriture WHERE compte_id = $1 AND id = ANY($2::uuid[])`,
    [compteId, ligneIds]
  );
  if (lignes.rows.length !== ligneIds.length) {
    return NextResponse.json(
      { erreur: "Une ligne n’appartient pas à ce compte." },
      { status: 400 }
    );
  }
  if (!clear) {
    const devises = new Set(lignes.rows.map((l) => normalizeDevise(l.devise)));
    if (devises.size !== 1) {
      return NextResponse.json(
        {
          erreur:
            "Un lettrage reste dans une seule devise. CDF avec CDF, USD avec USD, sans conversion.",
        },
        { status: 400 }
      );
    }
  }

  await query(
    `UPDATE lignes_ecriture
     SET lettrage = $1
     WHERE compte_id = $2 AND id = ANY($3::uuid[])`,
    [clear ? null : code, compteId, ligneIds]
  );
  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, detail)
     VALUES ($1, $2, 'lettrage_compte', $3::jsonb)`,
    [
      user.id,
      clear ? "delettrage" : "lettrage",
      JSON.stringify({ compteId, code: clear ? null : code, ligneIds }),
    ]
  );
  return NextResponse.json({ ok: true });
}
