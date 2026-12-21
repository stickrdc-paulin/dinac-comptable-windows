/**
 * Saisie assistée DINAC, dans le geste Sage 100 :
 * modèles, abonnements, lot, brouillard, proposition depuis le relevé.
 * Une pièce équilibre chaque devise native. Pas de conversion silencieuse.
 */

import { codeJournal } from "./saisie-journal";

export type DeviseNative = "CDF" | "USD";

export type LigneAssistee = {
  compteId: string;
  compteNumero?: string;
  libelle?: string;
  debit: number;
  credit: number;
  devise: DeviseNative;
  tiersId?: string;
  axeProjetId?: string;
  budgetLigneId?: string;
  taux_cdf?: number;
  montant_saisi?: number;
  devise_saisie?: string;
};

export type PeriodiciteAbonnement = "mensuel" | "trimestriel" | "annuel";

export function deviseNative(value: string | undefined): DeviseNative {
  return String(value || "CDF").trim().toUpperCase() === "USD" ? "USD" : "CDF";
}

/** Devise CDF ou USD déjà portée par le relevé. Vide si le relevé n’en a pas. */
export function deviseReleveEnregistree(
  value: string | null | undefined
): DeviseNative | null {
  const devise = String(value || "")
    .trim()
    .toUpperCase();
  if (devise === "USD" || devise === "CDF") return devise;
  return null;
}

/** La devise du relevé l’emporte. Le sélecteur ne sert que si le relevé n’en a pas. */
export function devisePropositionReleve(
  deviseEnregistree: string | null | undefined,
  deviseChoisie: string | undefined
): DeviseNative {
  return deviseReleveEnregistree(deviseEnregistree) || deviseNative(deviseChoisie);
}

export function dateIsoValide(value: string | undefined): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || "").trim());
}

/** Date civile à Lubumbashi, pour les échéances d’abonnement. */
export function dateDuJourLubumbashi(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Africa/Lubumbashi" });
}

export const ORIGINES_BROUILLARD: Record<string, string> = {
  manuel: "Saisie",
  modele: "Modèle",
  abonnement: "Abonnement",
  lot: "Lot",
  releve: "Relevé",
  extourne: "Extourne",
};

export function justificatifBrouillard(pieceJointeNom?: string | null, motifAbsence?: string | null): string {
  const nom = String(pieceJointeNom || "").trim();
  if (nom) return nom;
  const motif = String(motifAbsence || "").trim();
  return motif || "Justificatif non indiqué";
}

export function totauxDebitPiece(lignes: LigneAssistee[]): { cdf: number; usd: number } {
  const eq = equilibreNatif(lignes);
  return { cdf: eq.cdf.debit, usd: eq.usd.debit };
}

export function memeMontantsPiece(a: LigneAssistee[], b: LigneAssistee[]): boolean {
  const gauche = totauxDebitPiece(a);
  const droite = totauxDebitPiece(b);
  return gauche.cdf === droite.cdf && gauche.usd === droite.usd;
}

export function lignesExtourne(lignes: LigneAssistee[]): LigneAssistee[] {
  return lignes.map((ligne) => ({
    ...ligne,
    debit: roundMontant(ligne.credit),
    credit: roundMontant(ligne.debit),
  }));
}

export function motifJustificatifRequis(piece: {
  pieceJointeNom?: string;
  pieceJointeBase64?: string;
  motifAbsence?: string;
}): string | null {
  const nom = String(piece.pieceJointeNom || "").trim();
  const fichier = String(piece.pieceJointeBase64 || "").trim();
  const motif = String(piece.motifAbsence || "").trim();
  if (nom && fichier) return null;
  if (motif) return null;
  return "Joindre la pièce, ou indiquer pourquoi elle manque.";
}

/** Code interne du journal. Les alias ET, ST et OI restent lisibles. */
export function journalInterneDepuisSaisie(code: string): string {
  const c = codeJournal(code);
  if (c === "ET") return "VE";
  if (c === "ST") return "AC";
  if (c === "OI") return "TR";
  return c;
}

export function roundMontant(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function equilibreNatif(lignes: LigneAssistee[]): {
  ok: boolean;
  cdf: { debit: number; credit: number };
  usd: { debit: number; credit: number };
} {
  const cdf = { debit: 0, credit: 0 };
  const usd = { debit: 0, credit: 0 };
  for (const ligne of lignes) {
    const cible = ligne.devise === "USD" ? usd : cdf;
    cible.debit = roundMontant(cible.debit + Number(ligne.debit || 0));
    cible.credit = roundMontant(cible.credit + Number(ligne.credit || 0));
  }
  const cdfOk = cdf.debit === cdf.credit;
  const usdOk = usd.debit === usd.credit;
  const mouvement = cdf.debit > 0 || usd.debit > 0;
  return { ok: cdfOk && usdOk && mouvement, cdf, usd };
}

export function lignesValides(lignes: LigneAssistee[]): string | null {
  if (lignes.length < 2) return "Une pièce demande au moins deux lignes.";
  for (const ligne of lignes) {
    if (!ligne.compteId) return "Chaque ligne doit indiquer un compte.";
    const debit = roundMontant(ligne.debit);
    const credit = roundMontant(ligne.credit);
    if (debit < 0 || credit < 0) return "Un montant ne peut pas être négatif.";
    if ((debit > 0 && credit > 0) || (debit === 0 && credit === 0)) {
      return "Chaque ligne doit avoir soit un débit, soit un crédit.";
    }
  }
  const eq = equilibreNatif(lignes);
  if (!eq.ok) {
    return "La pièce doit équilibrer chaque devise : débit CDF = crédit CDF, débit USD = crédit USD.";
  }
  return null;
}

export function ajouterMois(dateIso: string, mois: number): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  const base = new Date(Date.UTC(y, m - 1 + mois, 1));
  const dernier = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
  const jour = Math.min(d, dernier);
  const out = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), jour));
  return out.toISOString().slice(0, 10);
}

