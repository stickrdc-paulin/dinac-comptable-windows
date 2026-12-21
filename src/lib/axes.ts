import {
  AXE_BAILLEUR_DINAC_CODE,
  AXE_BAILLEUR_UNESCO_CODE,
  AXE_PROJET_SEED_CODE,
} from "@/lib/axes-constants";
import { query } from "@/lib/db";
import {
  filtrerAxesProjet,
  idsProjetsRestriction,
  projetAutorise,
} from "@/lib/droits-projets";
import { preparerBudgetNouveauProjet } from "@/lib/budget";

export {
  AXE_BAILLEUR_DINAC_CODE,
  AXE_BAILLEUR_UNESCO_CODE,
  AXE_PROJET_SEED_CODE,
};

export type AxeAnalytique = {
  id: string;
  code: string;
  libelle: string;
  type_axe: "projet" | "fonds" | "bailleur";
  actif: boolean;
  cree_le?: string;
};

export type AxeProjetInput = {
  id?: string;
  code: string;
  libelle: string;
  actif?: boolean;
};

export type AxeBailleurInput = {
  id?: string;
  code: string;
  libelle: string;
  actif?: boolean;
};

function normalizeCode(raw: string) {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "-");
}

export async function listAxes(opts?: {
  typeAxe?: "projet" | "fonds" | "bailleur";
  actifsSeuls?: boolean;
}): Promise<AxeAnalytique[]> {
  const typeAxe = opts?.typeAxe;
  const actifsSeuls = opts?.actifsSeuls === true;
  const res = await query<AxeAnalytique>(
    `SELECT id, code, libelle, type_axe, actif, cree_le
     FROM axes_analytiques
     WHERE ($1::text IS NULL OR type_axe = $1)
       AND ($2::boolean IS FALSE OR actif = TRUE)
     ORDER BY type_axe, code`,
    [typeAxe || null, actifsSeuls]
  );
  const ids = await idsProjetsRestriction();
  return filtrerAxesProjet(res.rows, ids);
}

export async function listAxesProjetAll(): Promise<AxeAnalytique[]> {
  return listAxes({ typeAxe: "projet", actifsSeuls: false });
}

export async function listAxesBailleurAll(): Promise<AxeAnalytique[]> {
  return listAxes({ typeAxe: "bailleur", actifsSeuls: false });
}

function codeBailleurProtege(code: string) {
  return (
    code === AXE_BAILLEUR_DINAC_CODE || code === AXE_BAILLEUR_UNESCO_CODE
  );
}

export async function getAxeById(id: string) {
  const ids = await idsProjetsRestriction();
  const res = await query<AxeAnalytique>(
    `SELECT id, code, libelle, type_axe, actif, cree_le
     FROM axes_analytiques WHERE id = $1`,
    [id]
  );
  const axe = res.rows[0] || null;
  if (!axe) return null;
  if (axe.type_axe === "projet" && !projetAutorise(ids, axe.id)) return null;
  return axe;
}

async function axeEstReference(id: string) {
  const res = await query<{ n: string }>(
    `SELECT (
       (SELECT COUNT(*)::int FROM lignes_ecriture
        WHERE axe_projet_id = $1 OR axe_fonds_id = $1 OR axe_bailleur_id = $1)
       + (SELECT COUNT(*)::int FROM budget_lignes WHERE axe_projet_id = $1)
     )::text AS n`,
    [id]
  );
  return Number(res.rows[0]?.n || 0) > 0;
}

export async function upsertAxeProjet(input: AxeProjetInput) {
  const code = normalizeCode(input.code);
  const libelle = String(input.libelle || "").trim();
  const actif = input.actif !== false;

  if (!code || !libelle) {
    throw new Error("CODE_LIBELLE_REQUIS");
  }
  if (code.length > 40) {
    throw new Error("CODE_TROP_LONG");
  }

  if (input.id) {
    const existant = await getAxeById(input.id);
    if (!existant || existant.type_axe !== "projet") {
      throw new Error("AXE_INTROUVABLE");
    }
    if (existant.code === AXE_PROJET_SEED_CODE && code !== AXE_PROJET_SEED_CODE) {
      throw new Error("SEED_CODE_IMMUTABLE");
    }
    const res = await query<AxeAnalytique>(
      `UPDATE axes_analytiques
       SET code = $2, libelle = $3, actif = $4
       WHERE id = $1 AND type_axe = 'projet'
       RETURNING id, code, libelle, type_axe, actif, cree_le`,
      [input.id, code, libelle, actif]
    );
    if (!res.rows[0]) throw new Error("AXE_INTROUVABLE");
    await preparerBudgetNouveauProjet(res.rows[0].id);
    return res.rows[0];
  }

  if (code === AXE_PROJET_SEED_CODE) {
    // Réactiver / mettre à jour le seed s’il existe déjà (évite doublon).
    const seed = await query<AxeAnalytique>(
      `SELECT id, code, libelle, type_axe, actif, cree_le
       FROM axes_analytiques WHERE code = $1`,
      [AXE_PROJET_SEED_CODE]
    );
    if (seed.rows[0]) {
      const res = await query<AxeAnalytique>(
        `UPDATE axes_analytiques
         SET libelle = $2, actif = $3
         WHERE id = $1
         RETURNING id, code, libelle, type_axe, actif, cree_le`,
        [seed.rows[0].id, libelle, actif]
      );
      await preparerBudgetNouveauProjet(res.rows[0].id);
      return res.rows[0];
    }
  }

  const res = await query<AxeAnalytique>(
    `INSERT INTO axes_analytiques (code, libelle, type_axe, actif)
     VALUES ($1, $2, 'projet', $3)
     RETURNING id, code, libelle, type_axe, actif, cree_le`,
    [code, libelle, actif]
  );
  await preparerBudgetNouveauProjet(res.rows[0].id);
  return res.rows[0];
}

