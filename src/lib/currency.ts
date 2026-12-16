/** Multi-devises DINAC : CDF / USD, taux du jour, conversion conditionnelle. */

export type DeviseCode = "CDF" | "USD";

export const DEVISES: DeviseCode[] = ["CDF", "USD"];

export function isDevise(v: unknown): v is DeviseCode {
  return v === "CDF" || v === "USD";
}

export function normalizeDevise(v: unknown, fallback: DeviseCode = "CDF"): DeviseCode {
  const s = String(v || "").toUpperCase();
  return isDevise(s) ? s : fallback;
}

export function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

/**
 * Convertit un montant si devise source ≠ devise cible.
 * Sinon retourne le montant inchangé (pas de conversion).
 * `tauxDirect` = unités de devise_cible pour 1 unité de devise_source.
 */
export function convertirMontant(opts: {
  montant: number;
  deviseSource: DeviseCode;
  deviseCible: DeviseCode;
  tauxDirect: number;
}): { montant: number; converti: boolean; tauxApplique: number } {
  const m = roundMoney(opts.montant);
  if (!(m > 0)) {
    return { montant: 0, converti: false, tauxApplique: 1 };
  }
  if (opts.deviseSource === opts.deviseCible) {
    return { montant: m, converti: false, tauxApplique: 1 };
  }
  const taux = Number(opts.tauxDirect);
  if (!(taux > 0)) {
    throw new Error("TAUX_MANQUANT");
  }
  return {
    montant: roundMoney(m * taux),
    converti: true,
    tauxApplique: taux,
  };
}

/** Contrevaleur CDF : 1 CDF = 1 ; 1 USD = taux USD→CDF. */
export function tauxVersCdf(opts: {
  devise: DeviseCode;
  tauxUsdCdf: number;
}): number {
  if (opts.devise === "CDF") return 1;
  const t = Number(opts.tauxUsdCdf);
  if (!(t > 0)) throw new Error("TAUX_MANQUANT");
  return t;
}

export function isBalancedContrevaleurCdf(
  lignes: { debit: number; credit: number; taux_cdf?: number }[]
) {
  const debit = roundMoney(
    lignes.reduce(
      (s, l) => s + Number(l.debit || 0) * Number(l.taux_cdf || 1),
      0
    )
  );
  const credit = roundMoney(
    lignes.reduce(
      (s, l) => s + Number(l.credit || 0) * Number(l.taux_cdf || 1),
      0
    )
  );
  return Math.abs(debit - credit) < 0.02 && debit > 0;
}

/**
 * Construit 2 lignes (débit / crédit) à partir d'une somme unique.
 * - Même devise comptes → pas de conversion, même montant.
 * - Devises différentes → conversion au taux du jour vers la devise du compte d'arrivée.
 */
