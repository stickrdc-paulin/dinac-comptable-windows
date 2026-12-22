/** Avenant de ligne de dépense. L’ancienne ligne reste en vigueur tant que l’avenant n’est pas validé. */

export const REFUS_AVENANT_DEPENSE =
  "Une ligne de dépense déjà enregistrée ne change pas de montant, de phase, de projet ou de préfixe sans un avenant validé.";

export const REFUS_VALIDATION_AVENANT =
  "L’avenant est validé par le bailleur ou par le décideur. Le préparateur ne valide pas.";

export type EtatLigneBudget = {
  typeLigne?: string | null;
  comptePrefixe?: string | null;
  montantPrevisionnel?: number | null;
  montantPrevisionnelUsd?: number | null;
  phaseProjet?: string | null;
  axeProjetId?: string | null;
  axeFondsId?: string | null;
  axeBailleurId?: string | null;
};

function texte(value: string | null | undefined) {
  return String(value || "").trim();
}

function montant(value: number | null | undefined) {
  return Number(value || 0);
}

export function ligneEstDepense(ligne: EtatLigneBudget) {
  return texte(ligne.typeLigne) === "depense";
}

/** Vrai si la modification touche une dépense : montant, phase, projet, préfixe, ou passage vers / hors dépense. */
export function modificationExigeAvenant(
  avant: EtatLigneBudget,
  apres: EtatLigneBudget
) {
  const depenseAvant = ligneEstDepense(avant);
  const depenseApres = ligneEstDepense(apres);
  if (!depenseAvant && !depenseApres) return false;
  if (depenseAvant !== depenseApres) return true;
  if (montant(avant.montantPrevisionnel) !== montant(apres.montantPrevisionnel)) {
    return true;
  }
  if (
    montant(avant.montantPrevisionnelUsd) !==
    montant(apres.montantPrevisionnelUsd)
  ) {
    return true;
  }
  if (texte(avant.phaseProjet) !== texte(apres.phaseProjet)) return true;
  if (texte(avant.comptePrefixe) !== texte(apres.comptePrefixe)) return true;
  if (texte(avant.axeProjetId) !== texte(apres.axeProjetId)) return true;
  if (texte(avant.axeFondsId) !== texte(apres.axeFondsId)) return true;
  if (texte(avant.axeBailleurId) !== texte(apres.axeBailleurId)) return true;
  return false;
}

export function valideParAvenant(value: string | null | undefined) {
  const texteValide = texte(value);
  if (texteValide === "bailleur" || texteValide === "ordonnateur") {
    return texteValide;
  }
  return null;
}
