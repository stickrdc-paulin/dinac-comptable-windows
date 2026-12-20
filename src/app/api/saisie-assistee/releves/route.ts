import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  await ensureSycebnlSchema();
  const res = await query(
    `SELECT r.id, r.date_operation::text, r.libelle, r.montant::text, r.devise, b.code AS banque
     FROM releves_bancaires r
     JOIN comptes_bancaires b ON b.id = r.compte_bancaire_id
     WHERE NOT EXISTS (
       SELECT 1 FROM brouillard_ecritures f
       WHERE f.releve_id = r.id AND f.statut IN ('brouillon', 'en_cours', 'valide')
     )
     ORDER BY r.date_operation DESC
     LIMIT 100`
  );
  return NextResponse.json({ releves: res.rows });
}
