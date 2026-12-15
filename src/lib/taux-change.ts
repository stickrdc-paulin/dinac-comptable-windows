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

/** Taux USD→CDF le plus récent à la date (ou avant). */
export async function getTauxUsdCdf(dateIso: string): Promise<number | null> {
  const res = await query<{ taux: string }>(
    `SELECT taux::text FROM taux_change
     WHERE devise_source = 'USD' AND devise_cible = 'CDF'
       AND date_taux <= $1::date
     ORDER BY date_taux DESC
     LIMIT 1`,
    [dateIso]
  );
  if (!res.rows[0]) return null;
  const t = Number(res.rows[0].taux);
  return t > 0 ? t : null;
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

  // Miroir inverse pour faciliter les lectures (précision 6 décimales).
  const inverse = Math.round((1 / taux) * 1e6) / 1e6;
  await query(
    `INSERT INTO taux_change (date_taux, devise_source, devise_cible, taux, source_info)
     VALUES ($1::date, $2, $3, $4, $5)
     ON CONFLICT (date_taux, devise_source, devise_cible)
     DO UPDATE SET taux = EXCLUDED.taux, source_info = EXCLUDED.source_info`,
    [
      input.dateTaux,
      cible,
      source,
      inverse,
      input.sourceInfo ? `inverse:${input.sourceInfo}` : "inverse",
    ]
  );

  return res.rows[0];
}
