/**
 * Deux lignes de ressources par projet et par exercice :
 * fonds reçus du bailleur, et ressources propres de l’organisation.
 * Les autres lignes sont des dépenses. Les montants déjà saisis restent
 * sur leur ligne. Aucune conversion USD / CDF.
 */

export const CODE_RESSOURCE_BAILLEUR = "RBAIL";
export const CODE_RESSOURCE_PROPRE = "RPROP";
export const LIBELLE_RESSOURCE_BAILLEUR = "Ressources reçues du bailleur";
export const LIBELLE_RESSOURCE_PROPRE =
  "Ressources propres de l’organisation";
/** Fonds bailleur du plan SYCEBNL projet. */
export const PREFIXE_RESSOURCE_BAILLEUR = "462";
/** Fonds propres du projet. */
export const PREFIXE_RESSOURCE_PROPRE = "101";

export type RoleRessourceBudget = "bailleur" | "propre";

export type LigneBudgetDeuxRessources = {
  id: string;
  code: string;
  libelle: string;
  compte_prefixe: string;
  type_ligne?: string | null;
  montant_previsionnel: number;
  montant_previsionnel_usd: number;
  axe_projet_id?: string | null;
  axe_fonds_id?: string | null;
  axe_bailleur_id?: string | null;
  actif?: boolean;
};

function normaliser(valeur: string): string {
  return String(valeur || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function roleRessourceBudget(ligne: {
  code?: string | null;
  libelle?: string | null;
}): RoleRessourceBudget | null {
  const code = String(ligne.code || "")
    .trim()
    .toUpperCase();
  if (code === CODE_RESSOURCE_BAILLEUR) return "bailleur";
  if (code === CODE_RESSOURCE_PROPRE) return "propre";
  const libelle = normaliser(ligne.libelle || "");
  if (libelle === normaliser(LIBELLE_RESSOURCE_BAILLEUR)) {
    return "bailleur";
  }
  if (libelle === normaliser(LIBELLE_RESSOURCE_PROPRE)) {
    return "propre";
  }
  return null;
}

export function estLigneRessourceBailleur(ligne: {
  code?: string | null;
  libelle?: string | null;
}): boolean {
  return roleRessourceBudget(ligne) === "bailleur";
}

export function estLigneRessourcePropre(ligne: {
  code?: string | null;
  libelle?: string | null;
}): boolean {
  return roleRessourceBudget(ligne) === "propre";
}

/** Ligne proposée à la porte Entrée : uniquement les deux ressources du projet. */
export function estLigneRessourceEntree(ligne: {
  code?: string | null;
  libelle?: string | null;
  type_ligne?: string | null;
  typeLigne?: string | null;
}): boolean {
  const role = roleRessourceBudget(ligne);
  if (!role) return false;
  const type = String(ligne.type_ligne || ligne.typeLigne || "")
    .trim()
    .toLowerCase();
  return type === "" || type === "ressource";
}

function typeConnu(ligne: LigneBudgetDeuxRessources): string {
  return String(ligne.type_ligne || "")
    .trim()
    .toLowerCase();
}

export type PlanDeuxRessources = {
  bailleur: LigneBudgetDeuxRessources | null;
  propre: LigneBudgetDeuxRessources | null;
  creerBailleur: boolean;
  creerPropre: boolean;
  passerEnDepense: LigneBudgetDeuxRessources[];
};

function ligneCanonique(
  lignes: LigneBudgetDeuxRessources[],
  role: RoleRessourceBudget
): LigneBudgetDeuxRessources | null {
  return (
    lignes.find(
      (ligne) => ligne.actif !== false && roleRessourceBudget(ligne) === role
    ) || null
  );
}

/**
 * Les deux lignes de ressources s’ajoutent si elles manquent.
 * Toute autre ligne encore Ressource, ou sans type, devient une dépense.
 * Les montants restent sur leur ligne.
 */
export function planDeuxRessources(
  lignes: LigneBudgetDeuxRessources[]
): PlanDeuxRessources {
  const bailleur = ligneCanonique(lignes, "bailleur");
  const propre = ligneCanonique(lignes, "propre");
  const garder = new Set(
    [bailleur?.id, propre?.id].filter((id): id is string => Boolean(id))
  );
  const passerEnDepense = lignes.filter((ligne) => {
    if (garder.has(ligne.id)) return false;
    if (ligne.actif === false) return false;
    return typeConnu(ligne) !== "depense";
  });
  return {
    bailleur,
    propre,
    creerBailleur: !bailleur,
    creerPropre: !propre,
    passerEnDepense,
  };
}

export function messageRessourceRefusee(): string {
  return "Chaque projet n’a que deux lignes de ressources : les fonds reçus du bailleur, et les ressources propres de l’organisation. Les autres lignes sont des dépenses.";
}
