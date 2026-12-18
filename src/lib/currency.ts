/** Multi-devises DINAC : CDF / USD, taux du jour, conversion conditionnelle. */

export type DeviseCode = "CDF" | "USD";

/** Devise d’un compte feuille, ou null pour un parent multi-devises. */
export type DeviseCompte = DeviseCode | null;

export const DEVISES: DeviseCode[] = ["CDF", "USD"];

export function isDevise(v: unknown): v is DeviseCode {
  return v === "CDF" || v === "USD";
}

export function normalizeDevise(v: unknown, fallback: DeviseCode = "CDF"): DeviseCode {
  const s = String(v || "").toUpperCase();
  return isDevise(s) ? s : fallback;
}

/** Parse devise compte : null / "" / MULTI → parent ; sinon CDF|USD. */
export function parseDeviseCompte(v: unknown): DeviseCompte {
  if (v == null) return null;
  const s = String(v).trim().toUpperCase();
  if (!s || s === "MULTI" || s === "PARENT" || s === "NONE") return null;
  return isDevise(s) ? s : null;
}

export function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

/** Nombre fr-FR à 2 décimales — zéro → « 0,00 », jamais tiret. */
export function formatMoneyNumber(
  n: number | string | null | undefined
): string {
  const v = Number(n);
  const safe = Number.isFinite(v) ? v : 0;
  return safe.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Style Sage bi-devises : toujours « 1 234,00 CDF » / « 0,00 USD ».
 * Jamais de montant nu ni de tiret « — » pour un zéro.
 */
export function formatMontantDevise(
  n: number | string | null | undefined,
  devise?: string | null
): string {
  return `${formatMoneyNumber(n)} ${normalizeDevise(devise)}`;
}

/**
 * Interprète une valeur stockée comme FC pour 1 USD.
 * Ancien modèle : CDF→USD pouvait être un inverse (< 1) → conversion en FC/USD.
 */
export function asFcParUsd(raw: number | null | undefined): number | null {
  const t = Number(raw);
  if (!(t > 0)) return null;
  if (t < 1) {
    const inv = 1 / t;
    return inv > 0 ? Math.round(inv * 1e6) / 1e6 : null;
  }
  return t;
}

/** Libellé historique pour une ligne stockée (achat / vente USD). */
export function libellePaireTaux(source: string, cible: string): string {
  if (source === "USD" && cible === "CDF") return "Achat USD (FC / 1 USD)";
  if (source === "CDF" && cible === "USD") return "Vente USD (FC / 1 USD)";
  return `${source} → ${cible}`;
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

/** Contrevaleur CDF : 1 CDF = 1 ; 1 USD = taux d’achat (FC pour 1 USD). */
export function tauxVersCdf(opts: {
  devise: DeviseCode;
  tauxAchatUsd: number;
}): number {
  if (opts.devise === "CDF") return 1;
  const t = Number(opts.tauxAchatUsd);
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
  // Demi-centime : refuse un écart de 0,01 FC volontairement saisi.
  return Math.abs(debit - credit) < 0.005 && debit > 0;
}

/**
 * Construit 2 lignes (débit / crédit) à partir d'une somme unique.
 * - Même devise comptes → pas de conversion, même montant.
 * - Devises différentes → conversion au taux du jour :
 *   - USD → CDF : × taux d’achat (FC pour 1 USD)
 *   - CDF → USD : ÷ taux de vente (FC pour 1 USD)
 */
export function buildLignesSommeUnique(opts: {
  compteDebitId: string;
  compteCreditId: string;
  deviseDebit: DeviseCode;
  deviseCredit: DeviseCode;
  montant: number;
  /** Devise dans laquelle la somme est saisie (défaut = devise du compte débité). */
  deviseSaisie?: DeviseCode;
  /** Taux d’achat USD : FC pour 1 USD. */
  tauxAchatUsd: number;
  /**
   * Taux de vente USD : FC pour 1 USD (paramètre distinct).
   * Requis si la conversion va vers USD (division).
   */
  tauxVenteUsd?: number;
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
    tauxAchatUsd: number;
    tauxVenteUsd: number;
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
  const tauxAchatUsd = Number(opts.tauxAchatUsd);
  const tauxVenteUsd = Number(opts.tauxVenteUsd || 0);

  function versDevise(cible: DeviseCode): number {
    if (deviseSaisie === cible) {
      return montant;
    }
    if (deviseSaisie === "USD" && cible === "CDF") {
      if (!(tauxAchatUsd > 0)) throw new Error("TAUX_MANQUANT");
      return convertirMontant({
        montant,
        deviseSource: "USD",
        deviseCible: "CDF",
        tauxDirect: tauxAchatUsd,
      }).montant;
    }
    if (deviseSaisie === "CDF" && cible === "USD") {
      if (!(tauxVenteUsd > 0)) throw new Error("TAUX_MANQUANT");
      return roundMoney(montant / tauxVenteUsd);
    }
    return montant;
  }

  const montantDebit = versDevise(opts.deviseDebit);
  const montantCredit = versDevise(opts.deviseCredit);
  const conversionAppliquee = opts.deviseDebit !== opts.deviseCredit;

  if (conversionAppliquee) {
    const needAchat =
      deviseSaisie === "USD" ||
      opts.deviseDebit === "CDF" ||
      opts.deviseCredit === "CDF";
    // Contrevaleur CDF des lignes USD exige toujours le taux d’achat.
    if (needAchat && !(tauxAchatUsd > 0)) throw new Error("TAUX_MANQUANT");
    if (
      deviseSaisie === "CDF" &&
      (opts.deviseDebit === "USD" || opts.deviseCredit === "USD")
    ) {
      if (!(tauxVenteUsd > 0)) throw new Error("TAUX_MANQUANT");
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
        tauxAchatUsd: tauxAchatUsd > 0 ? tauxAchatUsd : 1,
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
        tauxAchatUsd: tauxAchatUsd > 0 ? tauxAchatUsd : 1,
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
      tauxAchatUsd: tauxAchatUsd > 0 ? tauxAchatUsd : 1,
      tauxVenteUsd: tauxVenteUsd > 0 ? tauxVenteUsd : 0,
    },
  };
}
