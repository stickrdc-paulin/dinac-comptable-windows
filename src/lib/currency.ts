/** Multi-devises DINAC : CDF / USD, taux du jour, conversion conditionnelle. */

export type DeviseCode = "CDF" | "USD";

/** Devise d’un compte feuille, ou null pour un parent multi-devises. */
export type DeviseCompte = DeviseCode | null;

export const DEVISES: DeviseCode[] = ["CDF", "USD"];

/** Ordre d’affichage et de saisie : USD d’abord, CDF ensuite. */
export const DEVISES_AFFICHAGE: DeviseCode[] = ["USD", "CDF"];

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

/** Montant CSV : toujours deux décimales, virgule, zéro = 0,00. */
export function formatCsvMontant(
  n: number | string | null | undefined
): string {
  if (n == null || n === "") return "";
  const v = roundMoney(Number(n));
  const safe = Number.isFinite(v) ? v : 0;
  return safe.toFixed(2).replace(".", ",");
}

/** Nombre fr-FR à 2 décimales — zéro → « 0,00 », jamais tiret. */
export function formatMoneyNumber(
  n: number | string | null | undefined
): string {
  const v = typeof n === "string" ? nombreMontantSaisi(n) : Number(n);
  const safe = Number.isFinite(v) ? v : 0;
  return safe.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Lit 50,00 ou 50.00. Les espaces de milliers sont ignorés. */
export function nombreMontantSaisi(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const brut = String(v ?? "")
    .trim()
    .replace(/\s/g, "")
    .replace(/\u00a0/g, "");
  if (!brut) return 0;
  const normalise = brut.includes(",")
    ? brut.replace(/\./g, "").replace(",", ".")
    : brut;
  const n = Number(normalise);
  return Number.isFinite(n) ? n : 0;
}

/** Champ de saisie : 50,00, sans devise. La devise reste à côté. */
export function montantChampSaisie(n: number | string | null | undefined): string {
  return formatMoneyNumber(nombreMontantSaisi(n));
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

/** Paire native : USD d’abord, CDF ensuite. Zéro reste 0,00 avec la devise. */
export function formatPaireMontants(
  usd: number | string | null | undefined,
  cdf: number | string | null | undefined
): string {
  return `${formatMontantDevise(usd, "USD")} · ${formatMontantDevise(cdf, "CDF")}`;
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
 * Conversion officielle, Acte uniforme SYCEBNL et chapitre 22 du SYSCOHADA :
 * la trésorerie cède une devise et reçoit l’autre, au cours du jour.
 * Les montants sont tenus en unité monétaire légale. La pièce s’équilibre
 * en contrevaleur CDF. Elle n’équilibre pas le CDF natif et l’USD natif
 * séparément. Aucun compte de position n’est utilisé.
 * Un cours unique ne crée pas d’écart : 676 et 776 servent à la clôture
 * des disponibilités, et au règlement lorsque le cours a changé.
 */
export function buildLignesChange(opts: {
  compteTresoId: string;
  sens: SensChange;
  montantSource: number;
  tauxDirectionUsd: number;
  libelle?: string;
}): {
  lignes: LigneChange[];
  montantUsd: number;
  montantCdf: number;
  montantCvUsd: number;
  ecartCdf: number;
  tauxApplique: number;
} {
  if (!opts.compteTresoId) {
    throw new Error("COMPTES_CHANGE_MANQUANTS");
  }
  const montantSource = roundMoney(opts.montantSource);
  if (!(montantSource > 0)) throw new Error("MONTANT_INVALIDE");
  const tauxDirectionUsd = Number(opts.tauxDirectionUsd);
  if (!(tauxDirectionUsd > 0)) {
    throw new Error("TAUX_MANQUANT");
  }

  let montantUsd: number;
  let montantCdf: number;
  const deviseSaisie: DeviseCode =
    opts.sens === "USD_VERS_CDF" ? "USD" : "CDF";

  if (opts.sens === "USD_VERS_CDF") {
    montantUsd = montantSource;
    montantCdf = roundMoney(montantSource * tauxDirectionUsd);
  } else if (opts.sens === "CDF_VERS_USD") {
    montantCdf = montantSource;
    montantUsd = roundMoney(montantSource / tauxDirectionUsd);
  } else {
    throw new Error("SENS_CHANGE_INVALIDE");
  }

  if (!(montantUsd > 0) || !(montantCdf > 0)) {
    throw new Error("MONTANT_INVALIDE");
  }

  const montantCvUsd = roundMoney(montantUsd * tauxDirectionUsd);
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
    taux_cdf: tauxVersCdf({ devise, tauxAchatUsd: tauxDirectionUsd }),
    montant_saisi: montantSource,
    devise_saisie: deviseSaisie,
    libelle: opts.libelle,
  });

  const lignes: LigneChange[] = [];
  if (opts.sens === "USD_VERS_CDF") {
    lignes.push(ligne(opts.compteTresoId, 0, montantUsd, "USD"));
    lignes.push(ligne(opts.compteTresoId, montantCdf, 0, "CDF"));
  } else {
    lignes.push(ligne(opts.compteTresoId, 0, montantCdf, "CDF"));
    lignes.push(ligne(opts.compteTresoId, montantUsd, 0, "USD"));
  }

  if (!isBalancedContrevaleurCdf(lignes)) {
    throw new Error("ECRITURE_NON_EQUILIBREE");
  }

  return {
    lignes,
    montantUsd,
    montantCdf,
    montantCvUsd,
    ecartCdf: 0,
    tauxApplique: tauxDirectionUsd,
  };
}

export type SensReglement = "PAIEMENT" | "ENCAISSEMENT";

export type LigneReglement = LigneChange;

/** Contrevaleur CDF au taux direction (FC pour 1 USD). */
export function contrevaleurAuTauxDirection(
  montant: number,
  devise: DeviseCode,
  tauxDirectionUsd: number
): number {
  const m = roundMoney(montant);
  if (devise === "CDF") return m;
  const t = Number(tauxDirectionUsd);
  if (!(t > 0)) throw new Error("TAUX_MANQUANT");
  return roundMoney(m * t);
}

/**
 * USD nécessaires pour couvrir un montant CDF, avec résidu CDF d’arrondi
 * (centimes USD × taux).
 */
/** Paiement de salaire : contrepartie 422. L’ancien 421 reste reconnu. Les autres règlements gardent le taux direction. */
export function estContrepartieSalaire(numero: string | null | undefined) {
  const n = String(numero || "").trim();
  return n.startsWith("422") || n.startsWith("421");
}

export function usdPourCouvrirCdf(
  montantCdf: number,
  tauxDirectionUsd: number
): { montantUsd: number; residuCdf: number } {
  const t = Number(tauxDirectionUsd);
  if (!(t > 0)) throw new Error("TAUX_MANQUANT");
  const cdf = roundMoney(montantCdf);
  let usd = roundMoney(cdf / t);
  let back = roundMoney(usd * t);
  let residu = roundMoney(cdf - back);
  while (residu < -0.004 && usd >= 0.01) {
    usd = roundMoney(usd - 0.01);
    back = roundMoney(usd * t);
    residu = roundMoney(cdf - back);
  }
  return { montantUsd: usd, residuCdf: residu };
}

/** CDF nécessaires pour couvrir un montant USD. */
export function cdfPourCouvrirUsd(
  montantUsd: number,
  tauxDirectionUsd: number
): number {
  const t = Number(tauxDirectionUsd);
  if (!(t > 0)) throw new Error("TAUX_MANQUANT");
  return roundMoney(roundMoney(montantUsd) * t);
}

export function couvertureReglement(opts: {
  montantObligation: number;
  deviseObligation: DeviseCode;
  montantCdf: number;
  montantUsd: number;
  tauxDirectionUsd: number;
}): { ok: boolean; obligationCv: number; reglementCv: number; ecartCdf: number } {
  const taux = Number(opts.tauxDirectionUsd);
  if (!(taux > 0)) throw new Error("TAUX_MANQUANT");
  const obligationCv = contrevaleurAuTauxDirection(
    opts.montantObligation,
    opts.deviseObligation,
    taux
  );
  const reglementCv = roundMoney(
    roundMoney(opts.montantCdf || 0) + roundMoney(opts.montantUsd || 0) * taux
  );
  const ecartCdf = roundMoney(reglementCv - obligationCv);
  return {
    ok: Math.abs(ecartCdf) < 0.015,
    obligationCv,
    reglementCv,
    ecartCdf,
  };
}

/**
 * Emprunt ou prêt de l’annexe SYCEBNL.
 * 181, 182 et 188 sont des emprunts. 271 et 272 sont des prêts.
 * Les fonds 16, les dépôts et les créances d’exploitation restent hors de ce cas.
 */
export function estCompteEmpruntOuPret(numero: string | null | undefined): boolean {
  return /^(181|182|188|271|272)/.test(String(numero || ""));
}

/**
 * Créance ou dette dont le règlement en devises isole l’écart de cours.
 * Exploitation et tiers : 40 à 45, 47, 48 hors écarts de conversion.
 * Emprunts et prêts : 181, 182, 188, 271, 272.
 * Les fonds 16 et 46 restent hors de ce règlement.
 */
export function estCompteReglementAvecEcartChange(
  numero: string | null | undefined
): boolean {
  const n = String(numero || "");
  if (estCompteEmpruntOuPret(n)) return true;
  if (/^(16|46|478|479|49)/.test(n)) return false;
  return /^4[0-8]/.test(n);
}

/**
 * Écart de règlement d’un emprunt ou d’un prêt en devises.
 * Le coût historique est la contrevaleur encore ouverte.
 * Un paiement d’emprunt ou un encaissement de prêt réduit ce solde.
 * Une perte va au débit, un gain au crédit, sur 676 ou 776.
 */
export function ecartReglementFinancier(opts: {
  sens: SensReglement;
  montantUsd: number;
  tauxDirectionUsd: number;
  soldeUsdDebitMoinsCredit: number;
  contrevaleurDebitMoinsCredit: number;
}): {
  applique: boolean;
  perte: boolean;
  montantCdf: number;
  contrevaleurHistorique: number;
  contrevaleurJour: number;
} {
  const montantUsd = roundMoney(opts.montantUsd);
  const taux = Number(opts.tauxDirectionUsd);
  const openUsd = roundMoney(opts.soldeUsdDebitMoinsCredit);
  const openCv = roundMoney(opts.contrevaleurDebitMoinsCredit);
  const vide = {
    applique: false,
    perte: false,
    montantCdf: 0,
    contrevaleurHistorique: 0,
    contrevaleurJour: 0,
  };
  if (!(montantUsd > 0) || !(taux > 0)) return vide;
  const paiement = opts.sens === "PAIEMENT";
  const reduit =
    (openUsd > 0.009 && !paiement) || (openUsd < -0.009 && paiement);
  if (!reduit) return vide;
  if (Math.abs(openUsd) + 0.009 < montantUsd) {
    throw new Error("REGLEMENT_SOLDE_FINANCIER");
  }
  if (openUsd * openCv < 0) {
    throw new Error("REGLEMENT_COUT_HISTORIQUE");
  }
  const contrevaleurHistorique = roundMoney(
    montantUsd * Math.abs(openCv / openUsd)
  );
  const contrevaleurJour = roundMoney(montantUsd * taux);
  const ecart = roundMoney(contrevaleurJour - contrevaleurHistorique);
  if (Math.abs(ecart) < 0.005) {
    return {
      ...vide,
      applique: true,
      contrevaleurHistorique,
      contrevaleurJour,
    };
  }
  const perte = paiement ? ecart > 0 : ecart < 0;
  return {
    applique: true,
    perte,
    montantCdf: Math.abs(ecart),
    contrevaleurHistorique,
    contrevaleurJour,
  };
}

/**
 * Règlement d’un paiement ou d’un encaissement dans la devise de l’obligation.
 * La conversion USD↔CDF est une écriture de change séparée.
 * Le règlement en USD d’une créance, d’une dette, d’un emprunt ou d’un prêt
 * isole l’écart de cours sur 676000 ou 776000, contre le coût historique encore ouvert.
 * 656 et 756 restent fermés.
 */
export function buildLignesReglement(opts: {
  compteContrepartieId: string;
  compteTresoId: string;
  compteChangeUsdId?: string;
  compteChangeCdfId?: string;
  comptePerteChangeId?: string;
  compteGainChangeId?: string;
  numeroContrepartie?: string;
  soldeUsdDebitMoinsCredit?: number;
  contrevaleurDebitMoinsCredit?: number;
  sens: SensReglement;
  montantObligation: number;
  deviseObligation: DeviseCode;
  montantCdf: number;
  montantUsd: number;
  tauxDirectionUsd: number;
  libelle?: string;
}): {
  lignes: LigneReglement[];
  mixteOuCroise: boolean;
  tauxDirectionUsd: number;
  montantCdf: number;
  montantUsd: number;
  ecartChangeCdf: number;
} {
  if (!opts.compteContrepartieId || !opts.compteTresoId) {
    throw new Error("COMPTES_REQUIS");
  }
  if (opts.compteContrepartieId === opts.compteTresoId) {
    throw new Error("CONTREPARTIE_IDENTIQUE");
  }
  if (opts.sens !== "PAIEMENT" && opts.sens !== "ENCAISSEMENT") {
    throw new Error("SENS_REGLEMENT_INVALIDE");
  }
  const montantObligation = roundMoney(opts.montantObligation);
  if (!(montantObligation > 0)) throw new Error("MONTANT_INVALIDE");
  const montantCdf = roundMoney(opts.montantCdf || 0);
  const montantUsd = roundMoney(opts.montantUsd || 0);
  if (montantCdf < 0 || montantUsd < 0) throw new Error("MONTANT_INVALIDE");
  if (!(montantCdf > 0) && !(montantUsd > 0)) {
    throw new Error("MONTANT_INVALIDE");
  }
  const tauxDirectionUsd = Number(opts.tauxDirectionUsd);
  if (!(tauxDirectionUsd > 0)) throw new Error("TAUX_MANQUANT");

  const couv = couvertureReglement({
    montantObligation,
    deviseObligation: opts.deviseObligation,
    montantCdf,
    montantUsd,
    tauxDirectionUsd,
  });
  if (!couv.ok) throw new Error("REGLEMENT_MONTANTS_INCOHERENTS");

  const paiement = opts.sens === "PAIEMENT";
  const ligne = (
    compteId: string,
    debit: number,
    credit: number,
    devise: DeviseCode
  ): LigneReglement => ({
    compteId,
    debit: roundMoney(debit),
    credit: roundMoney(credit),
    devise,
    taux_cdf: tauxVersCdf({ devise, tauxAchatUsd: tauxDirectionUsd }),
    montant_saisi: montantObligation,
    devise_saisie: opts.deviseObligation,
    libelle: opts.libelle,
  });

  const lignes: LigneReglement[] = [];
  const dContre = paiement ? montantObligation : 0;
  const cContre = paiement ? 0 : montantObligation;
  lignes.push(
    ligne(
      opts.compteContrepartieId,
      dContre,
      cContre,
      opts.deviseObligation
    )
  );

  if (montantCdf > 0) {
    lignes.push(
      ligne(
        opts.compteTresoId,
        paiement ? 0 : montantCdf,
        paiement ? montantCdf : 0,
        "CDF"
      )
    );
  }
  if (montantUsd > 0) {
    lignes.push(
      ligne(
        opts.compteTresoId,
        paiement ? 0 : montantUsd,
        paiement ? montantUsd : 0,
        "USD"
      )
    );
  }

  const memeDevise =
    (opts.deviseObligation === "CDF" && montantUsd === 0) ||
    (opts.deviseObligation === "USD" && montantCdf === 0);
  if (!memeDevise) throw new Error("CONVERSION_CHANGE_SEPAREE");

  let ecartChangeCdf = 0;
  if (
    opts.deviseObligation === "USD" &&
    estCompteReglementAvecEcartChange(opts.numeroContrepartie) &&
    opts.soldeUsdDebitMoinsCredit != null &&
    opts.contrevaleurDebitMoinsCredit != null
  ) {
    const ecart = ecartReglementFinancier({
      sens: opts.sens,
      montantUsd: montantObligation,
      tauxDirectionUsd,
      soldeUsdDebitMoinsCredit: opts.soldeUsdDebitMoinsCredit,
      contrevaleurDebitMoinsCredit: opts.contrevaleurDebitMoinsCredit,
    });
    if (ecart.montantCdf > 0) {
      const compteResultat = ecart.perte
        ? opts.comptePerteChangeId
        : opts.compteGainChangeId;
      if (!compteResultat) throw new Error("COMPTES_CHANGE_MANQUANTS");
      ecartChangeCdf = ecart.montantCdf;
      const debitPerte = ecart.perte;
      lignes.push({
        compteId: compteResultat,
        debit: debitPerte ? ecart.montantCdf : 0,
        credit: debitPerte ? 0 : ecart.montantCdf,
        devise: "CDF",
        taux_cdf: 1,
        montant_saisi: ecart.montantCdf,
        devise_saisie: "CDF",
        libelle: opts.libelle,
      });
      lignes.push({
        compteId: opts.compteContrepartieId,
        debit: debitPerte ? 0 : ecart.montantCdf,
        credit: debitPerte ? ecart.montantCdf : 0,
        devise: "CDF",
        taux_cdf: 1,
        montant_saisi: ecart.montantCdf,
        devise_saisie: "CDF",
        libelle: opts.libelle,
      });
    }
  }

  if (!isBalancedNatifParDevise(lignes) || !isBalancedContrevaleurCdf(lignes)) {
    throw new Error("ECRITURE_NON_EQUILIBREE");
  }

  return {
    lignes,
    mixteOuCroise: !memeDevise,
    tauxDirectionUsd,
    montantCdf,
    montantUsd,
    ecartChangeCdf,
  };
}

/**
 * Positions 478 d’un règlement croisé ou mixte.
 * `null` si les comptes 478 manquent alors que les devises diffèrent.
 * Tableau vide si même devise, ou si les montants ne couvrent pas l’obligation.
 */
export function lignesPositionsChangeReglement(opts: {
  sens: SensReglement;
  montantObligation: number;
  deviseObligation: DeviseCode;
  montantCdf: number;
  montantUsd: number;
  tauxDirectionUsd: number;
  compteChangeUsdId: string;
  compteChangeCdfId: string;
}): LigneReglement[] | null {
  const montantObligation = roundMoney(opts.montantObligation);
  const montantCdf = roundMoney(opts.montantCdf || 0);
  const montantUsd = roundMoney(opts.montantUsd || 0);
  const tauxDirectionUsd = Number(opts.tauxDirectionUsd);
  if (!(montantObligation > 0) || !(tauxDirectionUsd > 0)) return [];
  const memeDevise =
    (opts.deviseObligation === "CDF" && montantUsd === 0) ||
    (opts.deviseObligation === "USD" && montantCdf === 0);
  if (memeDevise) return [];
  if (!opts.compteChangeUsdId || !opts.compteChangeCdfId) return null;
  const couv = couvertureReglement({
    montantObligation,
    deviseObligation: opts.deviseObligation,
    montantCdf,
    montantUsd,
    tauxDirectionUsd,
  });
  if (!couv.ok) return [];
  let cdfViaFx = 0;
  let usdViaFx = 0;
  if (opts.deviseObligation === "CDF") {
    cdfViaFx = roundMoney(montantObligation - montantCdf);
    usdViaFx = montantUsd;
  } else {
    usdViaFx = roundMoney(montantObligation - montantUsd);
    cdfViaFx = montantCdf;
  }
  if (!(cdfViaFx > 0.009) || !(usdViaFx > 0.009)) return [];
  const paiement = opts.sens === "PAIEMENT";
  const usdSort =
    (paiement && opts.deviseObligation === "CDF") ||
    (!paiement && opts.deviseObligation === "USD");
  const ligne = (
    compteId: string,
    debit: number,
    credit: number,
    devise: DeviseCode
  ): LigneReglement => ({
    compteId,
    debit: roundMoney(debit),
    credit: roundMoney(credit),
    devise,
    taux_cdf: tauxVersCdf({ devise, tauxAchatUsd: tauxDirectionUsd }),
    montant_saisi: montantObligation,
    devise_saisie: opts.deviseObligation,
  });
  if (usdSort) {
    return [
      ligne(opts.compteChangeUsdId, usdViaFx, 0, "USD"),
      ligne(opts.compteChangeCdfId, 0, cdfViaFx, "CDF"),
    ];
  }
  return [
    ligne(opts.compteChangeUsdId, 0, usdViaFx, "USD"),
    ligne(opts.compteChangeCdfId, cdfViaFx, 0, "CDF"),
  ];
}

export type LigneDisponible = {
  compteId: string;
  debit: number;
  credit: number;
  devise?: string | null;
};

/** Disponible trésorerie après la pièce, par devise native (classe 5 débitrice). */
export function disponibleApresLignes(opts: {
  compteId: string;
  soldeCdf: number;
  soldeUsd: number;
  lignes: LigneDisponible[];
}): { cdf: number; usd: number } {
  return soldeApresLignes({ ...opts, sensSolde: "debiteur" });
}

/**
 * Solde après enregistrement, par devise native.
 * Débiteur : + débit − crédit. Créditeur : + crédit − débit.
 */
export function soldeApresLignes(opts: {
  compteId: string;
  soldeCdf: number;
  soldeUsd: number;
  lignes: LigneDisponible[];
  sensSolde?: string | null;
}): { cdf: number; usd: number } {
  let cdf = roundMoney(Number(opts.soldeCdf || 0));
  let usd = roundMoney(Number(opts.soldeUsd || 0));
  const crediteur =
    String(opts.sensSolde || "debiteur").toLowerCase() === "crediteur";
  for (const l of opts.lignes) {
    if (String(l.compteId) !== String(opts.compteId)) continue;
    const debit = roundMoney(Number(l.debit || 0));
    const credit = roundMoney(Number(l.credit || 0));
    const delta = crediteur
      ? roundMoney(credit - debit)
      : roundMoney(debit - credit);
    if (normalizeDevise(l.devise || "CDF") === "USD") {
      usd = roundMoney(usd + delta);
    } else {
      cdf = roundMoney(cdf + delta);
    }
  }
  return { cdf, usd };
}
