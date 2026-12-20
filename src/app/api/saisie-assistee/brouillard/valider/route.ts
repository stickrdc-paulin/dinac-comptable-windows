import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { validerBrouillard } from "@/lib/saisie-assistee-db";
import { erreurJson, exigerSaisie } from "@/lib/saisie-assistee-api";

export async function POST(req: Request) {
  const acces = await exigerSaisie();
  if (acces.erreur) return acces.erreur;
  const body = (await req.json().catch(() => null)) as { id?: string; tous?: boolean } | null;
  try {
    if (body?.tous) {
      await ensureSycebnlSchema();
      const res = await query<{ id: string }>(
        `SELECT id FROM brouillard_ecritures WHERE statut = 'brouillon' ORDER BY date_ecriture, cree_le`
      );
      const ecritures = [];
      for (const row of res.rows) {
        ecritures.push(await validerBrouillard(row.id, acces.user.id));
      }
      return NextResponse.json({ ecritures, pieces: ecritures.length });
    }
    const ecriture = await validerBrouillard(String(body?.id || ""), acces.user.id);
    return NextResponse.json({ ecriture });
  } catch (e) {
    return erreurJson(e);
  }
}
