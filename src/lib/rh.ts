export const RH_AGENT_TYPES = ["agent", "fonctionnaire"] as const;
export type RhAgentType = (typeof RH_AGENT_TYPES)[number];

export const RH_AGENT_TYPE_LABELS: Record<RhAgentType, string> = {
  agent: "Agent",
  fonctionnaire: "Fonctionnaire",
};

export const RH_ELEMENT_TYPES = ["salaire", "prime", "autre"] as const;
export type RhElementType = (typeof RH_ELEMENT_TYPES)[number];

export const RH_ELEMENT_TYPE_LABELS: Record<RhElementType, string> = {
  salaire: "Salaire",
  prime: "Prime",
  autre: "Autre",
};

export const RH_STATUTS = ["prepare", "valide", "paye", "annule"] as const;
export type RhStatut = (typeof RH_STATUTS)[number];

export const RH_STATUT_LABELS: Record<RhStatut, string> = {
  prepare: "Préparé",
  valide: "Validé",
  paye: "Payé",
  annule: "Annulé",
};

/** Taux RDC de référence (bulletin type BP) — cotisations sur base pointée. */
export const RH_TAUX = {
  cnssSalarie: 0.035,
  cnssEmployeur: 0.09,
  inpp: 0.02,
  onem: 0.005,
} as const;

export type RhAgentFiche = {
  salaire_base_jour?: number | null;
  salaire_base_mois?: number | null;
  indemnite_logement?: number | null;
  indemnite_transport?: number | null;
  jours_ouvrables_defaut?: number | null;
};

export type RhBulletinLigne = {
  libelle: string;
  montant: number;
};

export type RhBulletin = {
  periode: string;
  joursPointes: number;
  joursOuvrables: number;
  salaireBaseJour: number;
  salaireBaseMois: number;
  salairePeriode: number;
  indemniteLogement: number;
  indemniteTransport: number;
  brut: number;
  cnssSalarie: number;
  baseImposable: number;
  ipr: number;
  netAPayer: number;
  lignesGain: RhBulletinLigne[];
  lignesRetenue: RhBulletinLigne[];
  note: string;
};

export function isRhAgentType(v: string): v is RhAgentType {
  return (RH_AGENT_TYPES as readonly string[]).includes(v);
}

export function isRhElementType(v: string): v is RhElementType {
  return (RH_ELEMENT_TYPES as readonly string[]).includes(v);
}

export function isRhStatut(v: string): v is RhStatut {
  return (RH_STATUTS as readonly string[]).includes(v);
}

/** Période attendue : YYYY-MM */
export function isPeriodeRh(v: string) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
}

function n(v: unknown, fallback = 0) {
  const x = Number(v);
  return Number.isFinite(x) ? x : fallback;
}

/**
 * Salaire de base = saisie manuelle fiche agent (peut évoluer).
 * Pointage module le salaire de période = base_jour × jours pointés
 * (ou prorata du mensuel si pas de taux jour).
 */
export function resolveSalaireBase(agent: RhAgentFiche) {
  const joursDef = Math.max(1, n(agent.jours_ouvrables_defaut, 26));
  let baseJour = n(agent.salaire_base_jour, 0);
  let baseMois = n(agent.salaire_base_mois, 0);
  if (baseJour <= 0 && baseMois > 0) baseJour = baseMois / joursDef;
  if (baseMois <= 0 && baseJour > 0) baseMois = baseJour * joursDef;
  return { baseJour, baseMois, joursDef };
}

/** IPR simplifié progressif RDC (barème indicative bulletin). */
export function estimerIpr(baseImposableMensuelle: number) {
  const b = Math.max(0, baseImposableMensuelle);
  const tranches = [
    { lim: 162000, taux: 0 },
    { lim: 1800000, taux: 0.15 },
    { lim: 3600000, taux: 0.3 },
    { lim: Infinity, taux: 0.4 },
  ];
  let reste = b;
  let prev = 0;
  let ipr = 0;
  for (const t of tranches) {
    const span = Math.min(reste, t.lim - prev);
    if (span <= 0) break;
    ipr += span * t.taux;
    reste -= span;
    prev = t.lim;
  }
  return Math.round(ipr * 100) / 100;
}

export function calculerBulletin(opts: {
  agent: RhAgentFiche;
  periode: string;
  joursPointes: number;
  primes?: number;
}): RhBulletin {
  const { baseJour, baseMois, joursDef } = resolveSalaireBase(opts.agent);
  const joursPointes = Math.max(0, n(opts.joursPointes, joursDef));
  const salairePeriode =
    baseJour > 0
      ? Math.round(baseJour * joursPointes * 100) / 100
      : Math.round(baseMois * (joursPointes / joursDef) * 100) / 100;
  const indemniteLogement = n(opts.agent.indemnite_logement, 0);
  const indemniteTransport = n(opts.agent.indemnite_transport, 0);
  const primes = Math.max(0, n(opts.primes, 0));
  const brut =
    Math.round(
      (salairePeriode + indemniteLogement + indemniteTransport + primes) * 100
    ) / 100;
  const cnssSalarie = Math.round(brut * RH_TAUX.cnssSalarie * 100) / 100;
  const baseImposable = Math.max(0, Math.round((brut - cnssSalarie) * 100) / 100);
  const ipr = estimerIpr(baseImposable);
  const netAPayer =
    Math.round((brut - cnssSalarie - ipr) * 100) / 100;

  return {
    periode: opts.periode,
    joursPointes,
    joursOuvrables: joursDef,
    salaireBaseJour: baseJour,
    salaireBaseMois: baseMois,
    salairePeriode,
    indemniteLogement,
    indemniteTransport,
    brut,
    cnssSalarie,
    baseImposable,
    ipr,
    netAPayer,
    lignesGain: [
      { libelle: "Salaire de période (base × pointage)", montant: salairePeriode },
      ...(indemniteLogement
        ? [{ libelle: "Indemnité logement", montant: indemniteLogement }]
        : []),
      ...(indemniteTransport
        ? [{ libelle: "Indemnité transport", montant: indemniteTransport }]
        : []),
      ...(primes ? [{ libelle: "Primes", montant: primes }] : []),
    ],
    lignesRetenue: [
      { libelle: "CNSS salarié (QP ouvr.)", montant: cnssSalarie },
      { libelle: "IPR (barème)", montant: ipr },
    ],
    note:
      "Salaire de base saisi manuellement sur la fiche agent (évolutif). Le pointage s’applique sur ce taux — pas de recalcul automatique du taux de base.",
  };
}
