/**
 * Facture constatée avant les fonds : elle reste impayée
 * tant qu’un paiement n’est pas dans les livres.
 */

export function factureResteImpayee(opts: {
  constatationDansLesLivres: boolean;
  paiementDansLesLivres: boolean;
}): boolean {
  return Boolean(opts.constatationDansLesLivres) && !opts.paiementDansLesLivres;
}

export function paiementSoldeLaFacture(paiementDansLesLivres: boolean): boolean {
  return Boolean(paiementDansLesLivres);
}