export function prochaineDateAbonnement(
  dateIso: string,
  periodicite: PeriodiciteAbonnement
): string {
  if (periodicite === "mensuel") return ajouterMois(dateIso, 1);
  if (periodicite === "trimestriel") return ajouterMois(dateIso, 3);
  return ajouterMois(dateIso, 12);
}

export function datesAbonnementDues(opts: {
  dateProchaine: string;
  dateFin?: string | null;
  periodicite: PeriodiciteAbonnement;
  aujourdhui: string;
  limite?: number;
}): string[] {
  const dates: string[] = [];
  let curseur = opts.dateProchaine;
  const limite = opts.limite ?? 24;
  while (curseur <= opts.aujourdhui && dates.length < limite) {
    if (opts.dateFin && curseur > opts.dateFin) break;
    dates.push(curseur);
    curseur = prochaineDateAbonnement(curseur, opts.periodicite);
  }
  return dates;
}

export type PieceLot = {
  dateEcriture: string;
  journalCode: string;
  piece: string;
  libelle: string;
  lignes: LigneAssistee[];
};

/**
 * Lot : date;journal;piece;libelle;compte;debit;credit;devise
 * Les lignes d’une même date, journal, pièce et libellé forment une pièce.
 */
export function parserLotCsv(
  texte: string,
  comptesParNumero: Map<string, string>
): { pieces: PieceLot[]; erreurs: string[] } {
  const erreurs: string[] = [];
  const groupes = new Map<string, PieceLot>();
  const lignes = String(texte || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  lignes.forEach((ligne, index) => {
    if (index === 0 && /date/i.test(ligne) && /journal/i.test(ligne)) return;
    const parts = ligne.split(";").map((p) => p.trim());
    if (parts.length < 8) {
      erreurs.push(`Ligne ${index + 1} : 8 colonnes attendues.`);
      return;
    }
    const dateEcriture = parts[0];
    const journalCode = journalInterneDepuisSaisie(parts[1]);
    const piece = parts[2];
    const libelle = parts[3];
    const numero = parts[4];
    const debit = roundMontant(Number(String(parts[5] || "0").replace(",", ".")));
    const credit = roundMontant(Number(String(parts[6] || "0").replace(",", ".")));
    const devise = deviseNative(parts[7]);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateEcriture) || !libelle) {
      erreurs.push(`Ligne ${index + 1} : date ou libellé manquant.`);
      return;
    }
    const compteId = comptesParNumero.get(numero);
    if (!compteId) {
      erreurs.push(`Ligne ${index + 1} : compte ${numero} absent du plan.`);
      return;
    }
    const cle = `${dateEcriture}|${journalCode}|${piece}|${libelle}`;
    const actuel = groupes.get(cle) || {
      dateEcriture,
      journalCode,
      piece,
      libelle,
      lignes: [],
    };
    actuel.lignes.push({
      compteId,
      compteNumero: numero,
      debit,
      credit,
      devise,
    });
    groupes.set(cle, actuel);
  });
  const pieces = [...groupes.values()];
  for (const piece of pieces) {
    const refus = lignesValides(piece.lignes);
    if (refus) erreurs.push(`${piece.libelle} : ${refus}`);
  }
  return { pieces, erreurs };
}

/**
 * Relevé DINAC : montant positif = crédit banque = entrée.
 * L’entrée débite la banque. La sortie crédite la banque.
 */
export function lignesDepuisReleve(opts: {
  montant: number;
  devise: DeviseNative;
  compteBanqueId: string;
  compteContrepartieId: string;
  libelle: string;
}): LigneAssistee[] {
  const montant = roundMontant(Math.abs(opts.montant));
  const entree = opts.montant >= 0;
  return [
    {
      compteId: opts.compteBanqueId,
      libelle: opts.libelle,
      debit: entree ? montant : 0,
      credit: entree ? 0 : montant,
      devise: opts.devise,
    },
    {
      compteId: opts.compteContrepartieId,
      libelle: opts.libelle,
      debit: entree ? 0 : montant,
      credit: entree ? montant : 0,
      devise: opts.devise,
    },
  ];
}

export function journalDepuisReleve(montant: number): string {
  void montant;
  return "BQ";
}
