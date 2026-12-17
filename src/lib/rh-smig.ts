/** SMIG RH — base de calcul du barème (coefficients) et plancher salaires. */

export type RhSmig = {
  montantMois: number | null;
  montantJour: number | null;
  montantHeure: number | null;
  devise: string;
  notes: string | null;
  modifieLe: string | null;
  /** Jour dérivé = mois / joursOuvrables si smig_jour non saisi. */
  montantJourEffectif: number | null;
  /** Heure dérivée = jour / heuresParJour si smig_heure non saisi. */
  montantHeureEffectif: number | null;
};

export const RH_JOURS_OUVRABLES_SMIG = 26;
/** Heures ouvrables par jour pour dériver le SMIG horaire. */
export const RH_HEURES_PAR_JOUR_SMIG = 8;

export function deriveSmigJour(
  montantMois: number | null,
  montantJour: number | null,
  joursOuvrables = RH_JOURS_OUVRABLES_SMIG
): number | null {
  if (montantJour != null && montantJour > 0) {
    return Math.round(montantJour * 100) / 100;
  }
  if (montantMois != null && montantMois > 0 && joursOuvrables > 0) {
    return Math.round((montantMois / joursOuvrables) * 100) / 100;
  }
  return null;
}

export function deriveSmigHeure(
  montantJourEffectif: number | null,
  montantHeure: number | null,
  heuresParJour = RH_HEURES_PAR_JOUR_SMIG
): number | null {
  if (montantHeure != null && montantHeure > 0) {
    return Math.round(montantHeure * 100) / 100;
  }
  if (
    montantJourEffectif != null &&
    montantJourEffectif > 0 &&
    heuresParJour > 0
  ) {
    return Math.round((montantJourEffectif / heuresParJour) * 100) / 100;
  }
  return null;
}

export function isSmigDefined(smig: RhSmig | null | undefined): boolean {
  if (!smig) return false;
  return (
    (smig.montantMois != null && smig.montantMois > 0) ||
    (smig.montantJourEffectif != null && smig.montantJourEffectif > 0) ||
    (smig.montantHeureEffectif != null && smig.montantHeureEffectif > 0)
  );
}

export function buildSmigFromParams(
  rows: {
    cle: string;
    valeur_num: string | number | null;
    devise?: string | null;
    notes?: string | null;
    modifie_le?: string | null;
  }[]
): RhSmig {
  const byCle = new Map(rows.map((r) => [r.cle, r]));
  const moisRow = byCle.get("smig_mois");
  const jourRow = byCle.get("smig_jour");
  const heureRow = byCle.get("smig_heure");
  const montantMois =
    moisRow?.valeur_num != null && Number(moisRow.valeur_num) > 0
      ? Number(moisRow.valeur_num)
      : null;
  const montantJour =
    jourRow?.valeur_num != null && Number(jourRow.valeur_num) > 0
      ? Number(jourRow.valeur_num)
      : null;
  const montantHeure =
    heureRow?.valeur_num != null && Number(heureRow.valeur_num) > 0
      ? Number(heureRow.valeur_num)
      : null;
  const montantJourEffectif = deriveSmigJour(montantMois, montantJour);
  return {
    montantMois,
    montantJour,
    montantHeure,
    devise:
      moisRow?.devise || jourRow?.devise || heureRow?.devise || "CDF",
    notes: moisRow?.notes || jourRow?.notes || heureRow?.notes || null,
    modifieLe:
      moisRow?.modifie_le ||
      jourRow?.modifie_le ||
      heureRow?.modifie_le ||
      null,
    montantJourEffectif,
    montantHeureEffectif: deriveSmigHeure(montantJourEffectif, montantHeure),
  };
}

export function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

export function roundCoeff(n: number) {
  return Math.round(Number(n || 0) * 10000) / 10000;
}

