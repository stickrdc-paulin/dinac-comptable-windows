/**
 * Retraitements App. 21 notes (2)–(8) + helpers engagement App. 22.
 * Base caisse : emploi net = mouvement débit − hausse des dettes liées.
 */

import { query } from "./db";
import {
  idsProjetsRestriction,
  sqlLigneProjetAutorise,
} from "./droits-projets";

export type PeriodeOpts = {
  dateDebut?: string | null;
  dateFin?: string | null;
  exerciceId?: string | null;
  axeProjetId?: string | null;
  axeFondsId?: string | null;
  axeBailleurId?: string | null;
  strictDates?: boolean;
  /** Filtrer une devise native ; défaut = toutes (agrégat natif, pas de CV). */
  devise?: "CDF" | "USD" | null;
};

function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

/** Solde créditeur (crédit − débit) à une date (incluse si `jusqua`, exclusive si `avant`). */
export async function soldesCrediteursParPrefixe(
  opts: PeriodeOpts & {
    prefixeLike: string[];
    mode: "avant" | "jusqua";
  }
) {
  const patterns = opts.prefixeLike;
  if (!patterns.length) return new Map<string, number>();

  const dateOp = opts.mode === "avant" ? "<" : "<=";
  const dateParam =
    opts.mode === "avant" ? opts.dateDebut || null : opts.dateFin || null;
  const projetsAutorises = await idsProjetsRestriction();
  const likeSql = patterns
    .map((_, i) => `c.numero LIKE $${i + 9}`)
    .join(" OR ");
  const applyDates = !opts.exerciceId || opts.strictDates !== false;

  const res = await query<{ numero: string; solde: string }>(
    `SELECT c.numero,
            COALESCE(SUM(l.credit - l.debit), 0)::text AS solde
     FROM comptes c
     LEFT JOIN (
       SELECT l.compte_id, l.debit, l.credit, l.devise
       FROM lignes_ecriture l
       INNER JOIN ecritures e ON e.id = l.ecriture_id
       JOIN comptes cx ON cx.id = l.compte_id
       WHERE (
           $5::boolean = FALSE
           OR ($1::date IS NULL OR e.date_ecriture ${dateOp} $1::date)
         )
         AND ($2::uuid IS NULL OR e.exercice_id = $2)
         AND ($3::uuid IS NULL OR l.axe_projet_id = $3)
         AND ($6::uuid IS NULL OR l.axe_fonds_id = $6)
         AND ($7::uuid IS NULL OR l.axe_bailleur_id = $7)
         AND ${sqlLigneProjetAutorise("l", 8)}
         AND (
           $4::text IS NULL
           OR COALESCE(NULLIF(TRIM(l.devise), ''), COALESCE(NULLIF(TRIM(cx.devise), ''), 'CDF'), 'CDF') = $4
         )
     ) l ON l.compte_id = c.id
     WHERE c.actif = TRUE
       AND (${likeSql})
     GROUP BY c.id, c.numero`,
    [
      dateParam,
      opts.exerciceId || null,
      opts.axeProjetId || null,
      opts.devise || null,
      applyDates,
      opts.axeFondsId || null,
      opts.axeBailleurId || null,
      projetsAutorises,
      ...patterns.map((p) => `${p}%`),
    ]
  );

  const map = new Map<string, number>();
  for (const r of res.rows) {
    map.set(r.numero, roundMoney(Number(r.solde)));
  }
  return map;
}

/** Somme des soldes créditeurs pour un ensemble de préfixes. */
export async function totalSoldeCrediteur(
  opts: PeriodeOpts & {
    prefixeLike: string[];
    mode: "avant" | "jusqua";
    /** Exclure numéros (ex. 4813). */
    exclure?: RegExp;
  }
) {
  const map = await soldesCrediteursParPrefixe(opts);
  let total = 0;
  for (const [numero, solde] of map) {
    if (opts.exclure && opts.exclure.test(numero)) continue;
    total = roundMoney(total + solde);
  }
  return total;
}

/**
 * Hausse de dette créditrice sur la période (N − N−1).
 * Emploi caisse = brut − hausse (on retire la part non décaissée).
 */
export async function hausseDettesCrediteures(
  opts: PeriodeOpts & { prefixeLike: string[]; exclure?: RegExp }
) {
  const [ouv, clot] = await Promise.all([
    totalSoldeCrediteur({ ...opts, mode: "avant" }),
    totalSoldeCrediteur({ ...opts, mode: "jusqua" }),
  ]);
  return {
    ouverture: ouv,
    cloture: clot,
    hausse: roundMoney(clot - ouv),
  };
}

