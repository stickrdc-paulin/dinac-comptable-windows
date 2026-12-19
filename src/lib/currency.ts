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
 * Réservé à l’écriture de change — jamais à la saisie courante.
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

export type TotauxDevise = { debit: number; credit: number };

/** Totaux natifs débit / crédit par devise de ligne. */
export function totauxNatifParDevise(
  lignes: { debit: number; credit: number; devise?: string | null }[]
): Record<DeviseCode, TotauxDevise> {
  const out: Record<DeviseCode, TotauxDevise> = {
    CDF: { debit: 0, credit: 0 },
    USD: { debit: 0, credit: 0 },
  };
  for (const l of lignes || []) {
    const d = normalizeDevise(l.devise || "CDF");
    out[d].debit = roundMoney(out[d].debit + Number(l.debit || 0));
    out[d].credit = roundMoney(out[d].credit + Number(l.credit || 0));
  }
  return out;
}

/**
 * Chaque devise native présente doit équilibrer (débit = crédit > 0).
 * Une pièce mixte USD/CDF dont seul le CV CDF équilibre est refusée.
 */
export function isBalancedNatifParDevise(
  lignes: { debit: number; credit: number; devise?: string | null }[]
) {
  const totaux = totauxNatifParDevise(lignes);
  let any = false;
  for (const devise of DEVISES) {
    const debit = totaux[devise].debit;
    const credit = totaux[devise].credit;
    if (debit === 0 && credit === 0) continue;
    any = true;
    if (Math.abs(debit - credit) >= 0.005 || !(debit > 0)) return false;
  }
  return any;
}

export type SensChange = "USD_VERS_CDF" | "CDF_VERS_USD";

/**
 * Construit 2 lignes (débit / crédit) à partir d'une somme unique.
 * Pas de conversion automatique : les deux comptes doivent porter la même devise
 * de ligne. Un dépôt USD va en trésorerie USD + crédit ressource USD.
 * La conversion USD↔CDF se fait uniquement par `buildLignesChange`.
 */
