/**
 * Clôture d’exercice DINAC (SYCEBNL) :
 * journaux, assistant de reports à-nouveaux, ouverture de l’exercice suivant.
 * Soldes en unité monétaire légale, quantités natives conservées. Pas de FEC ni de liasse française.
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
export const JOURNAL_REEVALUATION = "OD";
export const COMPTE_PERTE_CHANGE = "676000";
export const COMPTE_GAIN_CHANGE = "776000";
export const COMPTE_PROVISION_CHANGE = "194000";
export const COMPTE_DOTATION_PROVISION = "697100";
export const COMPTE_REPRISE_PROVISION = "797100";
export const COMPTES_ECART_CONVERSION = [
  "478110",
  "478210",
  "478310",
  "478410",
  "479110",
  "479210",
  "479310",
  "479410",
] as const;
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
  projetCode?: string | null;
  projetLibelle?: string | null;
  /** Contrevaleur CDF déjà enregistrée (USD × taux de chaque ligne). */
  contrevaleurCdf?: number;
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
  tauxCdf?: number;
  tiersId?: string | null;
  axeProjetId?: string | null;
  projetCode?: string | null;
  projetLibelle?: string | null;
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

function contrevaleurResultat(
  soldes: SoldeCompteDevise[],
  devise: DeviseCode
): number {
  let total = 0;
  for (const s of soldes) {
    if (normalizeDevise(s.devise) !== devise) continue;
    if (!estCompteGestion(s.classe, s.typeCompte)) continue;
    total = roundMoney(total + Number(s.contrevaleurCdf || 0));
  }
  return total;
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
    const tauxCdf =
      devise === "CDF"
        ? 1
        : Math.abs(solde) >= SEUIL_SOLDE && s.contrevaleurCdf != null
          ? Math.abs(Number(s.contrevaleurCdf) / solde)
          : undefined;
    lignesBilan.push({
      compteId: s.compteId,
      numero: s.numero,
      libelle: s.libelle,
      classe: Number(s.classe),
      devise,
      debit: dc.debit,
      credit: dc.credit,
      solde,
      tauxCdf,
      tiersId: s.tiersId || null,
      axeProjetId: s.axeProjetId || null,
      projetCode: s.projetCode || null,
      projetLibelle: s.projetLibelle || null,
    });
  }

  lignesBilan.sort((a, b) => {
    const n = a.numero.localeCompare(b.numero, "fr");
    if (n !== 0) return n;
    if (a.devise !== b.devise) return a.devise === "USD" ? -1 : 1;
    const p = String(a.projetCode || "").localeCompare(String(b.projetCode || ""), "fr");
    if (p !== 0) return p;
    return String(a.tiersId || "").localeCompare(String(b.tiersId || ""));
  });

  const resultatCdf = resultatGestion(opts.soldes, "CDF");
  const resultatUsd = resultatGestion(opts.soldes, "USD");

  const pieces: PieceReports[] = [];
  for (const devise of ["USD", "CDF"] as DeviseCode[]) {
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
        const projetResultat = projetUnique(opts.soldes, devise);
        lignes.push({
          compteId: opts.compteResultat.id,
          numero: opts.compteResultat.numero,
          libelle: `${opts.compteResultat.libelle} — résultat de l’exercice`,
          classe: 1,
          devise,
          debit: dc.debit,
          credit: dc.credit,
          solde: roundMoney(dc.debit - dc.credit),
          tauxCdf:
            devise === "CDF"
              ? 1
              : Math.abs(resultat) >= SEUIL_SOLDE
                ? Math.abs(contrevaleurResultat(opts.soldes, devise) / resultat)
                : undefined,
          axeProjetId: projetResultat?.id || null,
          projetCode: projetResultat?.code || null,
          projetLibelle: projetResultat?.libelle || null,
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
  const contrevaleurReports = roundMoney(
    opts.soldes.reduce((n, s) => {
      if (s.contrevaleurCdf != null) return n + Number(s.contrevaleurCdf || 0);
      if (normalizeDevise(s.devise) === "CDF") {
        return n + soldeDebitMoinsCredit(s.debit, s.credit);
      }
      return n;
    }, 0)
  );
  // Après une conversion officielle, le CDF natif et l’USD natif ne
  // s’équilibrent plus séparément. L’identité tenue est la contrevaleur CDF.
  const equilibreLegal = Math.abs(contrevaleurReports) < SEUIL_SOLDE;
  if (!equilibreLegal) {
    alertes.push(
      "Reports : la contrevaleur CDF des soldes de bilan n’est pas équilibrée."
    );
  }
  const pret = pieces.length > 0 && equilibreLegal && alertes.length === 0;

  if (pieces.length === 0) {
    alertes.push("Aucun solde de bilan à reporter.");
  }
  if (equilibreLegal && (!equilibreCdf || !equilibreUsd)) {
    alertes.push(
      "Après conversion, le CDF natif et l’USD natif ne s’équilibrent plus séparément. Les reports gardent les quantités natives et s’équilibrent en contrevaleur CDF."
    );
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

function projetUnique(
  soldes: SoldeCompteDevise[],
  devise: DeviseCode
): { id: string; code: string | null; libelle: string | null } | null {
  const ids = new Set<string>();
  let code: string | null = null;
  let libelle: string | null = null;
  for (const s of soldes) {
    if (normalizeDevise(s.devise) !== devise) continue;
    if (!s.axeProjetId) continue;
    ids.add(s.axeProjetId);
    code = s.projetCode || code;
    libelle = s.projetLibelle || libelle;
  }
  if (ids.size !== 1) return null;
  const id = [...ids][0];
  return { id, code, libelle };
}

export type LigneReevaluation = {
  compteId: string;
  numero: string;
  libelle: string;
  classe: number;
  devise: "USD";
  soldeUsd: number;
  contrevaleurEnregistree: number;
  contrevaleurCloture: number;
  ecartCdf: number;
  traitement: "disponibilite" | "ecart-conversion";
  compteEcart: string | null;
  tiersId?: string | null;
  axeProjetId?: string | null;
  projetCode?: string | null;
  projetLibelle?: string | null;
};

/** Compte officiel d’écart de conversion, selon la nature du solde. */
export function compteEcartConversion(numero: string, classe: number, soldeUsd: number): string {
  const creance = soldeUsd >= 0;
  const exploitation = Number(classe) === 4;
  if (creance && exploitation) return "478110";
  if (creance) return "478210";
  if (exploitation) return "478310";
  return "478410";
}

export function compteEcartConversionPassif(
  numero: string,
  classe: number,
  soldeUsd: number
): string {
  const creance = soldeUsd >= 0;
  const exploitation = Number(classe) === 4;
  if (creance && exploitation) return "479110";
  if (creance) return "479210";
  if (exploitation) return "479310";
  return "479410";
}

function estDisponibiliteDevise(classe: number, numero: string): boolean {
  return Number(classe) === 5 || /^(52|53|54|55|57|58)/.test(String(numero || ""));
}

function estElementMonetaire(classe: number, numero: string, typeCompte: string): boolean {
  if (estDisponibiliteDevise(classe, numero)) return true;
  if (Number(classe) === 4 || Number(classe) === 1) return true;
  if (/^(16|17|18|26|27)/.test(String(numero || ""))) return true;
  return typeCompte === "passif" && Number(classe) === 1;
}

export type ReevaluationDevises = {
  dateTaux: string;
  tauxAchatUsd: number | null;
  lignes: LigneReevaluation[];
  totalEcartCdf: number;
  aEnregistrer: boolean;
  dejaEnregistree: boolean;
  alertes: string[];
};

/**
 * Clôture des devises, chapitre 22 :
 * disponibilités contre 676 ou 776 ; créances et dettes en écarts de conversion.
 * La quantité USD n’est pas convertie.
 */
export function construireReevaluationDevises(opts: {
  soldes: SoldeCompteDevise[];
  dateTaux: string;
  tauxAchatUsd: number | null;
  dejaEnregistree?: boolean;
}): ReevaluationDevises {
  const alertes: string[] = [];
  const taux = opts.tauxAchatUsd && opts.tauxAchatUsd > 0 ? opts.tauxAchatUsd : null;
  if (!taux) {
    alertes.push(
      "Taux d’achat USD de clôture absent. La réévaluation reste en lecture, sans conversion."
    );
  }

  const lignes: LigneReevaluation[] = [];
  for (const s of opts.soldes) {
    if (normalizeDevise(s.devise) !== "USD") continue;
    if (!estCompteBilan(s.classe, s.typeCompte)) continue;
    if (!estElementMonetaire(s.classe, s.numero, s.typeCompte)) continue;
    const soldeUsd = soldeDebitMoinsCredit(s.debit, s.credit);
    if (Math.abs(soldeUsd) < SEUIL_SOLDE) continue;
    const contrevaleurEnregistree = roundMoney(Number(s.contrevaleurCdf || 0));
    const contrevaleurCloture = taux
      ? roundMoney(soldeUsd * taux)
      : contrevaleurEnregistree;
    const ecartCdf = roundMoney(contrevaleurCloture - contrevaleurEnregistree);
    const disponibilite = estDisponibiliteDevise(s.classe, s.numero);
    lignes.push({
      compteId: s.compteId,
      numero: s.numero,
      libelle: s.libelle,
      classe: Number(s.classe),
      devise: "USD",
      soldeUsd,
      contrevaleurEnregistree,
      contrevaleurCloture,
      ecartCdf,
      traitement: disponibilite ? "disponibilite" : "ecart-conversion",
      compteEcart: disponibilite
        ? null
        : ecartCdf < 0
          ? compteEcartConversion(s.numero, s.classe, soldeUsd)
          : ecartCdf > 0
            ? compteEcartConversionPassif(s.numero, s.classe, soldeUsd)
            : null,
      tiersId: s.tiersId || null,
      axeProjetId: s.axeProjetId || null,
      projetCode: s.projetCode || null,
      projetLibelle: s.projetLibelle || null,
    });
  }

  lignes.sort((a, b) => {
    const n = a.numero.localeCompare(b.numero, "fr");
    if (n !== 0) return n;
    return String(a.projetCode || "").localeCompare(String(b.projetCode || ""), "fr");
  });

  const totalEcartCdf = lignes.reduce(
    (n, l) => roundMoney(n + l.ecartCdf),
    0
  );
  const dejaEnregistree = Boolean(opts.dejaEnregistree);
  const aEnregistrer =
    Boolean(taux) &&
    !dejaEnregistree &&
    lignes.some((l) => Math.abs(l.ecartCdf) >= SEUIL_SOLDE);

  if (lignes.length === 0) {
    alertes.push("Aucun solde USD de bilan à réévaluer.");
  } else if (!aEnregistrer && !dejaEnregistree && taux) {
    alertes.push(
      "Aucun écart. Les soldes USD sont déjà à la contrevaleur du taux de clôture. Les montants USD restent en USD."
    );
  }
  if (dejaEnregistree) {
    alertes.push(
      "Réévaluation déjà enregistrée. Les quantités USD n’ont pas été converties."
    );
  }

  return {
    dateTaux: opts.dateTaux,
    tauxAchatUsd: taux,
    lignes,
    totalEcartCdf,
    aEnregistrer,
    dejaEnregistree,
    alertes,
  };
}

export function pieceReevaluation(code: string): string {
  return `REEVAL-${code}`;
}

export function messageConfirmationReevaluation(code: string): string {
  return `réévaluer les devises ${code}`;
}

export function messageConfirmationReports(
  source: string,
  suivant: string,
  suivantExiste: boolean
): string {
  if (suivantExiste) return `reporter à-nouveau ${source} vers ${suivant}`;
  return `ouvrir l’exercice ${suivant} avec les reports`;
}

/** Lignes CDF de la pièce de clôture. La quantité USD n’est pas touchée. */
export function lignesEcritureReevaluation(opts: {
  lignes: LigneReevaluation[];
  comptesParNumero: Record<string, string>;
  provisionExistanteCdf?: number;
}): {
  compteId: string;
  libelle: string;
  debit: number;
  credit: number;
  devise: "CDF";
  taux_cdf: number;
  axeProjetId?: string;
}[] {
  const id = (numero: string) => {
    const compteId = opts.comptesParNumero[numero];
    if (!compteId) throw new Error("COMPTES_REEVAL_MANQUANTS");
    return compteId;
  };
  const out: {
    compteId: string;
    libelle: string;
    debit: number;
    credit: number;
    devise: "CDF";
    taux_cdf: number;
    axeProjetId?: string;
  }[] = [];
  let perteLatente = 0;
  for (const l of opts.lignes) {
    const ecart = roundMoney(l.ecartCdf);
    if (Math.abs(ecart) < SEUIL_SOLDE) continue;
    const projet = l.axeProjetId || undefined;
    const nom = `${l.numero} ${l.libelle}`;
    const ligne = (
      compteId: string,
      libelle: string,
      debit: number,
      credit: number
    ) => ({
      compteId,
      libelle,
      debit,
      credit,
      devise: "CDF" as const,
      taux_cdf: 1,
      axeProjetId: projet,
    });
    if (l.traitement === "disponibilite") {
      if (ecart > 0) {
        out.push(ligne(l.compteId, `Réévaluation ${nom}`, ecart, 0));
        out.push(ligne(id(COMPTE_GAIN_CHANGE), `Gain de change — ${nom}`, 0, ecart));
      } else {
        const perte = roundMoney(-ecart);
        out.push(ligne(id(COMPTE_PERTE_CHANGE), `Perte de change — ${nom}`, perte, 0));
        out.push(ligne(l.compteId, `Réévaluation ${nom}`, 0, perte));
      }
      continue;
    }
    const compteEcart = l.compteEcart;
    if (!compteEcart) continue;
    if (ecart > 0) {
      out.push(ligne(l.compteId, `Écart de conversion ${nom}`, ecart, 0));
      out.push(ligne(id(compteEcart), `Écart de conversion passif — ${nom}`, 0, ecart));
    } else {
      const perte = roundMoney(-ecart);
      perteLatente = roundMoney(perteLatente + perte);
      out.push(ligne(id(compteEcart), `Écart de conversion actif — ${nom}`, perte, 0));
      out.push(ligne(l.compteId, `Écart de conversion ${nom}`, 0, perte));
    }
  }
  const provisionCible = perteLatente;
  const provisionExistante = roundMoney(opts.provisionExistanteCdf || 0);
  const ajustement = roundMoney(provisionCible - provisionExistante);
  if (ajustement >= SEUIL_SOLDE) {
    out.push({
      compteId: id(COMPTE_DOTATION_PROVISION),
      libelle: "Dotation provision pour pertes de change",
      debit: ajustement,
      credit: 0,
      devise: "CDF",
      taux_cdf: 1,
    });
    out.push({
      compteId: id(COMPTE_PROVISION_CHANGE),
      libelle: "Provision pour pertes de change",
      debit: 0,
      credit: ajustement,
      devise: "CDF",
      taux_cdf: 1,
    });
  } else if (ajustement <= -SEUIL_SOLDE) {
    const reprise = roundMoney(-ajustement);
    out.push({
      compteId: id(COMPTE_PROVISION_CHANGE),
      libelle: "Reprise provision pour pertes de change",
      debit: reprise,
      credit: 0,
      devise: "CDF",
      taux_cdf: 1,
    });
    out.push({
      compteId: id(COMPTE_REPRISE_PROVISION),
      libelle: "Reprise provision pour pertes de change",
      debit: 0,
      credit: reprise,
      devise: "CDF",
      taux_cdf: 1,
    });
  }
  return out;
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
  reevaluation: ReevaluationDevises | null;
  exerciceSuivant: {
    code: string;
    dateDebut: string;
    dateFin: string;
    libelle: string;
    existe: boolean;
    cloture: boolean;
    reportsEnregistres: boolean;
  } | null;
  controles: ControlesCloture | null;
};

export type PieceNonEquilibree = {
  piece: string;
  journal: string;
  date: string;
  ecartCdf: number;
  ecartUsd: number;
};

export type CompteALettrer = {
  compteId: string;
  numero: string;
  libelle: string;
  mouvements: number;
};

export type ControlesCloture = {
  brouillard: number;
  piecesNonEquilibrees: PieceNonEquilibree[];
  lettrageTiers: CompteALettrer[];
};
