import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteRh } from "@/lib/roles";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureSycebnlSchema();
  const res = await query(
    `SELECT id, classification, echelon, libelle,
            salaire_base_jour::text, salaire_base_mois::text, actif
     FROM rh_bareme
     WHERE actif = TRUE
     ORDER BY classification, echelon`
  );
  return NextResponse.json({ bareme: res.rows });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteRh(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  await ensureSycebnlSchema();
  const body = await req.json().catch(() => null);
  const classification = String(body?.classification || "").trim().toUpperCase();
  const echelon = String(body?.echelon || "").trim();
  const libelle = body?.libelle ? String(body.libelle).trim() : null;
  const salaireBaseJour =
    body?.salaireBaseJour != null || body?.salaire_base_jour != null
      ? Number(body?.salaireBaseJour ?? body?.salaire_base_jour)
      : null;
  const salaireBaseMois =
    body?.salaireBaseMois != null || body?.salaire_base_mois != null
      ? Number(body?.salaireBaseMois ?? body?.salaire_base_mois)
      : null;

  if (!classification || !echelon) {
    return NextResponse.json(
      { erreur: "Classification et échelon requis." },
      { status: 400 }
    );
  }
  if (
    !(salaireBaseJour && salaireBaseJour > 0) &&
    !(salaireBaseMois && salaireBaseMois > 0)
  ) {
    return NextResponse.json(
      { erreur: "Au moins un taux (jour ou mois) > 0." },
      { status: 400 }
    );
  }

  try {
    const res = await query(
      `INSERT INTO rh_bareme (
         classification, echelon, libelle, salaire_base_jour, salaire_base_mois
       ) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (classification, echelon) DO UPDATE SET
         libelle = EXCLUDED.libelle,
         salaire_base_jour = EXCLUDED.salaire_base_jour,
         salaire_base_mois = EXCLUDED.salaire_base_mois,
         actif = TRUE,
         modifie_le = NOW()
       RETURNING id, classification, echelon, libelle,
                 salaire_base_jour::text, salaire_base_mois::text, actif`,
      [
        classification,
        echelon,
        libelle || `${classification}${echelon}`,
        salaireBaseJour && salaireBaseJour > 0 ? salaireBaseJour : null,
        salaireBaseMois && salaireBaseMois > 0 ? salaireBaseMois : null,
      ]
    );
    return NextResponse.json({ echelon: res.rows[0] }, { status: 201 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    return NextResponse.json({ erreur: msg }, { status: 400 });
  }
}
