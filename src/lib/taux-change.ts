import { query } from "./db";
import { DeviseCode, normalizeDevise } from "./currency";

export type TauxChangeRow = {
  id: string;
  date_taux: string;
  devise_source: string;
  devise_cible: string;
  taux: string;
  source_info: string | null;
};

export type TauxPairJour = {
  date: string;
  /** USD → CDF : combien de CDF pour 1 USD (dépenses / conversion USD vers CDF). */
  tauxUsdCdf: number | null;
  /** CDF → USD : combien d’USD pour 1 CDF (taux inverse admin, distinct). */
  tauxCdfUsd: number | null;
};

async function getTauxDirect(
  dateIso: string,
  source: DeviseCode,
  cible: DeviseCode
): Promise<number | null> {
  const res = await query<{ taux: string }>(
    `SELECT taux::text FROM taux_change
     WHERE devise_source = $2 AND devise_cible = $3
       AND date_taux <= $1::date
     ORDER BY date_taux DESC
     LIMIT 1`,
    [dateIso, source, cible]
  );
  if (!res.rows[0]) return null;
  const t = Number(res.rows[0].taux);
  return t > 0 ? t : null;
}

/** Taux USD→CDF le plus récent à la date (ou avant). */
export async function getTauxUsdCdf(dateIso: string): Promise<number | null> {
  return getTauxDirect(dateIso, "USD", "CDF");
}

/** Taux CDF→USD le plus récent à la date (ou avant) — paramètre distinct. */
export async function getTauxCdfUsd(dateIso: string): Promise<number | null> {
  return getTauxDirect(dateIso, "CDF", "USD");
}

/** Les deux taux admin du jour (jamais dérivés l’un de l’autre). */
export async function getTauxPairJour(dateIso: string): Promise<TauxPairJour> {
  const [tauxUsdCdf, tauxCdfUsd] = await Promise.all([
    getTauxUsdCdf(dateIso),
    getTauxCdfUsd(dateIso),
  ]);
  return { date: dateIso, tauxUsdCdf, tauxCdfUsd };
}

export async function listTauxChange(limit = 30): Promise<TauxChangeRow[]> {
  const res = await query<TauxChangeRow>(
    `SELECT id, date_taux::text, devise_source, devise_cible, taux::text, source_info
     FROM taux_change
     ORDER BY date_taux DESC, devise_source
     LIMIT $1`,
    [limit]
  );
  return res.rows;
}

/** Upsert d’une seule paire directionnelle — sans miroir automatique. */
export async function upsertTauxChange(input: {
  dateTaux: string;
  deviseSource: DeviseCode;
  deviseCible: DeviseCode;
  taux: number;
  sourceInfo?: string;
}): Promise<TauxChangeRow> {
  const source = normalizeDevise(input.deviseSource);
  const cible = normalizeDevise(input.deviseCible);
  if (source === cible) throw new Error("DEVISES_IDENTIQUES");
  const taux = Number(input.taux);
  if (!(taux > 0)) throw new Error("TAUX_INVALIDE");

  const res = await query<TauxChangeRow>(
    `INSERT INTO taux_change (date_taux, devise_source, devise_cible, taux, source_info)
     VALUES ($1::date, $2, $3, $4, $5)
     ON CONFLICT (date_taux, devise_source, devise_cible)
     DO UPDATE SET taux = EXCLUDED.taux, source_info = EXCLUDED.source_info
     RETURNING id, date_taux::text, devise_source, devise_cible, taux::text, source_info`,
    [
      input.dateTaux,
      source,
      cible,
      taux,
      input.sourceInfo || null,
    ]
  );

  return res.rows[0];
}

/**
 * Fixe les deux taux admin du jour (USD→CDF et CDF→USD), indépendants.
 * Aucun calcul d’inverse : l’ordonnateur valide les deux valeurs.
 */
export async function upsertTauxPairAdmin(input: {
  dateTaux: string;
  tauxUsdCdf: number;
  tauxCdfUsd: number;
  sourceInfo?: string;
}): Promise<{ usdCdf: TauxChangeRow; cdfUsd: TauxChangeRow }> {
  const usd = Number(input.tauxUsdCdf);
  const cdf = Number(input.tauxCdfUsd);
  if (!(usd > 0) || !(cdf > 0)) throw new Error("TAUX_INVALIDE");
  const note = input.sourceInfo || "parametre-admin";

  const usdCdf = await upsertTauxChange({
    dateTaux: input.dateTaux,
    deviseSource: "USD",
    deviseCible: "CDF",
    taux: usd,
    sourceInfo: note,
  });
  const cdfUsd = await upsertTauxChange({
    dateTaux: input.dateTaux,
    deviseSource: "CDF",
    deviseCible: "USD",
    taux: cdf,
    sourceInfo: note,
  });
  return { usdCdf, cdfUsd };
}