/** Mouvement crédit net (crédit − débit) sur préfixe — ex. compte 166 note (8). */
export async function mouvementCreditNet(
  opts: PeriodeOpts & { prefixeLike: string[] }
) {
  const patterns = opts.prefixeLike;
  if (!patterns.length) return 0;
  const applyDates = !opts.exerciceId || opts.strictDates !== false;
  const projetsAutorises = await idsProjetsRestriction();
  const res = await query<{ mvt: string }>(
    `SELECT COALESCE(SUM(l.credit - l.debit), 0)::text AS mvt
     FROM comptes c
     JOIN lignes_ecriture l ON l.compte_id = c.id
     JOIN ecritures e ON e.id = l.ecriture_id
     WHERE c.actif = TRUE
       AND (${patterns.map((_, i) => `c.numero LIKE $${i + 10}`).join(" OR ")})
       AND ($3::uuid IS NULL OR e.exercice_id = $3)
       AND (
         $5::boolean = FALSE
         OR (
           ($1::date IS NULL OR e.date_ecriture >= $1::date)
           AND ($2::date IS NULL OR e.date_ecriture <= $2::date)
         )
       )
       AND ($4::uuid IS NULL OR l.axe_projet_id = $4)
       AND ($7::uuid IS NULL OR l.axe_fonds_id = $7)
       AND ($8::uuid IS NULL OR l.axe_bailleur_id = $8)
       AND ${sqlLigneProjetAutorise("l", 9)}
       AND (
         $6::text IS NULL
         OR COALESCE(NULLIF(TRIM(l.devise), ''), COALESCE(NULLIF(TRIM(c.devise), ''), 'CDF'), 'CDF') = $6
       )`,
    [
      opts.dateDebut || null,
      opts.dateFin || null,
      opts.exerciceId || null,
      opts.axeProjetId || null,
      applyDates,
      opts.devise || null,
      opts.axeFondsId || null,
      opts.axeBailleurId || null,
      projetsAutorises,
      ...patterns.map((p) => `${p}%`),
    ]
  );
  return roundMoney(Number(res.rows[0]?.mvt || 0));
}

/** Mapping préfixe budgétaire → comptes d’engagement (dettes). */
export function prefixeEngagementPourBudget(comptePrefixe: string): string[] {
  const p = String(comptePrefixe || "");
  if (/^2/.test(p) || /^481/.test(p)) return ["481"];
  if (/^64/.test(p) || /^66/.test(p)) return ["42", "43", "44"];
  if (/^65/.test(p)) return ["401", "467"];
  if (/^6/.test(p)) return ["401", "408"];
  if (/^(162|163|164|462|463|464|161|707|70|75)/.test(p)) return [];
  return ["401"];
}

export type RetraitementLigne = {
  note: string;
  libelle: string;
  montant: number;
  cible: string;
};

/**
 * Calcule les ajustements App. 21 (2)–(8) à appliquer aux totaux d’emplois.
 * Convention caisse : on soustrait la hausse des dettes liées (part non décaissée).
 */
export async function calculerRetraitementsApp21(opts: PeriodeOpts): Promise<{
  lignes: RetraitementLigne[];
  /** À soustraire du total immobilisations (notes 2–3). */
  ajustementImmo: number;
  /** À soustraire des charges 60 (note 4). */
  ajustementAchats: number;
  /** À soustraire des 64 (note 5). */
  ajustementImpots: number;
  /** À soustraire des 65 (note 6). */
  ajustementAutresCharges: number;
  /** À soustraire des 66 (note 7). */
  ajustementPersonnel: number;
  /** À soustraire des 67 (note 8, mvt crédit 166). */
  ajustementFinancier: number;
}> {
  const [
    dettes481,
    dettes4813,
    dettes401,
    dettes44,
    dettes42_43,
    mvt166,
  ] = await Promise.all([
    hausseDettesCrediteures({
      ...opts,
      prefixeLike: ["481"],
      exclure: /^4813/,
    }),
    hausseDettesCrediteures({
      ...opts,
      prefixeLike: ["4813"],
    }),
    hausseDettesCrediteures({
      ...opts,
      prefixeLike: ["401"],
    }),
    hausseDettesCrediteures({
      ...opts,
      prefixeLike: ["44"],
    }),
    hausseDettesCrediteures({
      ...opts,
      prefixeLike: ["42", "43"],
    }),
    mouvementCreditNet({ ...opts, prefixeLike: ["166"] }),
  ]);

  const lignes: RetraitementLigne[] = [];
  const push = (
    note: string,
    libelle: string,
    montant: number,
    cible: string
  ) => {
    if (!montant) return;
    lignes.push({ note, libelle, montant, cible });
  };

  // Note (2) : variation 481 (sauf 4813) — part non décaissée des immo.
  push(
    "(2)",
    "Variation dettes fournisseurs d’investissements (481 hors 4813)",
    dettes481.hausse,
    "immo"
  );
  // Note (3) : 4813
  push(
    "(3)",
    "Variation dettes titres non libérés (4813)",
    dettes4813.hausse,
    "immo"
  );
  // Note (4) : 401
  push(
    "(4)",
    "Variation dettes fournisseurs d’exploitation (401)",
    dettes401.hausse,
    "achats"
  );
  // Note (5) : 44
  push(
    "(5)",
    "Variation dettes fiscales (44)",
    dettes44.hausse,
    "impots"
  );
  // Note (7) : 42/43 (personnel) — note (6) autres charges : 401 déjà en (4) ;
  // complément 467 si besoin via hausse 467 non salariale — rattaché à (6).
  const dettes467 = await hausseDettesCrediteures({
    ...opts,
    prefixeLike: ["467"],
    exclure: /^4671/, // avances logisticiens ≠ dette charge 65
  });
  push(
    "(6)",
    "Variation dettes rattachées autres charges (467 hors avances)",
    dettes467.hausse,
    "autres"
  );
  push(
    "(7)",
    "Variation dettes personnel / sociales (42–43)",
    dettes42_43.hausse,
    "personnel"
  );
  // Note (8) : déduire mvt crédit 166
  push(
    "(8)",
    "Mouvement crédit emprunts et dettes assimilées (166)",
    mvt166,
    "financier"
  );

  return {
    lignes,
    ajustementImmo: roundMoney(dettes481.hausse + dettes4813.hausse),
    ajustementAchats: roundMoney(dettes401.hausse),
    ajustementImpots: roundMoney(dettes44.hausse),
    ajustementAutresCharges: roundMoney(dettes467.hausse),
    ajustementPersonnel: roundMoney(dettes42_43.hausse),
    ajustementFinancier: roundMoney(mvt166),
  };
}
