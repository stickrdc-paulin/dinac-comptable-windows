import { query } from "@/lib/db";
import {
  appliquerPlancherSmig,
  buildSmigFromParams,
  isSmigDefined,
  RH_SMIG_PARAM_CLES,
  type RhSmig,
} from "@/lib/rh-smig";

export async function loadSmigFromDb(): Promise<RhSmig> {
  const res = await query<{
    cle: string;
    valeur_num: string | null;
    devise: string;
    notes: string | null;
    modifie_le: string;
  }>(
    `SELECT cle, valeur_num::text, devise, notes, modifie_le::text
     FROM rh_parametres
     WHERE cle = ANY($1::text[])`,
    [RH_SMIG_PARAM_CLES as unknown as string[]]
  );
  return buildSmigFromParams(res.rows);
}

/**
 * Remonte au plancher SMIG × 1 toutes les fiches avec une base configurée
 * mais inférieure au SMIG (mois et/ou jour).
 */
export async function upgradeAgentsSousSmig(smig?: RhSmig): Promise<{
  corriges: number;
  details: { id: string; code: string; avantMois: number | null; apresMois: number | null; avantJour: number | null; apresJour: number | null }[];
}> {
  const s = smig ?? (await loadSmigFromDb());
  if (!isSmigDefined(s)) {
    return { corriges: 0, details: [] };
  }

  const agents = await query<{
    id: string;
    code: string;
    salaire_base_jour: string | null;
    salaire_base_mois: string | null;
  }>(
    `SELECT id, code, salaire_base_jour::text, salaire_base_mois::text
     FROM rh_agents
     WHERE (
       (salaire_base_mois IS NOT NULL AND salaire_base_mois > 0)
       OR (salaire_base_jour IS NOT NULL AND salaire_base_jour > 0)
     )`
  );

  const details: {
    id: string;
    code: string;
    avantMois: number | null;
    apresMois: number | null;
    avantJour: number | null;
    apresJour: number | null;
  }[] = [];

  for (const a of agents.rows) {
    const avantMois =
      a.salaire_base_mois != null && Number(a.salaire_base_mois) > 0
        ? Number(a.salaire_base_mois)
        : null;
    const avantJour =
      a.salaire_base_jour != null && Number(a.salaire_base_jour) > 0
        ? Number(a.salaire_base_jour)
        : null;

    const applied = appliquerPlancherSmig({
      baseMois: avantMois,
      baseJour: avantJour,
      smig: s,
    });

    if (!applied.ajuste) continue;

    await query(
      `UPDATE rh_agents
       SET salaire_base_mois = $2,
           salaire_base_jour = $3,
           modifie_le = NOW()
       WHERE id = $1`,
      [a.id, applied.baseMois, applied.baseJour]
    );
    details.push({
      id: a.id,
      code: a.code,
      avantMois,
      apresMois: applied.baseMois,
      avantJour,
      apresJour: applied.baseJour,
    });
  }

  return { corriges: details.length, details };
}
