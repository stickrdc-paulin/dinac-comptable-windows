/**
 * Rattachement des pièces déjà saisies : une ligne du budget du projet,
 * d’après les comptes déjà comptabilisés.
 * Si aucune ligne ne correspond, la ligne manquante est créée à 0,00
 * dans le budget de ce projet, puis la pièce est rattachée.
 * Montants, devises, comptes et libellés des écritures restent inchangés.
 */

import {
  harmoniserPrefixeBudget,
  typeLigneDepuisCompte,
} from "./budget-saisie-regles";

export type LigneBudgetRattachement = {
  id: string;
  code: string;
  compte_prefixe: string;
  axe_projet_id: string | null;
  actif?: boolean;
};

export type MouvementPiece = {
  compte: string;
  debit: number;
  credit: number;
};

export type ChoixLigneBudget =
  | { ok: true; ligneId: string; code: string }
  | { ok: false; raison: string };

export type LigneBudgetACreer = {
  code: string;
  libelle: string;
  comptePrefixe: string;
  montantPrevisionnel: 0;
};

const LIBELLES_PREFIXE: Record<string, string> = {
  "164": "Emprunts et fonds assimilés (164)",
  "16500": "Fonds reçus (16500)",
  "401": "Fournisseurs (401)",
  "467": "Comptes d’attente (467)",
  "5": "Mouvements de trésorerie",
  "701": "Ressources reçues (701)",
  "751": "Autres produits (751)",
};

export function estCompteTresorerie(numero: string): boolean {
  return String(numero || "").trim().startsWith("5");
}

/** Préfixe de la ligne à créer pour un compte déjà comptabilisé. */
export function prefixeLignePourCompte(numero: string): string {
  const n = String(numero || "").trim();
  if (!n) return "";
  if (n.length <= 5) return n;
  return n.slice(0, 3);
}

export function libelleLignePourPrefixe(prefixe: string): string {
  const p = String(prefixe || "").trim();
  return LIBELLES_PREFIXE[p] || `Compte ${p}`;
}

function comptesRetenus(comptes: string[]): string[] {
  const propres = comptes.map((c) => String(c || "").trim()).filter(Boolean);
  const horsTresorerie = propres.filter((c) => !estCompteTresorerie(c));
  return horsTresorerie.length ? horsTresorerie : propres;
}

function prefixeLePlusLong(
  numero: string,
  lignes: LigneBudgetRattachement[]
): LigneBudgetRattachement | null {
  let meilleure: LigneBudgetRattachement | null = null;
  for (const ligne of lignes) {
    const pref = String(ligne.compte_prefixe || "").trim();
    if (!pref || !numero.startsWith(pref)) continue;
    if (
      !meilleure ||
      pref.length > String(meilleure.compte_prefixe || "").trim().length
    ) {
      meilleure = ligne;
    }
  }
  return meilleure;
}

function mouvementDuCompte(
  compte: string,
  mouvements: MouvementPiece[] | undefined
): { debit: number; credit: number } {
  let debit = 0;
  let credit = 0;
  for (const m of mouvements || []) {
    if (String(m.compte || "").trim() !== compte) continue;
    debit += Number(m.debit || 0);
    credit += Number(m.credit || 0);
  }
  return { debit, credit };
}

export function choisirLigneBudgetPourPiece(opts: {
  projetId: string | null | undefined;
  comptes: string[];
  lignesBudget: LigneBudgetRattachement[];
  mouvements?: MouvementPiece[];
}): ChoixLigneBudget {
  const projetId = String(opts.projetId || "").trim();
  if (!projetId) {
    return { ok: false, raison: "La pièce n’a pas de projet unique." };
  }
  const lignesProjet = opts.lignesBudget.filter(
    (l) => l.actif !== false && String(l.axe_projet_id || "") === projetId
  );
  if (!lignesProjet.length) {
    return {
      ok: false,
      raison: "Le projet n’a aucune ligne budgétaire déjà définie.",
    };
  }
  const retenus = comptesRetenus(opts.comptes);
  const parLigne = new Map<
    string,
    { ligne: LigneBudgetRattachement; montant: number; credit: number; prefixe: number }
  >();
  for (const numero of retenus) {
    const ligne = prefixeLePlusLong(numero, lignesProjet);
    if (!ligne) continue;
    const mvt = mouvementDuCompte(numero, opts.mouvements);
    const courant = parLigne.get(ligne.id) || {
      ligne,
      montant: 0,
      credit: 0,
      prefixe: String(ligne.compte_prefixe || "").trim().length,
    };
    courant.montant += Math.abs(mvt.debit) + Math.abs(mvt.credit);
    courant.credit += mvt.credit;
    parLigne.set(ligne.id, courant);
  }
  if (parLigne.size === 0) {
    return {
      ok: false,
      raison:
        "Aucun compte de la pièce ne correspond encore à une ligne du budget du projet.",
    };
  }
  const classees = [...parLigne.values()].sort((a, b) => {
    if (b.montant !== a.montant) return b.montant - a.montant;
    if (b.credit !== a.credit) return b.credit - a.credit;
    if (b.prefixe !== a.prefixe) return b.prefixe - a.prefixe;
    return a.ligne.code.localeCompare(b.ligne.code);
  });
  const unique = classees[0].ligne;
  return { ok: true, ligneId: unique.id, code: unique.code };
}

/**
 * Lignes à 0,00 à créer pour qu’une pièce déjà saisie ait une ligne
 * dans le budget de son projet. N’invente pas de montant prévu.
 */
export function lignesBudgetManquantesPourPiece(opts: {
  projetId: string | null | undefined;
  comptes: string[];
  lignesBudget: LigneBudgetRattachement[];
}): LigneBudgetACreer[] {
  const projetId = String(opts.projetId || "").trim();
  if (!projetId) return [];
  const lignesProjet = opts.lignesBudget.filter(
    (l) => l.actif !== false && String(l.axe_projet_id || "") === projetId
  );
  const retenus = comptesRetenus(opts.comptes);
  if (!retenus.length) return [];
  const tresorerieSeule = retenus.every((c) => estCompteTresorerie(c));
  const manquantes: LigneBudgetACreer[] = [];
  const vus = new Set<string>();

  const proposer = (prefixe: string) => {
    if (!prefixe || vus.has(prefixe)) return;
    vus.add(prefixe);
    manquantes.push({
      code: prefixe.toUpperCase().slice(0, 12),
      libelle: libelleLignePourPrefixe(prefixe),
      comptePrefixe: prefixe,
      montantPrevisionnel: 0,
    });
  };

  if (tresorerieSeule) {
    // La classe 5 n’est ni une ressource ni une dépense : pas de ligne budget.
    return manquantes;
  }

  for (const compte of retenus) {
    if (prefixeLePlusLong(compte, lignesProjet)) continue;
    const prefixe = harmoniserPrefixeBudget(prefixeLignePourCompte(compte));
    if (!typeLigneDepuisCompte(prefixe)) continue;
    proposer(prefixe);
  }
  return manquantes;
}
