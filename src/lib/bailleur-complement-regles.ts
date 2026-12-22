/**
 * Part des bailleurs d’un projet.
 * Chaque bailleur, sauf le dernier, a un montant saisi à la main.
 * Seul le dernier reçoit le reste, pour que la somme fasse le total
 * des lignes Ressource actives du projet, dans la même devise.
 * Aucune conversion USD↔CDF. Aucun autre montant n’est écrit tout seul.
 */

import { roundMoney } from "./currency";
import { estLigneRessourceBudget } from "./budget-saisie-regles";

export type DevisePart = "USD" | "CDF";

export type LigneRessourceTotal = {
  id?: string;
  actif?: boolean;
  axe_projet_id?: string | null;
  type_ligne?: string | null;
  typeLigne?: string | null;
  compte_prefixe?: string | null;
  comptePrefixe?: string | null;
  montant_previsionnel?: number | null;
  montant_previsionnel_usd?: number | null;
};

export type ComplementDernier =
  | { statut: "pas_plusieurs" }
  | { statut: "total_nul"; total: 0 }
  | {
      statut: "depasse";
      total: number;
      sommeSaisie: number;
      ecart: number;
    }
  | {
      statut: "complete";
      total: number;
      sommeSaisie: number;
      montantDernier: number;
      pourcentageDernier: number;
    };

function montantDevise(ligne: LigneRessourceTotal, devise: DevisePart): number {
  if (devise === "USD") return roundMoney(Number(ligne.montant_previsionnel_usd || 0));
  return roundMoney(Number(ligne.montant_previsionnel || 0));
}

/** Total des lignes Ressource actives du projet, dans une seule devise. */
export function totalRessourceProjet(
  lignes: LigneRessourceTotal[],
  projetId: string,
  devise: DevisePart,
  edition?: { id: string; montantUsd: number; montantCdf: number } | null
): number {
  const projet = String(projetId || "").trim();
  if (!projet) return 0;
  let total = 0;
  for (const ligne of lignes) {
    if (ligne.actif === false) continue;
    if (String(ligne.axe_projet_id || "") !== projet) continue;
    if (!estLigneRessourceBudget(ligne)) continue;
    if (edition && ligne.id === edition.id) {
      total += devise === "USD" ? edition.montantUsd : edition.montantCdf;
      continue;
    }
    total += montantDevise(ligne, devise);
  }
  return roundMoney(total);
}

export function pourcentageDuTotal(montant: number, total: number): number | null {
  const t = roundMoney(total);
  if (t === 0) return null;
  return roundMoney((roundMoney(montant) / t) * 100);
}

/**
 * Reste du dernier bailleur.
 * Les montants déjà saisis sont ceux des bailleurs avant le dernier.
 * Total 0 : pas de reste, pas de pourcentage.
 * Somme au-dessus du total : pas de montant négatif, l’écart est rendu.
 */
export function complementDernierBailleur(opts: {
  nombreBailleurs: number;
  totalRessource: number;
  montantsSaufDernier: number[];
}): ComplementDernier {
  if (opts.nombreBailleurs < 2) return { statut: "pas_plusieurs" };
  const total = roundMoney(opts.totalRessource);
  if (total === 0) return { statut: "total_nul", total: 0 };
  const attendus = opts.nombreBailleurs - 1;
  const montants = opts.montantsSaufDernier.slice(0, attendus).map((n) => roundMoney(n));
  while (montants.length < attendus) montants.push(0);
  const sommeSaisie = roundMoney(montants.reduce((s, n) => s + n, 0));
  if (sommeSaisie > total) {
    return {
      statut: "depasse",
      total,
      sommeSaisie,
      ecart: roundMoney(sommeSaisie - total),
    };
  }
  const montantDernier = roundMoney(total - sommeSaisie);
  return {
    statut: "complete",
    total,
    sommeSaisie,
    montantDernier,
    pourcentageDernier: pourcentageDuTotal(montantDernier, total) ?? 0,
  };
}

export function formatPourcentage(n: number): string {
  return `${roundMoney(n).toFixed(2).replace(".", ",")} %`;
}
