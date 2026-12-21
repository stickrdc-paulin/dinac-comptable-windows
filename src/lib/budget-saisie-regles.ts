/**
 * Règles de saisie budgétaire : la ligne appartient au projet,
 * le libellé de pièce reste indépendant, le dépassement alerte sans bloquer.
 */

export type LigneBudgetSaisie = {
  id: string;
  code: string;
  libelle: string;
  compte_prefixe: string;
  axe_projet_id: string | null;
  actif?: boolean;
};

export type MouvementPieceBudget = {
  compteNumero: string;
  debit: number;
  credit: number;
  devise: string;
};

export function lignesProposeesPourProjet(
  lignes: LigneBudgetSaisie[],
  axeProjetId: string
): LigneBudgetSaisie[] {
  const projet = String(axeProjetId || "").trim();
  if (!projet) return [];
  return lignes.filter(
    (l) => l.actif !== false && String(l.axe_projet_id || "") === projet
  );
}

const CODES_LIGNE_RESSOURCE = new Set([
  "FINV",
  "FADM",
  "SUB",
  "701",
  "16500",
  "164",
  "ARES",
  "RES",
  "751",
]);

/** Compte de fonds ou de subvention, contrepartie d’une réception de projet. */
export function estCompteFondsOuSubvention(numero: string): boolean {
  const n = String(numero || "").trim();
  if (!n || /^702/.test(n)) return false;
  return /^(101|161|162|163|164|165|462|463|464|701|707|751)/.test(n);
}

/** Ligne de ressources du projet, distincte des lignes de dépenses. */
export function estLigneRessourceBudget(ligne: {
  code?: string | null;
  compte_prefixe?: string | null;
}): boolean {
  const code = String(ligne.code || "")
    .trim()
    .toUpperCase();
  const prefixe = String(ligne.compte_prefixe || "").trim();
  if (code === "QPAD" || /^702/.test(prefixe)) return false;
  if (CODES_LIGNE_RESSOURCE.has(code)) return true;
  return /^(101|161|162|163|164|165|462|463|464|701|707|751)/.test(prefixe);
}

export function lignesProposeesPourSaisie(opts: {
  lignes: LigneBudgetSaisie[];
  axeProjetId: string;
  porteSaisie?: string | null;
  compteContrepartie?: string | null;
}): LigneBudgetSaisie[] {
  const duProjet = lignesProposeesPourProjet(opts.lignes, opts.axeProjetId);
  const porte = String(opts.porteSaisie || "").trim().toUpperCase();
  if (porte !== "ENTREE") return duProjet;
  if (!estCompteFondsOuSubvention(String(opts.compteContrepartie || ""))) {
    return duProjet;
  }
  return duProjet.filter((l) => estLigneRessourceBudget(l));
}

export function receptionFondsExigeLigneRessource(opts: {
  porteSaisie?: string | null;
  lignes: Array<{ compteNumero?: string | null; credit?: number | null }>;
}): boolean {
  if (String(opts.porteSaisie || "").trim().toUpperCase() !== "ENTREE") {
    return false;
  }
  return opts.lignes.some(
    (l) =>
      Number(l.credit || 0) > 0 &&
      estCompteFondsOuSubvention(String(l.compteNumero || ""))
  );
}

export function ligneAppartientAuProjet(
  ligne: LigneBudgetSaisie | null | undefined,
  axeProjetId: string
): boolean {
  if (!ligne || ligne.actif === false) return false;
  const projet = String(axeProjetId || "").trim();
  return Boolean(projet) && String(ligne.axe_projet_id || "") === projet;
}

export function impactCdfPieceSurPrefixe(
  mouvements: MouvementPieceBudget[],
  prefixe: string
): number {
  const pref = String(prefixe || "").trim();
  if (!pref) return 0;
  let cdf = 0;
  for (const m of mouvements) {
    const numero = String(m.compteNumero || "");
    if (!numero.startsWith(pref)) continue;
    const devise = String(m.devise || "CDF").trim().toUpperCase();
    if (devise === "USD") continue;
    const debit = Number(m.debit || 0);
    const credit = Number(m.credit || 0);
    if (/^7/.test(numero) || /^(101|161|162|163|164|165|462|463|464)/.test(numero)) {
      cdf += credit - debit;
    } else {
      cdf += debit - credit;
    }
  }
  return Math.round(cdf * 100) / 100;
}

export function messageAlerteDepassement(opts: {
  code: string;
  libelle: string;
  previsionnel: number;
  realisationApres: number;
}): string | null {
  const previsionnel = Number(opts.previsionnel || 0);
  const realisation = Number(opts.realisationApres || 0);
  if (realisation <= previsionnel + 0.009) return null;
  const budget = previsionnel.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const realise = realisation.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `Dépassement de la ligne ${opts.code} — ${opts.libelle} : réalisé CDF ${realise} pour un budget CDF ${budget}. La pièce reste enregistrée.`;
}
