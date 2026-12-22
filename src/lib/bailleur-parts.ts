import { query } from "./db";
import { roundMoney } from "./currency";
import { listBudgetLignes } from "./budget";
import {
  complementDernierBailleur,
  totalRessourceProjet,
  type DevisePart,
} from "./bailleur-complement-regles";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";
import { idsBailleursActifsDuProjet } from "./projet-bailleurs";

export type PartBailleur = {
  axe_projet_id: string;
  axe_bailleur_id: string;
  montant_usd: number;
  montant_cdf: number;
};

export async function listPartsBailleurs(
  exerciceId: string
): Promise<PartBailleur[]> {
  await ensureSycebnlSchema();
  const res = await query<{
    axe_projet_id: string;
    axe_bailleur_id: string;
    montant_usd: string;
    montant_cdf: string;
  }>(
    `SELECT axe_projet_id::text, axe_bailleur_id::text,
            montant_usd::text, montant_cdf::text
     FROM projet_bailleur_parts
     WHERE exercice_id = $1`,
    [exerciceId]
  );
  return res.rows.map((r) => ({
    axe_projet_id: r.axe_projet_id,
    axe_bailleur_id: r.axe_bailleur_id,
    montant_usd: Number(r.montant_usd || 0),
    montant_cdf: Number(r.montant_cdf || 0),
  }));
}

function montantSaisi(
  part: { montantUsd: number; montantCdf: number } | undefined,
  devise: DevisePart
): number {
  if (!part) return 0;
  return devise === "USD" ? roundMoney(part.montantUsd) : roundMoney(part.montantCdf);
}

/** Enregistre les montants saisis. Seul le dernier bailleur reçoit le reste. */
export async function enregistrerPartsBailleurs(opts: {
  exerciceId: string;
  projetId: string;
  parts: { bailleurId: string; montantUsd: number; montantCdf: number }[];
}): Promise<PartBailleur[]> {
  await ensureSycebnlSchema();
  const bailleurs = await idsBailleursActifsDuProjet(opts.projetId);
  if (bailleurs.length < 2) {
    throw new Error("PARTS_PLUSIEURS_BAILLEURS");
  }
  const attendus = new Set(bailleurs);
  if (
    opts.parts.length !== bailleurs.length ||
    opts.parts.some((p) => !attendus.has(p.bailleurId))
  ) {
    throw new Error("PARTS_BAILLEURS_PROJET");
  }
  const parId = new Map(opts.parts.map((p) => [p.bailleurId, p]));
  const lignes = await listBudgetLignes(opts.exerciceId);
  const dernierId = bailleurs[bailleurs.length - 1];
  const saufDernier = bailleurs.slice(0, -1);

  const montants: Record<string, { usd: number; cdf: number }> = {};
  for (const id of saufDernier) {
    const part = parId.get(id);
    const usd = montantSaisi(part, "USD");
    const cdf = montantSaisi(part, "CDF");
    if (usd < 0 || cdf < 0) throw new Error("MONTANT_INVALIDE");
    montants[id] = { usd, cdf };
  }

  const dernier = { usd: 0, cdf: 0 };
  for (const devise of ["USD", "CDF"] as DevisePart[]) {
    const total = totalRessourceProjet(lignes, opts.projetId, devise);
    const saisis = saufDernier.map((id) =>
      devise === "USD" ? montants[id].usd : montants[id].cdf
    );
    const complement = complementDernierBailleur({
      nombreBailleurs: bailleurs.length,
      totalRessource: total,
      montantsSaufDernier: saisis,
    });
    if (complement.statut === "depasse") throw new Error("PARTS_DEPASSE");
    if (complement.statut === "complete") {
      if (devise === "USD") dernier.usd = complement.montantDernier;
      else dernier.cdf = complement.montantDernier;
    } else {
      const actuel = parId.get(dernierId);
      const garde = montantSaisi(actuel, devise);
      if (garde < 0) throw new Error("MONTANT_INVALIDE");
      if (devise === "USD") dernier.usd = garde;
      else dernier.cdf = garde;
    }
  }
  montants[dernierId] = dernier;

  for (const id of bailleurs) {
    const m = montants[id];
    await query(
      `INSERT INTO projet_bailleur_parts
         (exercice_id, axe_projet_id, axe_bailleur_id, montant_usd, montant_cdf)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (exercice_id, axe_projet_id, axe_bailleur_id)
       DO UPDATE SET montant_usd = EXCLUDED.montant_usd,
                     montant_cdf = EXCLUDED.montant_cdf`,
      [opts.exerciceId, opts.projetId, id, m.usd, m.cdf]
    );
  }
  return listPartsBailleurs(opts.exerciceId);
}
