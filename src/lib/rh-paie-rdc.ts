/**
 * Paie RDC — calcul bulletin, IRPP, cotisations, contrôles d’ordre.
 * Taux confirmés par textes officiels, ou lus depuis les paramètres admin.
 */

import { roundMoney, usdPourCouvrirCdf } from "./currency";
import { refusPaiementPersonnel } from "./rh-personnel";
import { resolveSalaireBase, type RhAgentFiche, type RhBulletinLigne } from "./rh";
import type { RhSmig } from "./rh-smig";
import { isSmigDefined } from "./rh-smig";

export type RhBaremeIrppTranche = {
  /** Plafond annuel CDF de la tranche ; null = dernière tranche. */
  plafondAnnuelCdf: number | null;
  taux: number;
};

export type RhTauxPaie = {
  cnssSalarie: number;
  cnssEmployeur: number;
  inpp: number;
  onem: number;
  /** true = logement et transport hors assiette (Code du travail art. 7.8). */
  assietteHorsIndemnites: boolean;
  irppPlafondPct: number;
  irppBaremeAnnuel: RhBaremeIrppTranche[];
  sources: Record<string, string>;
  incertitudes: string[];
};

/** Valeurs de départ : textes officiels lus, sauf INPP (arrêté 2025 non lu en entier). */
export const RH_TAUX_DEFAUT: RhTauxPaie = {
  cnssSalarie: 0.05,
  cnssEmployeur: 0.13,
  inpp: 0.02,
  onem: 0.005,
  assietteHorsIndemnites: true,
  irppPlafondPct: 0.3,
  irppBaremeAnnuel: [
    { plafondAnnuelCdf: 1_944_000, taux: 0.03 },
    { plafondAnnuelCdf: 21_600_000, taux: 0.15 },
    { plafondAnnuelCdf: 43_200_000, taux: 0.3 },
    { plafondAnnuelCdf: null, taux: 0.4 },
  ],
  sources: {
    cnss: "Décret n° 18/041 du 24 novembre 2018, art. 2 à 4 et 8 (JO 4 déc. 2018).",
    onem: "Arrêté ministériel n° 028/CAB/MIN.ET/FMM/RK/09/2025 du 24 septembre 2025, art. 1 (JO 29 oct. 2025) — 0,5 %.",
    irpp: "Loi n° 23/053 du 30 novembre 2023, barème publié par la DGI ; en vigueur salaires depuis le 1er janvier 2026. Plafond 30 %.",
    assiette:
      "Loi n° 16/009 art. 13 et Code du travail art. 7, litera h : logement et transport hors rémunération cotisable.",
    inpp: "Arrêté interministériel du 14 février 2006 lu (3 % / 2 % / 1 % selon l’effectif, 3 % public). Arrêté du 24 septembre 2025 référencé, texte intégral non lu : le taux 2026 reste paramétrable.",
    smig: "Décret n° 25/22 du 30 mai 2025 : 21 500 CDF / jour à partir de la paie de janvier 2026. Le SMIG DINAC reste saisi par l’admin.",
  },
  incertitudes: [
    "INPP : le barème 2006 est lu. Le taux applicable en 2026 dépend de l’effectif et du secteur ; l’arrêté du 24 septembre 2025 n’a pas été lu en entier. Valeur de départ 2 %, à régler par l’admin.",
    "IRPP mensuel : le barème annuel est confirmé. La retenue mensuelle applique ce barème divisé par 12. L’arrêté d’application mensuelle n’a pas été trouvé. Réduction pour personnes à charge non appliquée (nombre absent des fiches).",
    "CNSS risques professionnels : 1,5 % employeur, majoration possible jusqu’au double (décret 18/041 art. 5) — non appliquée tant que l’admin ne change pas le taux.",
  ],
};

