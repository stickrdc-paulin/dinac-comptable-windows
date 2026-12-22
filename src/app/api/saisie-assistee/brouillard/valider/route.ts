import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import {
  completerComptesBrouillard,
  validerBrouillard,
} from "@/lib/saisie-assistee-db";
import { erreurJson, exigerSaisie } from "@/lib/saisie-assistee-api";
import { canValiderBrouillard } from "@/lib/roles";
import {
  filtrerBrouillardPourProjets,
  idsProjetsRestriction,
  pieceSalaireOrganisationVisible,
} from "@/lib/droits-projets";

export async function POST(req: Request) {
  const acces = await exigerSaisie();
  if (acces.erreur) return acces.erreur;
  if (!canValiderBrouillard(acces.user.role)) {
    return NextResponse.json(
      {
        erreur:
          "La validation du brouillard est réservée à l’ordonnateur et au validateur. Le préparateur place la pièce au brouillard.",
      },
      { status: 403 }
    );
  }
  const body = (await req.json().catch(() => null)) as { id?: string; tous?: boolean } | null;
  try {
    if (body?.tous) {
      await ensureSycebnlSchema();
      const res = await query<{
        id: string;
        axe_projet_id: string | null;
        lignes: { axeProjetId?: string | null; axe_projet_id?: string | null }[] | null;
      }>(
        `SELECT id, axe_projet_id::text, lignes
         FROM brouillard_ecritures
         WHERE statut = 'brouillon'
         ORDER BY date_ecriture, cree_le`
      );
      const ids = await idsProjetsRestriction();
      const completes = await completerComptesBrouillard(res.rows);
      const visibles = filtrerBrouillardPourProjets(completes, ids).filter((row) => {
        if (ids == null) return true;
        const lignes = Array.isArray(row.lignes) ? row.lignes : [];
        if (pieceSalaireOrganisationVisible(lignes, ids)) return true;
        const projet = String(row.axe_projet_id || "").trim();
        return Boolean(projet) && ids.includes(projet);
      });
      const ecritures = [];
      for (const row of visibles) {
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
