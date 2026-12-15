import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteComptes } from "@/lib/roles";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { normalizeDevise } from "@/lib/currency";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureSycebnlSchema();
  const res = await query(
    `SELECT id, numero, libelle, classe, type_compte, sens_solde, actif,
            COALESCE(devise, 'CDF') AS devise
     FROM comptes
     ORDER BY numero`
  );
  return NextResponse.json({ comptes: res.rows });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteComptes(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  await ensureSycebnlSchema();
  const body = await req.json().catch(() => null);
  const numero = String(body?.numero || "").trim();
  const libelle = String(body?.libelle || "").trim();
  const classe = Number(body?.classe);
  const typeCompte = String(body?.type_compte || "");
  const sensSolde = String(body?.sens_solde || "");
  const devise = normalizeDevise(body?.devise || "CDF");

  if (!numero || !libelle || !classe || !typeCompte || !sensSolde) {
    return NextResponse.json({ erreur: "Champs incomplets." }, { status: 400 });
  }

  try {
    const res = await query(
      `INSERT INTO comptes (
         numero, libelle, classe, type_compte, sens_solde, cree_par,
         referentiel, autorise_saisie, devise
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'SYCEBNL', TRUE, $7)
       RETURNING id, numero, libelle, classe, type_compte, sens_solde, actif,
                 referentiel, autorise_saisie, COALESCE(devise, 'CDF') AS devise`,
      [numero, libelle, classe, typeCompte, sensSolde, user.id, devise]
    );
    await query(
      `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
       VALUES ($1, 'creation', 'compte', $2, $3::jsonb)`,
      [user.id, res.rows[0].id, JSON.stringify({ numero, libelle })]
    );
    return NextResponse.json({ compte: res.rows[0] }, { status: 201 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    if (msg.includes("unique") || msg.includes("duplicate")) {
      return NextResponse.json(
        { erreur: "Numéro de compte déjà utilisé." },
        { status: 409 }
      );
    }
    return NextResponse.json({ erreur: msg }, { status: 400 });
  }
}