export type RhBulletinFige = {
  periode: string;
  devise: string;
  joursPointes: number;
  joursOuvrables: number;
  salaireBaseJour: number;
  salaireBaseMois: number;
  salairePeriode: number;
  indemniteLogement: number;
  indemniteTransport: number;
  primes: number;
  rappels: number;
  brut: number;
  assietteSociale: number;
  cnssSalarie: number;
  cnssEmployeur: number;
  inpp: number;
  onem: number;
  chargesPatronales: number;
  baseImposable: number;
  irpp: number;
  acomptes: number;
  netAPayer: number;
  /** Taxes et brut restent en CDF. Le paiement proposé est en USD. */
  devisePaiement: "USD";
  netPaiementUsd: number | null;
  residuPaiementCdf: number | null;
  tauxVenteUsd: number | null;
  taux: RhTauxPaie;
  lignesGain: RhBulletinLigne[];
  lignesRetenue: RhBulletinLigne[];
  lignesPatronales: RhBulletinLigne[];
  note: string;
};

function n(v: unknown, fallback = 0) {
  const x = Number(v);
  return Number.isFinite(x) ? x : fallback;
}

export function tauxDepuisParams(
  rows: { cle: string; valeur_num: string | number | null }[]
): RhTauxPaie {
  const by = new Map(rows.map((r) => [r.cle, r.valeur_num]));
  const num = (cle: string, fallback: number) => {
    const v = by.get(cle);
    if (v == null || v === "") return fallback;
    const x = Number(v);
    return Number.isFinite(x) ? x : fallback;
  };
  const hors = by.get("assiette_hors_indemnites");
  return {
    ...RH_TAUX_DEFAUT,
    cnssSalarie: num("cnss_salarie", RH_TAUX_DEFAUT.cnssSalarie),
    cnssEmployeur: num("cnss_employeur", RH_TAUX_DEFAUT.cnssEmployeur),
    inpp: num("inpp", RH_TAUX_DEFAUT.inpp),
    onem: num("onem", RH_TAUX_DEFAUT.onem),
    assietteHorsIndemnites:
      hors == null || hors === ""
        ? RH_TAUX_DEFAUT.assietteHorsIndemnites
        : Number(hors) !== 0,
    irppPlafondPct: num("irpp_plafond_pct", RH_TAUX_DEFAUT.irppPlafondPct),
  };
}

/** IRPP annuel DGI, puis plafond 30 % de la base. */
export function calculerIrppAnnuel(
  baseAnnuelleCdf: number,
  bareme: RhBaremeIrppTranche[],
  plafondPct: number
): number {
  const base = Math.max(0, baseAnnuelleCdf);
  let reste = base;
  let prev = 0;
  let impot = 0;
  for (const t of bareme) {
    const plafond = t.plafondAnnuelCdf == null ? Infinity : t.plafondAnnuelCdf;
    const span = Math.min(reste, plafond - prev);
    if (span <= 0) break;
    impot += span * t.taux;
    reste -= span;
    prev = plafond;
    if (reste <= 0) break;
  }
  const plafondImpot = base * Math.max(0, plafondPct);
  return roundMoney(Math.min(impot, plafondImpot));
}

/** Convertit un montant de fiche vers le CDF au taux de vente USD. */
export function montantFicheEnCdf(
  montant: number,
  deviseFiche: string,
  tauxVenteUsd: number | null
): number | null {
  const m = Math.max(0, Number(montant) || 0);
  if (deviseFiche !== "USD") return roundMoney(m);
  if (tauxVenteUsd == null || !(tauxVenteUsd > 0)) return null;
  return roundMoney(m * tauxVenteUsd);
}

/** Équivalent USD d’un montant CDF au taux de vente. Null si le taux manque. */
export function equivalentUsdAuTauxVente(
  montantCdf: number,
  tauxVenteUsd: number | null
): number | null {
  if (tauxVenteUsd == null || !(tauxVenteUsd > 0)) return null;
  return usdPourCouvrirCdf(Math.max(0, montantCdf), tauxVenteUsd).montantUsd;
}

/**
 * Retenue mensuelle : barème annuel appliqué à la base annualisée, puis / 12.
 * La base arrive déjà en CDF. L’IRPP reste en CDF.
 */
export function calculerIrppMensuel(opts: {
  baseMensuelle: number;
  devise: string;
  tauxDirectionFcParUsd: number | null;
  taux: RhTauxPaie;
}): { irpp: number; note?: string } {
  const baseCdf = Math.max(0, opts.baseMensuelle);
  const annuel = calculerIrppAnnuel(
    baseCdf * 12,
    opts.taux.irppBaremeAnnuel,
    opts.taux.irppPlafondPct
  );
  return { irpp: roundMoney(annuel / 12) };
}

