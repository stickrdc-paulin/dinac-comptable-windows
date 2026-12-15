/** SMIG RH — paramètre éditable pour barème / contrôle salaires. */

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
    devise: moisRow?.devise || jourRow?.devise || "CDF",
    notes: moisRow?.notes || jourRow?.notes || null,
    modifieLe: moisRow?.modifie_le || jourRow?.modifie_le || null,
    montantJourEffectif: deriveSmigJour(montantMois, montantJour),
  };
}

/** Alerte douce si un taux est sous le SMIG (ne bloque pas la saisie). */
export function alerteSousSmig(opts: {
  baseJour?: number | null;
  baseMois?: number | null;
  smig: RhSmig;
}): string | null {
  const { smig } = opts;
  if (!smig.montantMois && !smig.montantJourEffectif) return null;
  const msgs: string[] = [];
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