/** Plancher légal = 1× SMIG (mois / jour / heure effectifs). */
export function plancherSmig(smig: RhSmig): {
  baseMois: number | null;
  baseJour: number | null;
  baseHeure: number | null;
} {
  if (!isSmigDefined(smig)) {
    return { baseMois: null, baseJour: null, baseHeure: null };
  }
  let baseMois =
    smig.montantMois != null && smig.montantMois > 0
      ? roundMoney(smig.montantMois)
      : null;
  let baseJour =
    smig.montantJourEffectif != null && smig.montantJourEffectif > 0
      ? roundMoney(smig.montantJourEffectif)
      : null;
  const baseHeure =
    smig.montantHeureEffectif != null && smig.montantHeureEffectif > 0
      ? roundMoney(smig.montantHeureEffectif)
      : null;
  if (baseMois == null && baseJour != null) {
    baseMois = roundMoney(baseJour * RH_JOURS_OUVRABLES_SMIG);
  }
  if (baseJour == null && baseMois != null) {
    baseJour = roundMoney(baseMois / RH_JOURS_OUVRABLES_SMIG);
  }
  return { baseMois, baseJour, baseHeure };
}

/**
 * Remonte une base sous le SMIG au plancher 1× (sans baisser une base déjà ≥).
 * Si aucune base n’est saisie, impose le plancher (création agent).
 */
export function appliquerPlancherSmig(opts: {
  baseJour?: number | null;
  baseMois?: number | null;
  baseHeure?: number | null;
  smig: RhSmig;
}): {
  baseJour: number | null;
  baseMois: number | null;
  baseHeure: number | null;
  ajuste: boolean;
} {
  const floor = plancherSmig(opts.smig);
  if (!isSmigDefined(opts.smig)) {
    return {
      baseJour: opts.baseJour ?? null,
      baseMois: opts.baseMois ?? null,
      baseHeure: opts.baseHeure ?? null,
      ajuste: false,
    };
  }

  let baseMois =
    opts.baseMois != null && opts.baseMois > 0 ? roundMoney(opts.baseMois) : null;
  let baseJour =
    opts.baseJour != null && opts.baseJour > 0 ? roundMoney(opts.baseJour) : null;
  let baseHeure =
    opts.baseHeure != null && opts.baseHeure > 0
      ? roundMoney(opts.baseHeure)
      : null;
  let ajuste = false;

  const empty = baseMois == null && baseJour == null && baseHeure == null;
  if (empty) {
    return {
      baseMois: floor.baseMois,
      baseJour: floor.baseJour,
      baseHeure: floor.baseHeure,
      ajuste: true,
    };
  }

  if (
    floor.baseMois != null &&
    (baseMois == null || baseMois + 0.001 < floor.baseMois)
  ) {
    baseMois = floor.baseMois;
    ajuste = true;
  }
  if (
    floor.baseJour != null &&
    (baseJour == null || baseJour + 0.001 < floor.baseJour)
  ) {
    baseJour = floor.baseJour;
    ajuste = true;
  }
  if (
    floor.baseHeure != null &&
    baseHeure != null &&
    baseHeure + 0.001 < floor.baseHeure
  ) {
    baseHeure = floor.baseHeure;
    ajuste = true;
  }

  // Cohérence : si une seule base était fournie, compléter l’autre au plancher dérivé.
  if (baseMois == null && floor.baseMois != null) {
    baseMois = floor.baseMois;
    ajuste = true;
  }
  if (baseJour == null && floor.baseJour != null) {
    baseJour = floor.baseJour;
    ajuste = true;
  }

  return { baseJour, baseMois, baseHeure, ajuste };
}