/** Bloque si le SMIG n’est pas saisi, ou si le taux manque alors que les devises diffèrent. */
export function refusSmigControle(opts: {
  smigDefini: boolean;
  deviseSmig: string;
  devisePaie: string;
  tauxDirectionFcParUsd: number | null;
}): string | null {
  if (!opts.smigDefini) {
    return "SMIG non saisi. La validation et l’ordre sont bloqués.";
  }
  const ds = opts.deviseSmig === "USD" ? "USD" : "CDF";
  const dp = opts.devisePaie === "USD" ? "USD" : "CDF";
  if (ds !== dp && !(opts.tauxDirectionFcParUsd != null && opts.tauxDirectionFcParUsd > 0)) {
    return "Taux de vente USD manquant : le SMIG en CDF ne peut pas être comparé à une fiche en USD.";
  }
  return null;
}

/** Une base nulle, absente ou inférieure au plancher est sous le SMIG. */
export function ficheSousSmig(base: number, plancher: number): boolean {
  if (!(Number(base) > 0)) return true;
  return Number(base) + 0.001 < plancher;
}

export function smigMensuelPourControle(
  smig: RhSmig,
  devisePaie: string,
  tauxDirectionFcParUsd: number | null
): number | null {
  if (!isSmigDefined(smig) || smig.montantMois == null) {
    if (smig.montantJourEffectif != null) {
      return smigMensuelDepuisMontant(
        smig.montantJourEffectif * 26,
        smig.devise,
        devisePaie,
        tauxDirectionFcParUsd
      );
    }
    return null;
  }
  return smigMensuelDepuisMontant(
    smig.montantMois,
    smig.devise,
    devisePaie,
    tauxDirectionFcParUsd
  );
}

function smigMensuelDepuisMontant(
  montant: number,
  deviseSmig: string,
  devisePaie: string,
  taux: number | null
): number | null {
  const ds = deviseSmig === "USD" ? "USD" : "CDF";
  const dp = devisePaie === "USD" ? "USD" : "CDF";
  if (ds === dp) return roundMoney(montant);
  if (taux == null || !(taux > 0)) return null;
  if (ds === "CDF" && dp === "USD") return roundMoney(montant / taux);
  return roundMoney(montant * taux);
}

