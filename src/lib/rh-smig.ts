/** SMIG RH — base de calcul du barème (coefficients) et contrôle salaires. */

export type RhSmig = {
  montantMois: number | null;
  montantJour: number | null;
  devise: string;
  notes: string | null;
  modifieLe: string | null;
  /** Jour dérivé = mois / joursOuvrables si smig_jour non saisi. */
  montantJourEffectif: number | null;
};

export const RH_JOURS_OUVRABLES_SMIG = 26;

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

export function isSmigDefined(smig: RhSmig | null | undefined): boolean {
  if (!smig) return false;
  return (
    (smig.montantMois != null && smig.montantMois > 0) ||
    (smig.montantJourEffectif != null && smig.montantJourEffectif > 0)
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
  const montantMois =
    moisRow?.valeur_num != null && Number(moisRow.valeur_num) > 0
      ? Number(moisRow.valeur_num)
      : null;
  const montantJour =
    jourRow?.valeur_num != null && Number(jourRow.valeur_num) > 0
      ? Number(jourRow.valeur_num)
      : null;
  return {
    montantMois,
    montantJour,
    devise: moisRow?.devise || jourRow?.devise || "USD",
    notes: moisRow?.notes || jourRow?.notes || null,
    modifieLe: moisRow?.modifie_le || jourRow?.modifie_le || null,
    montantJourEffectif: deriveSmigJour(montantMois, montantJour),
  };
}

export function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

export function roundCoeff(n: number) {
  return Math.round(Number(n || 0) * 10000) / 10000;
}

/** Salaire de base = coefficient × SMIG (jour / mois). */
export function salairesDepuisCoeff(
  coeff: number,
  smig: RhSmig
): { baseJour: number | null; baseMois: number | null } {
  if (!(coeff > 0) || !isSmigDefined(smig)) {
    return { baseJour: null, baseMois: null };
  }
  const baseJour =
    smig.montantJourEffectif != null && smig.montantJourEffectif > 0
      ? roundMoney(coeff * smig.montantJourEffectif)
      : null;
  let baseMois =
    smig.montantMois != null && smig.montantMois > 0
      ? roundMoney(coeff * smig.montantMois)
      : null;
  if (baseMois == null && baseJour != null) {
    baseMois = roundMoney(baseJour * RH_JOURS_OUVRABLES_SMIG);
  }
  if (baseJour == null && baseMois != null) {
    return {
      baseJour: roundMoney(baseMois / RH_JOURS_OUVRABLES_SMIG),
      baseMois,
    };
  }
  return { baseJour, baseMois };
}

/**
 * Convertit un montant absolu historique en coefficient SMIG.
 * Préférence : base mensuelle / SMIG mensuel, sinon journalier.
 */
export function coeffDepuisMontantsAbsolus(opts: {
  baseJour?: number | null;
  baseMois?: number | null;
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
  return null;
}

/** Alerte si taux / coefficient sous le SMIG (coeff < 1). */
export function alerteSousSmig(opts: {
  baseJour?: number | null;
  baseMois?: number | null;
  coeffSmig?: number | null;
  smig: RhSmig;
}): string | null {
  const { smig } = opts;
  if (!isSmigDefined(smig)) return null;
  const msgs: string[] = [];
  if (opts.coeffSmig != null && opts.coeffSmig > 0 && opts.coeffSmig + 0.0001 < 1) {
    msgs.push(
      `Coefficient ${opts.coeffSmig} < 1× SMIG (sous le minimum légal de référence)`
    );
  }
  if (
    opts.baseMois != null &&
    opts.baseMois > 0 &&
    smig.montantMois != null &&
    opts.baseMois + 0.001 < smig.montantMois
  ) {
    msgs.push(
      `Base mensuelle (${opts.baseMois}) < SMIG mensuel (${smig.montantMois} ${smig.devise})`
    );
  }
  if (
    opts.baseJour != null &&
    opts.baseJour > 0 &&
    smig.montantJourEffectif != null &&
    opts.baseJour + 0.001 < smig.montantJourEffectif
  ) {
    msgs.push(
      `Base journalière (${opts.baseJour}) < SMIG jour (${smig.montantJourEffectif} ${smig.devise})`
    );
  }
  return msgs.length ? msgs.join(" · ") : null;
}

/** Blocage API : true si clairement sous SMIG. */
export function estSousSmig(opts: {
  baseJour?: number | null;
  baseMois?: number | null;
  coeffSmig?: number | null;
  smig: RhSmig;
}): boolean {
  return alerteSousSmig(opts) != null;
}