/** Salaire de base = coefficient × SMIG (jour / mois / heure). */
export function salairesDepuisCoeff(
  coeff: number,
  smig: RhSmig
): {
  baseJour: number | null;
  baseMois: number | null;
  baseHeure: number | null;
} {
  if (!(coeff > 0) || !isSmigDefined(smig)) {
    return { baseJour: null, baseMois: null, baseHeure: null };
  }
  const baseJour =
    smig.montantJourEffectif != null && smig.montantJourEffectif > 0
      ? roundMoney(coeff * smig.montantJourEffectif)
      : null;
  let baseMois =
    smig.montantMois != null && smig.montantMois > 0
      ? roundMoney(coeff * smig.montantMois)
      : null;
  const baseHeure =
    smig.montantHeureEffectif != null && smig.montantHeureEffectif > 0
      ? roundMoney(coeff * smig.montantHeureEffectif)
      : null;
  if (baseMois == null && baseJour != null) {
    baseMois = roundMoney(baseJour * RH_JOURS_OUVRABLES_SMIG);
  }
  if (baseJour == null && baseMois != null) {
    return {
      baseJour: roundMoney(baseMois / RH_JOURS_OUVRABLES_SMIG),
      baseMois,
      baseHeure:
        baseHeure ??
        (smig.montantHeureEffectif != null
          ? roundMoney(coeff * smig.montantHeureEffectif)
          : roundMoney(
              (baseMois / RH_JOURS_OUVRABLES_SMIG) / RH_HEURES_PAR_JOUR_SMIG
            )),
    };
  }
  return { baseJour, baseMois, baseHeure };
}

/**
 * Convertit un montant absolu historique en coefficient SMIG.
 * Préférence : base mensuelle / SMIG mensuel, sinon journalier, sinon horaire.
 */
export function coeffDepuisMontantsAbsolus(opts: {
  baseJour?: number | null;
  baseMois?: number | null;
  baseHeure?: number | null;
  smig: RhSmig;
}): number | null {
  const { smig } = opts;
  if (!isSmigDefined(smig)) return null;
  if (
    opts.baseMois != null &&
    opts.baseMois > 0 &&
    smig.montantMois != null &&
    smig.montantMois > 0
  ) {
    return roundCoeff(opts.baseMois / smig.montantMois);
  }
  if (
    opts.baseJour != null &&
    opts.baseJour > 0 &&
    smig.montantJourEffectif != null &&
    smig.montantJourEffectif > 0
  ) {
    return roundCoeff(opts.baseJour / smig.montantJourEffectif);
  }
  if (
    opts.baseHeure != null &&
    opts.baseHeure > 0 &&
    smig.montantHeureEffectif != null &&
    smig.montantHeureEffectif > 0
  ) {
    return roundCoeff(opts.baseHeure / smig.montantHeureEffectif);
  }
  return null;
}

