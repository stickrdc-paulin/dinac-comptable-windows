/**
 * Règles de saisie budgétaire : la ligne appartient au projet,
 * le libellé de pièce reste indépendant, le dépassement alerte sans bloquer.
 */

export type TypeLigneBudget = "ressource" | "depense";

export type LigneBudgetSaisie = {
  id: string;
  code: string;
  libelle: string;
  compte_prefixe: string;
  axe_projet_id: string | null;
  actif?: boolean;
  type_ligne?: string | null;
  typeLigne?: string | null;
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

/** Compte de fonds ou de subvention, contrepartie d’une réception de projet. */
export function estCompteFondsOuSubvention(numero: string): boolean {
  const n = String(numero || "").trim();
  if (!n || /^702/.test(n)) return false;
  return /^(101|161|162|163|164|165|462|463|464|701|707|751)/.test(n);
}

function prefixeLigne(ligne: {
  compte_prefixe?: string | null;
  comptePrefixe?: string | null;
}): string {
  return String(ligne.compte_prefixe || ligne.comptePrefixe || "").trim();
}

/**
 * Type lu sur le compte, sans inventer.
 * 7xx et fonds 701, 707, 162, 462, 165 = Ressource.
 * 6xx, 2xx, 8xx = Dépense.
 * Sinon : vide.
 */
export function typeLigneDepuisCompte(
  prefixe: string | null | undefined
): TypeLigneBudget | null {
  const p = String(prefixe || "").trim();
  if (!p) return null;
  if (/^7/.test(p) || /^(162|462|165)/.test(p)) return "ressource";
  if (/^[268]/.test(p)) return "depense";
  return null;
}

export function typeLigneEnregistre(
  ligne: {
    type_ligne?: string | null;
    typeLigne?: string | null;
    compte_prefixe?: string | null;
    comptePrefixe?: string | null;
  }
): TypeLigneBudget | null {
  const brut = String(ligne.type_ligne || ligne.typeLigne || "")
    .trim()
    .toLowerCase();
  if (brut === "ressource" || brut === "depense") return brut;
  if (brut) return null;
  return typeLigneDepuisCompte(prefixeLigne(ligne));
}

export function libelleTypeLigne(type: TypeLigneBudget | null): string {
  if (type === "ressource") return "Ressource";
  if (type === "depense") return "Dépense";
  return "Type à préciser";
}

/** Ligne de ressources du projet, distincte des lignes de dépenses. */
export function estLigneRessourceBudget(ligne: {
  code?: string | null;
  compte_prefixe?: string | null;
  comptePrefixe?: string | null;
  type_ligne?: string | null;
  typeLigne?: string | null;
}): boolean {
  return typeLigneEnregistre(ligne) === "ressource";
}

export function estLigneDepenseBudget(ligne: {
  compte_prefixe?: string | null;
  comptePrefixe?: string | null;
  type_ligne?: string | null;
  typeLigne?: string | null;
}): boolean {
  return typeLigneEnregistre(ligne) === "depense";
}

export function lignesProposeesPourSaisie(opts: {
  lignes: LigneBudgetSaisie[];
  axeProjetId: string;
  porteSaisie?: string | null;
  compteContrepartie?: string | null;
}): LigneBudgetSaisie[] {
  const duProjet = lignesProposeesPourProjet(opts.lignes, opts.axeProjetId);
  const porte = String(opts.porteSaisie || "").trim().toUpperCase();
  if (porte === "ENTREE") {
    return duProjet.filter((l) => estLigneRessourceBudget(l));
  }
  if (porte === "SORTIE" || porte === "ACHAT") {
    return duProjet.filter((l) => estLigneDepenseBudget(l));
  }
  return duProjet;
}

export function receptionFondsExigeLigneRessource(opts: {
  porteSaisie?: string | null;
  lignes?: Array<{ compteNumero?: string | null; credit?: number | null }>;
}): boolean {
  return String(opts.porteSaisie || "").trim().toUpperCase() === "ENTREE";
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

/** Impact natif USD de la pièce sur le préfixe. Le CDF n’est pas converti. */
export function impactUsdPieceSurPrefixe(
  mouvements: MouvementPieceBudget[],
  prefixe: string
): number {
  const pref = String(prefixe || "").trim();
  if (!pref) return 0;
  let usd = 0;
  for (const m of mouvements) {
    const numero = String(m.compteNumero || "");
    if (!numero.startsWith(pref)) continue;
    const devise = String(m.devise || "CDF").trim().toUpperCase();
    if (devise !== "USD") continue;
    const debit = Number(m.debit || 0);
    const credit = Number(m.credit || 0);
    if (/^7/.test(numero) || /^(101|161|162|163|164|165|462|463|464)/.test(numero)) {
      usd += credit - debit;
    } else {
      usd += debit - credit;
    }
  }
  return Math.round(usd * 100) / 100;
}

export function messageAlerteDepassement(opts: {
  code: string;
  libelle: string;
  previsionnel: number;
  realisationApres: number;
  devise?: "USD" | "CDF";
}): string | null {
  const previsionnel = Number(opts.previsionnel || 0);
  const realisation = Number(opts.realisationApres || 0);
  if (realisation <= previsionnel + 0.009) return null;
  const devise = opts.devise === "USD" ? "USD" : "CDF";
  const budget = previsionnel.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const realise = realisation.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `Dépassement de la ligne ${opts.code} — ${opts.libelle} : réalisé ${devise} ${realise} pour un budget ${devise} ${budget}. La pièce reste enregistrée.`;
}