export function calculerBulletinRdc(opts: {
  agent: RhAgentFiche & { devise?: string | null };
  periode: string;
  joursPointes: number;
  primes?: number;
  rappels?: number;
  acomptes?: number;
  taux: RhTauxPaie;
  smig?: RhSmig | null;
  tauxDirectionFcParUsd?: number | null;
  tauxVenteUsd?: number | null;
}): RhBulletinFige {
  const deviseFiche = opts.agent.devise === "USD" ? "USD" : "CDF";
  const tauxVente =
    opts.tauxVenteUsd != null && opts.tauxVenteUsd > 0
      ? opts.tauxVenteUsd
      : null;
  const { baseJour, baseMois, joursDef } = resolveSalaireBase(opts.agent);
  const joursPointes = Math.max(0, n(opts.joursPointes, joursDef));
  const salairePeriodeFiche =
    baseJour > 0
      ? roundMoney(baseJour * joursPointes)
      : roundMoney(baseMois * (joursPointes / joursDef));
  const salaireCdf = montantFicheEnCdf(salairePeriodeFiche, deviseFiche, tauxVente);
  const logementCdf = montantFicheEnCdf(
    n(opts.agent.indemnite_logement, 0),
    deviseFiche,
    tauxVente
  );
  const transportCdf = montantFicheEnCdf(
    n(opts.agent.indemnite_transport, 0),
    deviseFiche,
    tauxVente
  );
  const primesCdf = montantFicheEnCdf(Math.max(0, n(opts.primes, 0)), deviseFiche, tauxVente);
  const rappelsCdf = montantFicheEnCdf(Math.max(0, n(opts.rappels, 0)), deviseFiche, tauxVente);
  const acomptesCdf = montantFicheEnCdf(
    Math.max(0, n(opts.acomptes, 0)),
    deviseFiche,
    tauxVente
  );
  const conversionImpossible =
    deviseFiche === "USD" &&
    (salaireCdf == null ||
      logementCdf == null ||
      transportCdf == null ||
      primesCdf == null ||
      rappelsCdf == null ||
      acomptesCdf == null);
  const salairePeriode = salaireCdf ?? 0;
  const indemniteLogement = logementCdf ?? 0;
  const indemniteTransport = transportCdf ?? 0;
  const primes = primesCdf ?? 0;
  const rappels = rappelsCdf ?? 0;
  const acomptes = acomptesCdf ?? 0;
  const devise = "CDF";
  const brut = roundMoney(
    salairePeriode + indemniteLogement + indemniteTransport + primes + rappels
  );

  let assiette = opts.taux.assietteHorsIndemnites
    ? roundMoney(salairePeriode + primes + rappels)
    : brut;

  const plancher = opts.smig
    ? smigMensuelPourControle(
        opts.smig,
        devise,
        tauxVente
      )
    : null;
  if (plancher != null && assiette > 0 && joursPointes > 0) {
    const plancherProrata = roundMoney(plancher * (joursPointes / joursDef));
    if (assiette + 0.001 < plancherProrata) assiette = plancherProrata;
  }

  const cnssSalarie = roundMoney(assiette * opts.taux.cnssSalarie);
  const cnssEmployeur = roundMoney(assiette * opts.taux.cnssEmployeur);
  const inpp = roundMoney(assiette * opts.taux.inpp);
  const onem = roundMoney(assiette * opts.taux.onem);
  const chargesPatronales = roundMoney(cnssEmployeur + inpp + onem);
  const baseImposable = Math.max(0, roundMoney(brut - cnssSalarie));
  const irppCalc = calculerIrppMensuel({
    baseMensuelle: baseImposable,
    devise,
    tauxDirectionFcParUsd: tauxVente,
    taux: opts.taux,
  });
  const irpp = irppCalc.irpp;
  const netAPayer = Math.max(
    0,
    roundMoney(brut - cnssSalarie - irpp - acomptes)
  );
  const couvertureUsd =
    conversionImpossible || tauxVente == null
      ? null
      : usdPourCouvrirCdf(netAPayer, tauxVente);
  const netPaiementUsd = couvertureUsd ? couvertureUsd.montantUsd : null;
  const residuPaiementCdf = couvertureUsd ? couvertureUsd.residuCdf : null;

  const lignesGain: RhBulletinLigne[] = [
    { libelle: "Salaire de période (base × pointage)", montant: salairePeriode },
  ];
  if (indemniteLogement) {
    lignesGain.push({ libelle: "Indemnité logement", montant: indemniteLogement });
  }
  if (indemniteTransport) {
    lignesGain.push({
      libelle: "Indemnité transport",
      montant: indemniteTransport,
    });
  }
  if (primes) lignesGain.push({ libelle: "Primes", montant: primes });
  if (rappels) lignesGain.push({ libelle: "Rappels", montant: rappels });

  const lignesRetenue: RhBulletinLigne[] = [
    { libelle: "CNSS salarié", montant: cnssSalarie },
    { libelle: "IRPP (barème DGI)", montant: irpp },
  ];
  if (acomptes) lignesRetenue.push({ libelle: "Acomptes déjà versés", montant: acomptes });

  return {
    periode: opts.periode,
    devise,
    joursPointes,
    joursOuvrables: joursDef,
    salaireBaseJour: baseJour,
    salaireBaseMois: baseMois,
    salairePeriode,
    indemniteLogement,
    indemniteTransport,
    primes,
    rappels,
    brut,
    assietteSociale: assiette,
    cnssSalarie,
    cnssEmployeur,
    inpp,
    onem,
    chargesPatronales,
    baseImposable,
    irpp,
    acomptes,
    netAPayer,
    devisePaiement: "USD",
    netPaiementUsd,
    residuPaiementCdf,
    tauxVenteUsd: tauxVente,
    taux: opts.taux,
    lignesGain,
    lignesRetenue,
    lignesPatronales: [
      { libelle: "CNSS employeur", montant: cnssEmployeur },
      { libelle: "INPP", montant: inpp },
      { libelle: "ONEM", montant: onem },
    ],
    note: conversionImpossible
      ? "Taxes non calculées : taux de vente USD absent. Le SMIG et les taxes restent en CDF. Saisir le taux de vente avant de valider."
      : irppCalc.note ||
        "Bulletin RDC. SMIG et taxes en CDF. Paiement proposé en USD au taux de vente USD du jour. CNSS sur l’assiette légale. Logement et transport hors assiette si le paramètre est actif. IRPP selon barème DGI. Charges patronales affichées, non retenues sur le net.",
  };
}