/**
 * Suppression : soft (actif=false) si référencé ; hard sinon.
 * PRJ-DN03 : jamais de hard delete — soft seulement.
 */
export async function deleteAxeProjet(id: string) {
  const existant = await getAxeById(id);
  if (!existant || existant.type_axe !== "projet") {
    throw new Error("AXE_INTROUVABLE");
  }

  const estSeed = existant.code === AXE_PROJET_SEED_CODE;
  const reference = await axeEstReference(id);

  if (estSeed || reference) {
    const res = await query<AxeAnalytique>(
      `UPDATE axes_analytiques SET actif = FALSE
       WHERE id = $1
       RETURNING id, code, libelle, type_axe, actif, cree_le`,
      [id]
    );
    return { mode: "desactive" as const, axe: res.rows[0] };
  }

  await query(`DELETE FROM axes_analytiques WHERE id = $1`, [id]);
  return { mode: "supprime" as const, axe: existant };
}

export async function upsertAxeBailleur(input: AxeBailleurInput) {
  const code = normalizeCode(input.code);
  const libelle = String(input.libelle || "").trim();
  const actif = input.actif !== false;

  if (!code || !libelle) {
    throw new Error("CODE_LIBELLE_REQUIS");
  }
  if (code.length > 40) {
    throw new Error("CODE_TROP_LONG");
  }

  if (input.id) {
    const existant = await getAxeById(input.id);
    if (!existant || existant.type_axe !== "bailleur") {
      throw new Error("BAILLEUR_INTROUVABLE");
    }
    if (codeBailleurProtege(existant.code) && code !== existant.code) {
      throw new Error("BAILLEUR_CODE_IMMUTABLE");
    }
    const res = await query<AxeAnalytique>(
      `UPDATE axes_analytiques
       SET code = $2, libelle = $3, actif = $4
       WHERE id = $1 AND type_axe = 'bailleur'
       RETURNING id, code, libelle, type_axe, actif, cree_le`,
      [input.id, code, libelle, actif]
    );
    if (!res.rows[0]) throw new Error("BAILLEUR_INTROUVABLE");
    return res.rows[0];
  }

  const res = await query<AxeAnalytique>(
    `INSERT INTO axes_analytiques (code, libelle, type_axe, actif)
     VALUES ($1, $2, 'bailleur', $3)
     RETURNING id, code, libelle, type_axe, actif, cree_le`,
    [code, libelle, actif]
  );
  return res.rows[0];
}

export async function deleteAxeBailleur(id: string) {
  const existant = await getAxeById(id);
  if (!existant || existant.type_axe !== "bailleur") {
    throw new Error("BAILLEUR_INTROUVABLE");
  }

  const reference = await axeEstReference(id);
  const rattache = await query<{ n: string }>(
    `SELECT COUNT(*)::text AS n FROM projet_bailleurs WHERE axe_bailleur_id = $1`,
    [id]
  );
  const lie = Number(rattache.rows[0]?.n || 0) > 0;

  if (codeBailleurProtege(existant.code) || reference || lie) {
    const res = await query<AxeAnalytique>(
      `UPDATE axes_analytiques SET actif = FALSE
       WHERE id = $1
       RETURNING id, code, libelle, type_axe, actif, cree_le`,
      [id]
    );
    return { mode: "desactive" as const, axe: res.rows[0] };
  }

  await query(`DELETE FROM axes_analytiques WHERE id = $1`, [id]);
  return { mode: "supprime" as const, axe: existant };
}
