import { formatMontantDevise, normalizeDevise } from "./currency";

export type TotauxPieceDevise = {
  debitCdf: number;
  creditCdf: number;
  debitUsd: number;
  creditUsd: number;
};

export function totauxPieceDepuisLignes(
  lignes: { debit?: string | number | null; credit?: string | number | null; devise?: string | null }[]
): TotauxPieceDevise {
  const totaux: TotauxPieceDevise = {
    debitCdf: 0,
    creditCdf: 0,
    debitUsd: 0,
    creditUsd: 0,
  };
  for (const ligne of lignes) {
    const debit = Number(ligne.debit || 0);
    const credit = Number(ligne.credit || 0);
    if (normalizeDevise(ligne.devise) === "USD") {
      totaux.debitUsd += debit;
      totaux.creditUsd += credit;
    } else {
      totaux.debitCdf += debit;
      totaux.creditCdf += credit;
    }
  }
  return totaux;
}

export function pieceEquilibreeParDevise(totaux: TotauxPieceDevise): boolean {
  const cdfPresent = totaux.debitCdf !== 0 || totaux.creditCdf !== 0;
  const usdPresent = totaux.debitUsd !== 0 || totaux.creditUsd !== 0;
  if (!cdfPresent && !usdPresent) return true;
  const cdfOk = Math.abs(totaux.debitCdf - totaux.creditCdf) < 0.005;
  const usdOk = Math.abs(totaux.debitUsd - totaux.creditUsd) < 0.005;
  return (!cdfPresent || cdfOk) && (!usdPresent || usdOk);
}

function montantDevisePiece(debit: number, credit: number): number {
  return Math.abs(debit) >= 0.005 ? debit : credit;
}

export function montantPieceAffiche(totaux: TotauxPieceDevise): string {
  const cdf = totaux.debitCdf !== 0 || totaux.creditCdf !== 0;
  const usd = totaux.debitUsd !== 0 || totaux.creditUsd !== 0;
  const montantCdf = montantDevisePiece(totaux.debitCdf, totaux.creditCdf);
  const montantUsd = montantDevisePiece(totaux.debitUsd, totaux.creditUsd);
  if (cdf && usd) {
    return `${formatMontantDevise(montantUsd, "USD")} · ${formatMontantDevise(montantCdf, "CDF")}`;
  }
  if (usd) return formatMontantDevise(montantUsd, "USD");
  return formatMontantDevise(montantCdf, "CDF");
}

export function totauxPieceDepuisRow(row: {
  debit_cdf?: string | number | null;
  credit_cdf?: string | number | null;
  debit_usd?: string | number | null;
  credit_usd?: string | number | null;
  total_debit?: string | number | null;
  total_credit?: string | number | null;
  devise?: string | null;
}): TotauxPieceDevise {
  if (
    row.debit_cdf != null ||
    row.credit_cdf != null ||
    row.debit_usd != null ||
    row.credit_usd != null
  ) {
    return {
      debitCdf: Number(row.debit_cdf || 0),
      creditCdf: Number(row.credit_cdf || 0),
      debitUsd: Number(row.debit_usd || 0),
      creditUsd: Number(row.credit_usd || 0),
    };
  }
  const usd = normalizeDevise(row.devise) === "USD";
  return {
    debitCdf: usd ? 0 : Number(row.total_debit || 0),
    creditCdf: usd ? 0 : Number(row.total_credit || 0),
    debitUsd: usd ? Number(row.total_debit || 0) : 0,
    creditUsd: usd ? Number(row.total_credit || 0) : 0,
  };
}
