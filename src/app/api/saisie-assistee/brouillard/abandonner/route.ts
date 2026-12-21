import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { erreurJson, exigerSaisie } from "@/lib/saisie-assistee-api";
import { retirerEcheanceBrouillard } from "@/lib/achat-credit-echeance-db";

export async function POST(req: Request) {
  const acces = await exigerSaisie();
  if (acces.erreur) return acces.erreur;
  const body = (await req.json().catch(() => null)) as { id?: string } | null;
  try {
    await ensureSycebnlSchema();
    const res = await query(
      `UPDATE brouillard_ecritures SET statut = 'abandonne'
       WHERE id = $1 AND statut = 'brouillon'
       RETURNING id`,
      [String(body?.id || "")]
    );
    if (!res.rows[0]) {
      return NextResponse.json({ erreur: "Cette pièce n’est plus au brouillard." }, { status: 400 });
    }
    await retirerEcheanceBrouillard(String(body?.id || ""));
    return NextResponse.json({ ok: true, livres: false });
  } catch (e) {
    return erreurJson(e);
  }
}
