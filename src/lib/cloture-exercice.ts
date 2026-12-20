/**
 * Clôture d’exercice DINAC (SYCEBNL) :
 * journaux, assistant de reports à-nouveaux, ouverture de l’exercice suivant.
 * Soldes natifs CDF et USD, sans conversion. Pas de FEC ni de liasse française.
 */

import { normalizeDevise, roundMoney, type DeviseCode } from "./currency";
import {
  codeJournal,
  journalSaisieDepuisCode,
  journauxVisiblesConsultation,
} from "./saisie-journal";

export const COMPTE_RESULTAT_PROJET = "165000";
export const COMPTE_RESULTAT_REPLI = "101000";
export const JOURNAL_REPORTS = "AN";
export const SEUIL_SOLDE = 0.005;

export type SoldeCompteDevise = {
  compteId: string;
  numero: string;
  libelle: string;
  classe: number;
  typeCompte: string;
  devise: string;
  debit: number;
  credit: number;
  tiersId?: string | null;
  axeProjetId?: string | null;
};

export type LigneReport = {
  compteId: string;
  numero: string;
  libelle: string;
  classe: number;
  devise: DeviseCode;
  debit: number;
  credit: number;
  solde: number;
  tiersId?: string | null;
  axeProjetId?: string | null;
  resultat?: boolean;
};

export type PieceReports = {
  devise: DeviseCode;
  lignes: LigneReport[];
  totalDebit: number;
  totalCredit: number;
  equilibre: boolean;
};

export type AssistantReports = {
  pieces: PieceReports[];
  lignesBilan: LigneReport[];
  resultatCdf: number;
  resultatUsd: number;
  compteResultat: { id: string; numero: string; libelle: string } | null;
  equilibreCdf: boolean;
  equilibreUsd: boolean;
  pret: boolean;
  alertes: string[];
};

export function estCompteBilan(classe: number, typeCompte?: string): boolean {
  const c = Number(classe);
  if (c >= 1 && c <= 5) return true;
  const t = String(typeCompte || "").toLowerCase();
  return t === "actif" || t === "passif";
}

export function estCompteGestion(classe: number, typeCompte?: string): boolean {
  const c = Number(classe);
  if (c === 6 || c === 7) return true;
  const t = String(typeCompte || "").toLowerCase();
  return t === "charge" || t === "produit";
}

export function soldeDebitMoinsCredit(debit: number, credit: number): number {
  return roundMoney(Number(debit || 0) - Number(credit || 0));
}

export function ligneDepuisSolde(
  solde: number
): { debit: number; credit: number } | null {
  const s = roundMoney(solde);
  if (Math.abs(s) < SEUIL_SOLDE) return null;
  if (s > 0) return { debit: s, credit: 0 };
  return { debit: 0, credit: roundMoney(-s) };
}

function totauxPiece(lignes: LigneReport[]) {
  let debit = 0;
  let credit = 0;
  for (const l of lignes) {
    debit = roundMoney(debit + l.debit);
    credit = roundMoney(credit + l.credit);
  }
  return {
    totalDebit: debit,
    totalCredit: credit,
    equilibre: Math.abs(debit - credit) < SEUIL_SOLDE && debit > 0,
  };
}

function resultatGestion(
  soldes: SoldeCompteDevise[],
  devise: DeviseCode
): number {
  let produits = 0;
  let charges = 0;
  for (const s of soldes) {
    if (normalizeDevise(s.devise) !== devise) continue;
    if (!estCompteGestion(s.classe, s.typeCompte)) continue;
    const solde = soldeDebitMoinsCredit(s.debit, s.credit);
    if (Number(s.classe) === 7 || String(s.typeCompte).toLowerCase() === "produit") {
      produits = roundMoney(produits - solde);
    } else {
      charges = roundMoney(charges + solde);
    }
  }
  return roundMoney(produits - charges);
}

/**
 * Construit les reports à-nouveaux : comptes de bilan (classes 1 à 5)
 * et, si besoin, le résultat de l’exercice porté au compte SYCEBNL de fin
 * d’exercice. Une pièce par devise. Aucune conversion CDF ↔ USD.
 */
