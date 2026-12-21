/**
 * Échéance d’un achat à crédit : obligatoire à la saisie,
 * envoyée au suivi des paiements. Aucune date n’est inventée
 * pour les pièces déjà présentes.
 */

import {
  compteChargeOuImmoAchat,
  compteFournisseurAchat,
} from "./saisie-journal";

export const MSG_ECHEANCE_ACHAT =
  "La date d’échéance est obligatoire pour un achat à crédit.";

export const LIBELLE_ECHEANCE_A_PRECISER = "Échéance à préciser";

export type LigneAchatCredit = {
  compteId?: string | null;
  debit?: number | null;
  credit?: number | null;
  devise?: string | null;
  tiersId?: string | null;
  libelle?: string | null;
};

export type CompteAchatCredit = {
  id: string;
  numero?: string | null;
  classe?: number | null;
};

export function dateIsoEcheance(value: unknown): string {
  return String(value || "").trim();
}

export function dateEcheanceAchatValide(value: unknown): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateIsoEcheance(value));
}

export function refusDateEcheanceAchat(value: unknown): string | null {
  return dateEcheanceAchatValide(value) ? null : MSG_ECHEANCE_ACHAT;
}

function montantLigne(ligne: LigneAchatCredit): number {
  return Math.abs(Number(ligne.debit || 0)) + Math.abs(Number(ligne.credit || 0));
}

/** Pièce déjà saisie : charge ou immobilisation contre fournisseur, sans trésorerie. */
export function pieceEstAchatCredit(
  lignes: LigneAchatCredit[],
  comptes: CompteAchatCredit[]
): boolean {
  const utiles = (lignes || []).filter((l) => montantLigne(l) > 0.009);
  if (utiles.length !== 2) return false;
  const debit = utiles.find((l) => Number(l.debit || 0) > 0.009);
  const credit = utiles.find((l) => Number(l.credit || 0) > 0.009);
  if (!debit || !credit) return false;
  const compteDebit = comptes.find((c) => c.id === String(debit.compteId || ""));
  const compteCredit = comptes.find((c) => c.id === String(credit.compteId || ""));
  if (!compteDebit || !compteChargeOuImmoAchat(compteDebit)) return false;
  if (!compteCredit || !compteFournisseurAchat(compteCredit)) return false;
  for (const ligne of utiles) {
    const compte = comptes.find((c) => c.id === String(ligne.compteId || ""));
    const numero = String(compte?.numero || "");
    if (/^(52|53|57)/.test(numero) || Number(compte?.classe || 0) === 5) {
      return false;
    }
  }
  return true;
}

export function montantAchatCredit(lignes: LigneAchatCredit[]): number {
  const debit = (lignes || []).find((l) => Number(l.debit || 0) > 0.009);
  return Math.round(Number(debit?.debit || 0) * 100) / 100;
}

export function deviseAchatCredit(lignes: LigneAchatCredit[]): "CDF" | "USD" {
  const utile = (lignes || []).find((l) => montantLigne(l) > 0.009);
  return String(utile?.devise || "CDF").toUpperCase() === "USD" ? "USD" : "CDF";
}

export function ligneFournisseurAchat<T extends LigneAchatCredit>(
  lignes: T[],
  comptes: CompteAchatCredit[]
): T | null {
  for (const ligne of lignes || []) {
    if (!(Number(ligne.credit || 0) > 0.009)) continue;
    const compte = comptes.find((c) => c.id === String(ligne.compteId || ""));
    if (compte && compteFournisseurAchat(compte)) return ligne;
  }
  return null;
}

export function ligneChargeAchat<T extends LigneAchatCredit>(
  lignes: T[],
  comptes: CompteAchatCredit[]
): T | null {
  for (const ligne of lignes || []) {
    if (!(Number(ligne.debit || 0) > 0.009)) continue;
    const compte = comptes.find((c) => c.id === String(ligne.compteId || ""));
    if (compte && compteChargeOuImmoAchat(compte)) return ligne;
  }
  return null;
}

/** Paiement fournisseur : débit 401/404 et crédit de trésorerie. */
export function pieceEstPaiementFournisseur(
  lignes: LigneAchatCredit[],
  comptes: CompteAchatCredit[]
): boolean {
  const utiles = (lignes || []).filter((l) => montantLigne(l) > 0.009);
  const debitFournisseur = utiles.some((l) => {
    if (!(Number(l.debit || 0) > 0.009)) return false;
    const compte = comptes.find((c) => c.id === String(l.compteId || ""));
    return Boolean(compte && compteFournisseurAchat(compte));
  });
  const creditTreso = utiles.some((l) => {
    if (!(Number(l.credit || 0) > 0.009)) return false;
    const compte = comptes.find((c) => c.id === String(l.compteId || ""));
    const numero = String(compte?.numero || "");
    return /^(52|53|57)/.test(numero) || Number(compte?.classe || 0) === 5;
  });
  return debitFournisseur && creditTreso;
}

export function nomFournisseurDepuisLibelle(libelle: string): string {
  const texte = String(libelle || "");
  const sep = texte.lastIndexOf("—");
  if (sep < 0) return "";
  return texte.slice(sep + 1).trim();
}
