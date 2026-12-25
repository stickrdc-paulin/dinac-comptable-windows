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

export function contrevaleurPieceDepuisLignes(
  lignes: {
    debit?: string | number | null;
    credit?: string | number | null;
    taux_cdf?: string | number | null;
  }[]
): { debit: number; credit: number } {
  let debit = 0;
  let credit = 0;
  for (const ligne of lignes) {
    const taux = Number(ligne.taux_cdf || 0);
    const facteur = taux > 0 ? taux : 1;
    debit += Number(ligne.debit || 0) * facteur;
    credit += Number(ligne.credit || 0) * facteur;
  }
  return { debit, credit };
}

/**
 * Une pièce ordinaire s’équilibre dans chaque devise native.
 * Une conversion, ou un report qui la suit, s’équilibre en francs :
 * les quantités natives restent visibles, sans déclarer la pièce fausse
 * lorsque le bilan légal est juste.
 */
export function pieceEquilibreePourEcran(
  totaux: TotauxPieceDevise,
  opts?: {
    ecritureChange?: boolean | null;
    piece?: string | null;
    contrevaleurDebit?: number | null;
    contrevaleurCredit?: number | null;
  }
): boolean {
  if (pieceEquilibreeParDevise(totaux)) return true;
  const reports = String(opts?.piece || "").startsWith("AN-");
  if (!opts?.ecritureChange && !reports) return false;
  const debit = Number(opts?.contrevaleurDebit || 0);
  const credit = Number(opts?.contrevaleurCredit || 0);
  return Math.abs(debit - credit) < 0.005;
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
  contrevaleur_debit?: string | number | null;
  contrevaleur_credit?: string | number | null;
  ecriture_change?: boolean | string | null;
  piece?: string | null;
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