export function construireAssistantReports(opts: {
  soldes: SoldeCompteDevise[];
  compteResultat: { id: string; numero: string; libelle: string } | null;
}): AssistantReports {
  const alertes: string[] = [];
  const lignesBilan: LigneReport[] = [];

  for (const s of opts.soldes) {
    if (!estCompteBilan(s.classe, s.typeCompte)) continue;
    const devise = normalizeDevise(s.devise);
    const solde = soldeDebitMoinsCredit(s.debit, s.credit);
    const dc = ligneDepuisSolde(solde);
    if (!dc) continue;
    lignesBilan.push({
      compteId: s.compteId,
      numero: s.numero,
      libelle: s.libelle,
      classe: Number(s.classe),
      devise,
      debit: dc.debit,
      credit: dc.credit,
      solde,
      tiersId: s.tiersId || null,
      axeProjetId: s.axeProjetId || null,
    });
  }

  lignesBilan.sort((a, b) => {
    const n = a.numero.localeCompare(b.numero, "fr");
    if (n !== 0) return n;
    if (a.devise !== b.devise) return a.devise === "CDF" ? -1 : 1;
    return String(a.tiersId || "").localeCompare(String(b.tiersId || ""));
  });

  const resultatCdf = resultatGestion(opts.soldes, "CDF");
  const resultatUsd = resultatGestion(opts.soldes, "USD");

  const pieces: PieceReports[] = [];
  for (const devise of ["CDF", "USD"] as DeviseCode[]) {
    const lignes = lignesBilan.filter((l) => l.devise === devise).map((l) => ({ ...l }));
    const resultat = devise === "CDF" ? resultatCdf : resultatUsd;
    if (Math.abs(resultat) >= SEUIL_SOLDE) {
      if (!opts.compteResultat) {
        alertes.push(
          `Résultat ${devise} ${resultat.toFixed(2)} : compte de report du résultat absent du plan.`
        );
      } else {
        // Excédent (produits > charges) : crédit du compte de résultat / fonds.
        const dc =
          resultat > 0
            ? { debit: 0, credit: resultat }
            : { debit: roundMoney(-resultat), credit: 0 };
        lignes.push({
          compteId: opts.compteResultat.id,
          numero: opts.compteResultat.numero,
          libelle: `${opts.compteResultat.libelle} — résultat de l’exercice`,
          classe: 1,
          devise,
          debit: dc.debit,
          credit: dc.credit,
          solde: roundMoney(dc.debit - dc.credit),
          resultat: true,
        });
      }
    }
    if (lignes.length === 0) continue;
    if (lignes.length === 1) {
      alertes.push(
        `Reports ${devise} : une seule ligne, pièce incomplète.`
      );
    }
    const tot = totauxPiece(lignes);
    if (!tot.equilibre) {
      alertes.push(
        `Reports ${devise} : débit ${tot.totalDebit.toFixed(2)} ≠ crédit ${tot.totalCredit.toFixed(2)}. Aucune conversion n’est appliquée.`
      );
    }
    pieces.push({
      devise,
      lignes,
      ...tot,
    });
  }

  const pieceCdf = pieces.find((p) => p.devise === "CDF");
  const pieceUsd = pieces.find((p) => p.devise === "USD");
  const equilibreCdf = !pieceCdf || pieceCdf.equilibre;
  const equilibreUsd = !pieceUsd || pieceUsd.equilibre;
  const pret =
    pieces.length > 0 &&
    equilibreCdf &&
    equilibreUsd &&
    alertes.length === 0;

  if (pieces.length === 0) {
    alertes.push("Aucun solde de bilan à reporter.");
  }

  return {
    pieces,
    lignesBilan,
    resultatCdf,
    resultatUsd,
    compteResultat: opts.compteResultat,
    equilibreCdf,
    equilibreUsd,
    pret,
    alertes,
  };
}

export function datesExerciceSuivant(dateFin: string): {
  code: string;
  dateDebut: string;
  dateFin: string;
  libelle: string;
} {
  const fin = String(dateFin || "").slice(0, 10);
  const d = new Date(`${fin}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  const dateDebut = d.toISOString().slice(0, 10);
  const annee = Number(dateDebut.slice(0, 4));
  const finSuivante = `${annee}-12-31`;
  return {
    code: String(annee),
    dateDebut,
    dateFin: finSuivante,
    libelle: `Exercice ${annee}`,
  };
}

export function messageConfirmationCloture(code: string): string {
  return `clôturer l’exercice ${code}`;
}

export type JournalExercice = {
  id: string;
  code: string;
  libelle: string;
  pieces: number;
};

/** Journaux visibles à la clôture : quatre portes DINAC, plus Reports à-nouveaux. */
export function journauxPourCloture(
  journaux: JournalExercice[]
): JournalExercice[] {
  const visibles = journauxVisiblesConsultation(journaux);
  return visibles.map((v) => {
    const pieces = journaux.reduce((n, j) => {
      const code = codeJournal(j.code);
      if (v.code === "TR") {
        return n + (journalSaisieDepuisCode(code) === "TR" ? j.pieces : 0);
      }
      if (v.code === "AN") {
        return n + (code === "AN" ? j.pieces : 0);
      }
      return n + (code === v.code ? j.pieces : 0);
    }, 0);
    const source =
      journaux.find((j) => codeJournal(j.code) === v.code) ||
      journaux.find((j) => journalSaisieDepuisCode(j.code) === v.code);
    return {
      id: source?.id || v.code,
      code: v.code,
      libelle: v.libelle,
      pieces,
    };
  });
}

export type EtatClotureExercice = {
  exercice: {
    id: string;
    code: string;
    libelle: string;
    dateDebut: string;
    dateFin: string;
    cloture: boolean;
    journauxClotures: boolean;
    journauxCloturesLe: string | null;
  } | null;
  journaux: JournalExercice[];
  assistant: AssistantReports | null;
  exerciceSuivant: {
    code: string;
    dateDebut: string;
    dateFin: string;
    libelle: string;
    existe: boolean;
  } | null;
};
