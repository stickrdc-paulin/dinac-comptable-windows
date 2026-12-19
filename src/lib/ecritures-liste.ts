/** Affichage liste « Dernières écritures » — dates, contrepassation, montants natifs. */

export function formatDateListe(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || "");
}

export function estEcritureContrepassation(
  libelle: string | null | undefined,
  piece?: string | null
): boolean {
  const l = String(libelle || "");
  const p = String(piece || "");
  return (
    /contrepass/i.test(l) ||
    /^annulation\b/i.test(l) ||
    /^CP[-_]/i.test(p) ||
    /[-_]CP$/i.test(p)
  );
}

/** Badge seulement si le libellé ne dit déjà pas contrepassation / annulation. */
export function afficherBadgeContrepassation(
  libelle: string | null | undefined,
  piece?: string | null
): boolean {
  if (!estEcritureContrepassation(libelle, piece)) return false;
  const l = String(libelle || "");
  return !(/contrepass/i.test(l) || /^annulation\b/i.test(l));
}

export type TotauxDeviseListe = {
  debitCdf: number;
  creditCdf: number;
  debitUsd: number;
  creditUsd: number;
};

export function totauxListeDepuisRow(row: {
  debit_cdf?: string | number | null;
  credit_cdf?: string | number | null;
  debit_usd?: string | number | null;
  credit_usd?: string | number | null;
  total_debit?: string | number | null;
  total_credit?: string | number | null;
  devise?: string | null;
}): TotauxDeviseListe {
  const hasSplit =
    row.debit_cdf != null ||
    row.credit_cdf != null ||
    row.debit_usd != null ||
    row.credit_usd != null;
  if (hasSplit) {
    return {
      debitCdf: Number(row.debit_cdf || 0),
      creditCdf: Number(row.credit_cdf || 0),
      debitUsd: Number(row.debit_usd || 0),
      creditUsd: Number(row.credit_usd || 0),
    };
  }
  const usd = String(row.devise || "").toUpperCase() === "USD";
  return {
    debitCdf: usd ? 0 : Number(row.total_debit || 0),
    creditCdf: usd ? 0 : Number(row.total_credit || 0),
    debitUsd: usd ? Number(row.total_debit || 0) : 0,
    creditUsd: usd ? Number(row.total_credit || 0) : 0,
  };
}

export function listeMixteDevises(t: TotauxDeviseListe): boolean {
  const cdf = t.debitCdf !== 0 || t.creditCdf !== 0;
  const usd = t.debitUsd !== 0 || t.creditUsd !== 0;
  return cdf && usd;
}

export function listeUsdSeul(t: TotauxDeviseListe): boolean {
  const cdf = t.debitCdf !== 0 || t.creditCdf !== 0;
  const usd = t.debitUsd !== 0 || t.creditUsd !== 0;
  return usd && !cdf;
}