export function buildLignesSommeUnique(opts: {
  compteDebitId: string;
  compteCreditId: string;
  deviseDebit: DeviseCode;
  deviseCredit: DeviseCode;
  montant: number;
  /** Devise dans laquelle la somme est saisie (défaut = devise du compte débité). */
  deviseSaisie?: DeviseCode;
  /** Taux d’achat USD : FC pour 1 USD (contrevaleur des lignes USD). */
  tauxAchatUsd: number;
  /**
   * Conservé pour compatibilité d’appel ; inutilisé hors écriture de change.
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

  if (opts.deviseDebit !== opts.deviseCredit) {
    throw new Error("DEVISES_MIXTES_INTERDITES");
  }
  if (deviseSaisie !== opts.deviseDebit) {
    throw new Error("DEVISE_SAISIE_INCOMPATIBLE");
  }
  if (opts.deviseDebit === "USD" && !(tauxAchatUsd > 0)) {
    throw new Error("TAUX_MANQUANT");
  }

  const lignes = [
    {
      compteId: opts.compteDebitId,
      debit: montant,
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
      credit: montant,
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

  if (!isBalancedNatifParDevise(lignes) || !isBalancedContrevaleurCdf(lignes)) {
    throw new Error("ECRITURE_NON_EQUILIBREE");
  }

  return {
    lignes,
    conversion: {
      appliquee: false,
      montantDebit: montant,
      montantCredit: montant,
      deviseDebit: opts.deviseDebit,
      deviseCredit: opts.deviseCredit,
      tauxAchatUsd: tauxAchatUsd > 0 ? tauxAchatUsd : 1,
      tauxVenteUsd: tauxVenteUsd > 0 ? tauxVenteUsd : 0,
    },
  };
}

export type LigneChange = {
  compteId: string;
  debit: number;
  credit: number;
  devise: DeviseCode;
  taux_cdf: number;
  montant_saisi: number;
  devise_saisie: DeviseCode;
  libelle?: string;
};

/**
 * Une conversion = **une seule pièce**, 4 lignes de base (pas 4 écritures) :
 * 1. sortie trésorerie devise cédée
 * 2. entrée trésorerie devise reçue
 * 3. position de change USD (478100) — équilibre natif USD
 * 4. position de change CDF (478200) — équilibre natif CDF
 * Si le taux de vente crée un écart vs la contrevaleur d’achat, une 5ᵉ ligne
 * dans la **même** pièce : gain 776000 ou perte 676000.
 * USD → CDF : taux d’achat admin ; CDF → USD : taux de vente admin.
 */
export function buildLignesChange(opts: {
  compteTresoId: string;
  compteChangeUsdId: string;
  compteChangeCdfId: string;
  compteGainId: string;
  comptePerteId: string;
  sens: SensChange;
  montantSource: number;
  tauxAchatUsd: number;
  tauxVenteUsd: number;
  libelle?: string;
}): {
  lignes: LigneChange[];
  montantUsd: number;
  montantCdf: number;
  montantCvUsd: number;
  ecartCdf: number;
  tauxApplique: number;
} {
  if (
    !opts.compteTresoId ||
    !opts.compteChangeUsdId ||
    !opts.compteChangeCdfId ||
    !opts.compteGainId ||
    !opts.comptePerteId
  ) {
    throw new Error("COMPTES_CHANGE_MANQUANTS");
  }
  const montantSource = roundMoney(opts.montantSource);
  if (!(montantSource > 0)) throw new Error("MONTANT_INVALIDE");
  const tauxAchatUsd = Number(opts.tauxAchatUsd);
  const tauxVenteUsd = Number(opts.tauxVenteUsd);
  if (!(tauxAchatUsd > 0) || !(tauxVenteUsd > 0)) {
    throw new Error("TAUX_MANQUANT");
  }

  let montantUsd: number;
  let montantCdf: number;
  let tauxApplique: number;
  const deviseSaisie: DeviseCode =
    opts.sens === "USD_VERS_CDF" ? "USD" : "CDF";

  if (opts.sens === "USD_VERS_CDF") {
    tauxApplique = tauxAchatUsd;
    montantUsd = montantSource;
    montantCdf = roundMoney(montantSource * tauxAchatUsd);
  } else if (opts.sens === "CDF_VERS_USD") {
    tauxApplique = tauxVenteUsd;
    montantCdf = montantSource;
    montantUsd = roundMoney(montantSource / tauxVenteUsd);
  } else {
    throw new Error("SENS_CHANGE_INVALIDE");
  }

  if (!(montantUsd > 0) || !(montantCdf > 0)) {
    throw new Error("MONTANT_INVALIDE");
  }

  const montantCvUsd = roundMoney(montantUsd * tauxAchatUsd);
  const ligne = (
    compteId: string,
    debit: number,
    credit: number,
    devise: DeviseCode
  ): LigneChange => ({
    compteId,
    debit: roundMoney(debit),
    credit: roundMoney(credit),
    devise,
    taux_cdf: tauxVersCdf({ devise, tauxAchatUsd }),
    montant_saisi: montantSource,
    devise_saisie: deviseSaisie,
    libelle: opts.libelle,
  });

  const lignes: LigneChange[] = [];
  if (opts.sens === "USD_VERS_CDF") {
    lignes.push(ligne(opts.compteTresoId, 0, montantUsd, "USD"));
    lignes.push(ligne(opts.compteTresoId, montantCdf, 0, "CDF"));
    lignes.push(ligne(opts.compteChangeUsdId, montantUsd, 0, "USD"));
    lignes.push(ligne(opts.compteChangeCdfId, 0, montantCvUsd, "CDF"));
  } else {
    lignes.push(ligne(opts.compteTresoId, 0, montantCdf, "CDF"));
    lignes.push(ligne(opts.compteTresoId, montantUsd, 0, "USD"));
    lignes.push(ligne(opts.compteChangeUsdId, 0, montantUsd, "USD"));
    lignes.push(ligne(opts.compteChangeCdfId, montantCvUsd, 0, "CDF"));
  }

  // Écart CDF : contrevaleur USD (taux d’achat) vs CDF réellement échangé.
  const cdfCredit = roundMoney(
    lignes.reduce((s, l) => s + (l.devise === "CDF" ? l.credit : 0), 0)
  );
  const cdfDebit = roundMoney(
    lignes.reduce((s, l) => s + (l.devise === "CDF" ? l.debit : 0), 0)
  );
  const ecartCdf = roundMoney(cdfDebit - cdfCredit);
  if (Math.abs(ecartCdf) >= 0.005) {
    if (ecartCdf > 0) {
      // Débit CDF > crédit CDF → gain 776
      lignes.push(ligne(opts.compteGainId, 0, ecartCdf, "CDF"));
    } else {
      lignes.push(ligne(opts.comptePerteId, roundMoney(-ecartCdf), 0, "CDF"));
    }
  }

  if (!isBalancedNatifParDevise(lignes) || !isBalancedContrevaleurCdf(lignes)) {
    throw new Error("ECRITURE_NON_EQUILIBREE");
  }

  return {
    lignes,
    montantUsd,
    montantCdf,
    montantCvUsd,
    ecartCdf,
    tauxApplique,
  };
}