export function buildLignesSommeUnique(opts: {
  compteDebitId: string;
  compteCreditId: string;
  deviseDebit: DeviseCode;
  deviseCredit: DeviseCode;
  montant: number;
  /** Devise dans laquelle la somme est saisie (défaut = devise du compte débité). */
  deviseSaisie?: DeviseCode;
  /** Taux admin USD → CDF (dépenses / conversion vers CDF). */
  tauxUsdCdf: number;
  /**
   * Taux admin CDF → USD (paramètre distinct, jamais 1/tauxUsdCdf).
   * Requis si la conversion va vers USD.
   */
  tauxCdfUsd?: number;
  libelle?: string;
}): {
  lignes: {
    compteId: string;
    debit: number;
    credit: number;
    devise: DeviseCode;
    taux_cdf: number;
    montant_saisi: number;
    devise_saisie: DeviseCode;
    libelle?: string;
  }[];
  conversion: {
    appliquee: boolean;
    montantDebit: number;
    montantCredit: number;
    deviseDebit: DeviseCode;
    deviseCredit: DeviseCode;
    tauxUsdCdf: number;
    tauxCdfUsd: number;
  };
} {
  const montant = roundMoney(opts.montant);
  if (!(montant > 0)) throw new Error("MONTANT_INVALIDE");
  if (!opts.compteDebitId || !opts.compteCreditId) {
    throw new Error("COMPTES_REQUIS");
  }
  if (opts.compteDebitId === opts.compteCreditId) {
    throw new Error("CONTREPARTIE_IDENTIQUE");
  }

  const deviseSaisie = opts.deviseSaisie || opts.deviseDebit;
  const tauxUsdCdf = Number(opts.tauxUsdCdf);
  const tauxCdfUsd = Number(opts.tauxCdfUsd || 0);

  function versDevise(cible: DeviseCode): number {
    if (deviseSaisie === cible) {
      return montant;
    }
    if (deviseSaisie === "USD" && cible === "CDF") {
      if (!(tauxUsdCdf > 0)) throw new Error("TAUX_MANQUANT");
      return convertirMontant({
        montant,
        deviseSource: "USD",
        deviseCible: "CDF",
        tauxDirect: tauxUsdCdf,
      }).montant;
    }
    if (deviseSaisie === "CDF" && cible === "USD") {
      if (!(tauxCdfUsd > 0)) throw new Error("TAUX_MANQUANT");
      return convertirMontant({
        montant,
        deviseSource: "CDF",
        deviseCible: "USD",
        tauxDirect: tauxCdfUsd,
      }).montant;
    }
    return montant;
  }

  const montantDebit = versDevise(opts.deviseDebit);
  const montantCredit = versDevise(opts.deviseCredit);
  const conversionAppliquee = opts.deviseDebit !== opts.deviseCredit;

  if (conversionAppliquee) {
    const needUsdCdf =
      deviseSaisie === "USD" ||
      opts.deviseDebit === "CDF" ||
      opts.deviseCredit === "CDF";
    const needCdfUsd =
      deviseSaisie === "CDF" ||
      opts.deviseDebit === "USD" ||
      opts.deviseCredit === "USD";
    // Contrevaleur CDF des lignes USD exige toujours le taux USD→CDF admin.
    if (needUsdCdf && !(tauxUsdCdf > 0)) throw new Error("TAUX_MANQUANT");
    if (
      (deviseSaisie === "CDF" &&
        (opts.deviseDebit === "USD" || opts.deviseCredit === "USD")) ||
      (needCdfUsd && deviseSaisie === "CDF")
    ) {
      if (!(tauxCdfUsd > 0)) throw new Error("TAUX_MANQUANT");
    }
  }

  const lignes = [
    {
      compteId: opts.compteDebitId,
      debit: montantDebit,
      credit: 0,
      devise: opts.deviseDebit,
      taux_cdf: tauxVersCdf({
        devise: opts.deviseDebit,
        tauxUsdCdf: tauxUsdCdf > 0 ? tauxUsdCdf : 1,
      }),
      montant_saisi: montant,
      devise_saisie: deviseSaisie,
      libelle: opts.libelle,
    },
    {
      compteId: opts.compteCreditId,
      debit: 0,
      credit: montantCredit,
      devise: opts.deviseCredit,
      taux_cdf: tauxVersCdf({
        devise: opts.deviseCredit,
        tauxUsdCdf: tauxUsdCdf > 0 ? tauxUsdCdf : 1,
      }),
      montant_saisi: montant,
      devise_saisie: deviseSaisie,
      libelle: opts.libelle,
    },
  ];

  if (!isBalancedContrevaleurCdf(lignes)) {
    throw new Error("ECRITURE_NON_EQUILIBREE");
  }

  return {
    lignes,
    conversion: {
      appliquee: conversionAppliquee,
      montantDebit,
      montantCredit,
      deviseDebit: opts.deviseDebit,
      deviseCredit: opts.deviseCredit,
      tauxUsdCdf: tauxUsdCdf > 0 ? tauxUsdCdf : 1,
      tauxCdfUsd: tauxCdfUsd > 0 ? tauxCdfUsd : 0,
    },
  };
}
