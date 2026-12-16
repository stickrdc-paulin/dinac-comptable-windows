import { query } from "./db";
import {
  asFcParUsd,
  DeviseCode,
  normalizeDevise,
} from "./currency";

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
  /** Achat USD : combien de FC pour 1 USD. */
  tauxAchatUsd: number | null;
  /** Vente USD : combien de FC pour 1 USD (paramètre distinct). */
  tauxVenteUsd: number | null;
};

/** Défauts Stick : achat 2300 / vente 2280 FC pour 1 USD. */
export const TAUX_ACHAT_USD_DEFAUT = 2300;
export const TAUX_VENTE_USD_DEFAUT = 2280;

export { asFcParUsd, libellePaireTaux } from "./currency";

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

/** Taux d’achat USD (FC pour 1 USD) — stocké USD→CDF. */
export async function getTauxAchatUsd(dateIso: string): Promise<number | null> {
  return asFcParUsd(await getTauxDirect(dateIso, "USD", "CDF"));
}

/** Taux de vente USD (FC pour 1 USD) — stocké sur la paire CDF→USD (valeur FC/USD). */
export async function getTauxVenteUsd(dateIso: string): Promise<number | null> {
  return asFcParUsd(await getTauxDirect(dateIso, "CDF", "USD"));
}

/** @deprecated alias lecture — préférer getTauxAchatUsd */
export async function getTauxUsdCdf(dateIso: string): Promise<number | null> {
  return getTauxAchatUsd(dateIso);
}

/** Les deux taux admin du jour (tous deux en FC pour 1 USD). */
export async function getTauxPairJour(dateIso: string): Promise<TauxPairJour> {
  const [tauxAchatUsd, tauxVenteUsd] = await Promise.all([
    getTauxAchatUsd(dateIso),
    getTauxVenteUsd(dateIso),
  ]);
  return { date: dateIso, tauxAchatUsd, tauxVenteUsd };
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
 * Fixe les deux taux admin du jour (achat + vente), tous deux en FC pour 1 USD.
 * Aucun calcul d’inverse : l’ordonnateur valide les deux valeurs.
 *
 * Stockage :
 * - achat → ligne USD→CDF
 * - vente → ligne CDF→USD (valeur = FC pour 1 USD, pas un inverse)
 */
export async function upsertTauxPairAdmin(input: {
  dateTaux: string;
  tauxAchatUsd: number;
  tauxVenteUsd: number;
  sourceInfo?: string;
}): Promise<{ achat: TauxChangeRow; vente: TauxChangeRow }> {
  const achat = Number(input.tauxAchatUsd);
  const vente = Number(input.tauxVenteUsd);
  if (!(achat > 0) || !(vente > 0)) throw new Error("TAUX_INVALIDE");
  if (achat < 1 || vente < 1) throw new Error("TAUX_FC_PAR_USD_ATTENDU");
  const note = input.sourceInfo || "parametre-admin";

  const rowAchat = await upsertTauxChange({
    dateTaux: input.dateTaux,
    deviseSource: "USD",
    deviseCible: "CDF",
    taux: achat,
    sourceInfo: note.startsWith("achat") ? note : `achat|${note}`,
  });
  const rowVente = await upsertTauxChange({
    dateTaux: input.dateTaux,
    deviseSource: "CDF",
    deviseCible: "USD",
    taux: vente,
    sourceInfo: note.startsWith("vente") ? note : `vente|${note}`,
  });
  return { achat: rowAchat, vente: rowVente };
}