function fmtMoney(n: number) {
  return n.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Message FR clair si taux / coefficient sous le SMIG (coeff < 1). */
export function alerteSousSmig(opts: {
  baseJour?: number | null;
  baseMois?: number | null;
  baseHeure?: number | null;
  coeffSmig?: number | null;
  smig: RhSmig;
  /** Si true, une base absente compte aussi comme sous SMIG (création / paie). */
  exigerBase?: boolean;
}): string | null {
  const { smig } = opts;
  if (!isSmigDefined(smig)) return null;
  const msgs: string[] = [];
  const floor = plancherSmig(smig);

  if (opts.coeffSmig != null && opts.coeffSmig > 0 && opts.coeffSmig + 0.0001 < 1) {
    msgs.push(
      `Coefficient ${opts.coeffSmig} < 1× SMIG (plancher légal = SMIG × 1)`
    );
  }

  const hasAnyBase =
    (opts.baseMois != null && opts.baseMois > 0) ||
    (opts.baseJour != null && opts.baseJour > 0) ||
    (opts.baseHeure != null && opts.baseHeure > 0);

  if (opts.exigerBase && !hasAnyBase) {
    msgs.push(
      `Salaire de base obligatoire : au minimum le SMIG (${
        floor.baseMois != null
          ? `${fmtMoney(floor.baseMois)} ${smig.devise}/mois`
          : floor.baseJour != null
            ? `${fmtMoney(floor.baseJour)} ${smig.devise}/jour`
            : `${fmtMoney(floor.baseHeure || 0)} ${smig.devise}/h`
      })`
    );
  }

  if (
    opts.baseMois != null &&
    opts.baseMois > 0 &&
    floor.baseMois != null &&
    opts.baseMois + 0.001 < floor.baseMois
  ) {
    msgs.push(
      `Base mensuelle (${fmtMoney(opts.baseMois)} ${smig.devise}) inférieure au SMIG mensuel (${fmtMoney(floor.baseMois)} ${smig.devise}) — plancher = SMIG × 1`
    );
  }
  if (
    opts.baseJour != null &&
    opts.baseJour > 0 &&
    floor.baseJour != null &&
    opts.baseJour + 0.001 < floor.baseJour
  ) {
    msgs.push(
      `Base journalière (${fmtMoney(opts.baseJour)} ${smig.devise}) inférieure au SMIG jour (${fmtMoney(floor.baseJour)} ${smig.devise}) — plancher = SMIG × 1`
    );
  }
  if (
    opts.baseHeure != null &&
    opts.baseHeure > 0 &&
    floor.baseHeure != null &&
    opts.baseHeure + 0.001 < floor.baseHeure
  ) {
    msgs.push(
      `Base horaire (${fmtMoney(opts.baseHeure)} ${smig.devise}) inférieure au SMIG horaire (${fmtMoney(floor.baseHeure)} ${smig.devise}) — plancher = SMIG × 1`
    );
  }

  // Si seule la base mensuelle est fournie et sous SMIG déjà couvert ;
  // si seule jour fournie sous SMIG déjà couvert.
  // Cohérence dérivée : base jour déduite du mois vs SMIG jour.
  if (
    opts.baseMois != null &&
    opts.baseMois > 0 &&
    (opts.baseJour == null || !(opts.baseJour > 0)) &&
    floor.baseJour != null
  ) {
    const jourDerive = roundMoney(opts.baseMois / RH_JOURS_OUVRABLES_SMIG);
    if (jourDerive + 0.001 < floor.baseJour) {
      msgs.push(
        `Base mensuelle équivaut à ${fmtMoney(jourDerive)} ${smig.devise}/jour < SMIG jour (${fmtMoney(floor.baseJour)} ${smig.devise})`
      );
    }
  }

  return msgs.length ? msgs.join(" · ") : null;
}

/** Blocage API : true si clairement sous SMIG. */
export function estSousSmig(opts: {
  baseJour?: number | null;
  baseMois?: number | null;
  baseHeure?: number | null;
  coeffSmig?: number | null;
  smig: RhSmig;
  exigerBase?: boolean;
}): boolean {
  return alerteSousSmig(opts) != null;
}

/** Message court pour refus API fiche / ordre masse. */
export function messageBlocageSousSmig(opts: {
  baseJour?: number | null;
  baseMois?: number | null;
  baseHeure?: number | null;
  coeffSmig?: number | null;
  smig: RhSmig;
  contexte?: "fiche" | "creation" | "paiement" | "bareme";
}): string {
  const detail = alerteSousSmig({ ...opts, exigerBase: opts.contexte === "creation" });
  const floor = plancherSmig(opts.smig);
  const plancherTxt =
    floor.baseMois != null
      ? `${fmtMoney(floor.baseMois)} ${opts.smig.devise}/mois`
      : floor.baseJour != null
        ? `${fmtMoney(floor.baseJour)} ${opts.smig.devise}/jour`
        : floor.baseHeure != null
          ? `${fmtMoney(floor.baseHeure)} ${opts.smig.devise}/h`
          : "SMIG";

  const prefix =
    opts.contexte === "paiement"
      ? "Ordre de paiement bloqué : un ou plusieurs agents sont sous le SMIG."
      : opts.contexte === "creation"
        ? "Création d’agent refusée : le salaire de base ne peut pas être inférieur au SMIG."
        : opts.contexte === "bareme"
          ? "Échelon refusé : coefficient minimum = 1× SMIG."
          : "Fiche refusée : le salaire de base ne peut pas être inférieur au SMIG.";

  return detail
    ? `${prefix} ${detail} Plancher applicable : ${plancherTxt} (SMIG × 1).`
    : `${prefix} Plancher applicable : ${plancherTxt} (SMIG × 1).`;
}

/** Clés paramètres SMIG à charger. */
export const RH_SMIG_PARAM_CLES = ["smig_mois", "smig_jour", "smig_heure"] as const;