export type ControleOrdre = {
  ok: boolean;
  motifs: string[];
};

export function controlerOrdrePaiement(opts: {
  agentsActifs: { id: string; code: string; sousSmig: boolean }[];
  bulletins: {
    agentId: string;
    statut: string;
    netAPayer: number;
    montantPaiement: number;
  }[];
}): ControleOrdre {
  const motifs: string[] = [];
  const byAgent = new Map(opts.bulletins.map((b) => [b.agentId, b]));
  for (const a of opts.agentsActifs) {
    if (a.sousSmig) {
      motifs.push(`Fiche ${a.code} sous le SMIG.`);
    }
    const b = byAgent.get(a.id);
    if (!b || b.statut !== "valide") {
      motifs.push(`Bulletin ${a.code} non validé.`);
      continue;
    }
    if (Math.abs(b.montantPaiement - b.netAPayer) > 0.009) {
      motifs.push(
        `Montant ${a.code} (${b.montantPaiement}) ≠ net du bulletin (${b.netAPayer}).`
      );
    }
  }
  return { ok: motifs.length === 0, motifs };
}

/** L’ordre ne part pas si la trésorerie de la devise ne couvre pas les nets. */
export function motifsFondsOrdre(opts: {
  totalUsd: number;
  totalCdf: number;
  fondsUsd: number;
  fondsCdf: number;
  libelle?: string;
}): string[] {
  const motifs: string[] = [];
  const usd = roundMoney(opts.totalUsd);
  const cdf = roundMoney(opts.totalCdf);
  const ou = opts.libelle ? ` (${opts.libelle})` : "";
  if (usd > roundMoney(opts.fondsUsd) + 0.009) {
    motifs.push(
      `Fonds USD insuffisants pour l’ordre${ou} : disponible ${roundMoney(opts.fondsUsd)}, nets ${usd}.`
    );
  }
  if (cdf > roundMoney(opts.fondsCdf) + 0.009) {
    motifs.push(
      `Fonds CDF insuffisants pour l’ordre${ou} : disponible ${roundMoney(opts.fondsCdf)}, nets ${cdf}.`
    );
  }
  return motifs;
}

/** Chaque projet est contrôlé sur ses fonds. L’organisation, sur sa trésorerie. */
export function motifsFondsPersonnel(opts: {
  organisation: {
    totalUsd: number;
    totalCdf: number;
    fondsUsd: number;
    fondsCdf: number;
  };
  projets: Array<{
    libelle: string;
    totalUsd: number;
    totalCdf: number;
    fondsUsd: number;
    fondsCdf: number;
  }>;
}): string[] {
  return [
    ...motifsFondsOrdre({
      ...opts.organisation,
      libelle: "personnel de l’organisation",
    }),
    ...opts.projets.flatMap((p) =>
      motifsFondsOrdre({
        totalUsd: p.totalUsd,
        totalCdf: p.totalCdf,
        fondsUsd: p.fondsUsd,
        fondsCdf: p.fondsCdf,
        libelle: p.libelle,
      })
    ),
  ];
}

export type LignePieceSalaire = {
  numero: string;
  classe: number;
  devise: string;
  axeProjetId: string | null;
  budgetLigneId: string | null;
};

/** Marquer payé : trésorerie, devise, ligne, et projet de la fiche s’il existe. */
export function refusLiaisonSalaire(opts: {
  devisePaiement: string;
  lignes: LignePieceSalaire[];
  projetFiche?: string | null;
}): string | null {
  const devise = opts.devisePaiement === "USD" ? "USD" : "CDF";
  if (!opts.lignes.length) return "Écriture sans ligne.";
  const tresorerie = pieceATresorerie(opts.lignes);
  if (!tresorerie) {
    return "Marquer payé exige une écriture de trésorerie. Une constatation sans caisse ne solde pas le salaire.";
  }
  const devises = new Set(
    opts.lignes.map((l) => (String(l.devise || "CDF").toUpperCase() === "USD" ? "USD" : "CDF"))
  );
  const mixte = devises.has("USD") && devises.has("CDF");
  if (!devises.has(devise) && !mixte) {
    return `La devise de l’écriture ne correspond pas à la devise du salaire (${devise}).`;
  }
  const refusProjet = refusPaiementPersonnel({
    projetFiche: opts.projetFiche,
    lignes: opts.lignes,
  });
  if (refusProjet) return refusProjet;
  if (!opts.lignes.every((l) => String(l.budgetLigneId || "").trim())) {
    return "L’écriture de salaire doit porter une ligne budgétaire.";
  }
  return null;
}

