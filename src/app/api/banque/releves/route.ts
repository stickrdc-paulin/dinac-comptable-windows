import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteBanque } from "@/lib/roles";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureSycebnlSchema();
  const compteId = new URL(req.url).searchParams.get("compteBancaireId");
  const res = await query(
    `SELECT id, compte_bancaire_id, date_operation::text, libelle, montant::text,
            devise, pointe, ligne_ecriture_id
     FROM releves_bancaires
     WHERE ($1::uuid IS NULL OR compte_bancaire_id = $1)
     ORDER BY date_operation DESC, cree_le DESC
     LIMIT 200`,
    [compteId || null]
  );
  return NextResponse.json({ releves: res.rows });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteBanque(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  await ensureSycebnlSchema();
  const body = await req.json().catch(() => null);
  const compteBancaireId = String(body?.compteBancaireId || "");
  const lignes: Array<{
    dateOperation?: string;
    libelle?: string;
    montant?: number;
    devise?: string;
  }> = Array.isArray(body?.lignes) ? body.lignes : [];

  if (!compteBancaireId || lignes.length === 0) {
    return NextResponse.json(
      { erreur: "Compte bancaire et lignes requis." },
      { status: 400 }
    );
  }

  let inserted = 0;
  for (const l of lignes) {
    const dateOp = String(l.dateOperation || "").slice(0, 10);
    const libelle = String(l.libelle || "").trim();
    const montant = Number(l.montant);
    const deviseBrute = String(l.devise || "").trim().toUpperCase();
    const devise = deviseBrute === "USD" || deviseBrute === "CDF" ? deviseBrute : null;
    if (!dateOp || !libelle || Number.isNaN(montant)) continue;
    await query(
      `INSERT INTO releves_bancaires (compte_bancaire_id, date_operation, libelle, montant, devise)
       VALUES ($1, $2, $3, $4, $5)`,
      [compteBancaireId, dateOp, libelle, montant, devise]
    );
    inserted += 1;
  }
  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, detail)
     VALUES ($1, 'import', 'releve_bancaire', $2::jsonb)`,
    [user.id, JSON.stringify({ compteBancaireId, inserted })]
  );
  return NextResponse.json({ inserted }, { status: 201 });
}