/** Le lien accepte un salaire payé en USD plus le résidu CDF du bulletin. */
export function refusPieceSalaireUsd(opts: {
  netCdf: number;
  montantUsd: number;
  residuCdf: number;
  debit421Cdf: number;
  sortieTresoUsd: number;
  sortieTresoCdf: number;
}): string | null {
  if (Math.abs(opts.debit421Cdf - opts.netCdf) > 0.009) {
    return `Le débit 421 (${opts.debit421Cdf}) ne correspond pas au net CDF (${opts.netCdf}).`;
  }
  if (Math.abs(opts.sortieTresoUsd - opts.montantUsd) > 0.009) {
    return `La sortie USD (${opts.sortieTresoUsd}) ne correspond pas au paiement USD (${opts.montantUsd}).`;
  }
  if (Math.abs(opts.sortieTresoCdf - opts.residuCdf) > 0.009) {
    return `Le résidu CDF sorti (${opts.sortieTresoCdf}) ne correspond pas au résidu (${opts.residuCdf}).`;
  }
  return null;
}

export function pieceATresorerie(lignes: Array<{ classe?: number | null; numero?: string | null }>) {
  return lignes.some(
    (l) => Number(l.classe) === 5 || String(l.numero || "").trim().startsWith("5")
  );
}

export type LigneModelePaie = {
  compte: string;
  libelle: string;
  debit: number;
  credit: number;
  devise: string;
};

/** Modèle SYCEBNL préparé pour la saisie journal. La RH ne poste pas. */
export function modeleEcriturePaie(opts: {
  brut: number;
  cnssSalarie: number;
  irpp: number;
  net: number;
  cnssEmployeur: number;
  inpp: number;
  onem: number;
  devise: string;
  acomptes?: number;
}): LigneModelePaie[] {
  const d = opts.devise === "USD" ? "USD" : "CDF";
  const acomptes = Math.max(0, opts.acomptes || 0);
  const lignes: LigneModelePaie[] = [
    {
      compte: "661000",
      libelle: "Rémunérations du personnel (brut)",
      debit: roundMoney(opts.brut),
      credit: 0,
      devise: d,
    },
    {
      compte: "661000",
      libelle: "Charges patronales CNSS, INPP, ONEM",
      debit: roundMoney(opts.cnssEmployeur + opts.inpp + opts.onem),
      credit: 0,
      devise: d,
    },
    {
      compte: "431000",
      libelle: "CNSS à payer (salarié + employeur)",
      debit: 0,
      credit: roundMoney(opts.cnssSalarie + opts.cnssEmployeur),
      devise: d,
    },
    {
      compte: "431100",
      libelle: "INPP à payer",
      debit: 0,
      credit: roundMoney(opts.inpp),
      devise: d,
    },
    {
      compte: "431200",
      libelle: "ONEM à payer",
      debit: 0,
      credit: roundMoney(opts.onem),
      devise: d,
    },
    {
      compte: "447000",
      libelle: "IRPP à reverser",
      debit: 0,
      credit: roundMoney(opts.irpp),
      devise: d,
    },
    {
      compte: "422000",
      libelle: "Personnel — rémunérations dues (net)",
      debit: 0,
      credit: roundMoney(opts.net),
      devise: d,
    },
  ];
  if (acomptes > 0.009) {
    lignes.push({
      compte: "422000",
      libelle: "Acomptes déjà versés",
      debit: 0,
      credit: roundMoney(acomptes),
      devise: d,
    });
  }
  return lignes.filter((l) => l.debit > 0.009 || l.credit > 0.009);
}
