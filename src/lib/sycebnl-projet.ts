/**
 * SYCEBNL officiel — projets de développement (Acte uniforme + guide App. 8 / 21 / 22).
 * Encaissement bailleur : D 52 / C 162–462 ; à l’emploi : D 462 / C 702.
 */

export const COMPTE_FONDS_INVEST = "162000";
export const COMPTE_FONDS_NON_CONSOMMES = "165000";
export const COMPTE_FONDS_ADMIN = "462000";
export const COMPTE_QUOTE_PART_ADMIN = "702000";
/** Legacy Stick (avant alignement officiel) — migrer vers 162/462. */
export const COMPTE_SUBVENTION_LEGACY = "701000";
export const COMPTE_AUTRES_RESSOURCES_LEGACY = "751000";

/** Ratio investissement / administration si le bailleur ne précise pas (App. 8 ex.). */
export const RATIO_INVEST_DEFAUT = 0.8;

export type CompteProjetSeed = {
  numero: string;
  libelle: string;
  classe: number;
  type_compte: string;
  sens_solde: string;
};

export const COMPTES_PROJET_OFFICIELS: CompteProjetSeed[] = [
  {
    numero: COMPTE_FONDS_INVEST,
    libelle: "Fonds affectés aux investissements du projet de développement - bailleurs de fonds",
    classe: 1,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: COMPTE_FONDS_NON_CONSOMMES,
    libelle: "Fonds affectés à un projet spécifique",
    classe: 1,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: "163000",
    libelle: "Fonds affectés aux investissements du projet de développement - l’Etat",
    classe: 1,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: "164000",
    libelle: "Fonds affectés aux investissements des autres organismes de financement assimilés",
    classe: 1,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: COMPTE_FONDS_ADMIN,
    libelle: "Bailleurs - projet de développement, Fonds d’administration",
    classe: 4,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: "463000",
    libelle: "Etat - projet de développement, Fonds d’administration",
    classe: 4,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: "464000",
    libelle: "Autres tiers ou organismes de financement assimilés - projet de développement, Fonds d’administration",
    classe: 4,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: COMPTE_QUOTE_PART_ADMIN,
    libelle: "Quote-part de fonds d’administration transférés",
    classe: 7,
    type_compte: "produit",
    sens_solde: "crediteur",
  },
  {
    numero: "707000",
    libelle: "Produits accessoires / autres ressources",
    classe: 7,
    type_compte: "produit",
    sens_solde: "crediteur",
  },
];

/** Préfixes App. 21 — ressources (mouvements crédit). 101/165 = fonds reçus projet. */
export function isPrefixeRessourceEmploisRessources(numero: string): boolean {
  const n = String(numero || "");
  if (/^702/.test(n)) return false;
  return /^(101|161|162|163|164|165|462|463|464|707)/.test(n);
}

/** Nature ressource pour libellé App. 21 (FA/FB/FC/FD). */
export function natureRessourceApp21(numero: string): string {
  const n = String(numero || "");
  if (/^101/.test(n)) return "fonds propres (101) — fonds reçus";
  if (/^165/.test(n)) return "fonds affectés / non consommés (165) — fonds reçus";
  if (/^(161|162|462)/.test(n)) return "fonds bailleurs (161/162/462)";
  if (/^(163|463)/.test(n)) return "fonds contrepartie État (163/463)";
  if (/^(164|464|707)/.test(n)) return "autres fonds (164/464/707)";
  if (/^(701|751)/.test(n)) return "legacy Stick 701/751 (à migrer)";
  return "ressource";
}

/** Emplois App. 21 — immobilisations (cl. 2) et charges (cl. 6 hors 68/69). */
export function isChargeFonctionnementEmploi(numero: string): boolean {
  const n = String(numero || "");
  if (/^68/.test(n) || /^69/.test(n)) return false;
  return /^6/.test(n);
}

export function splitEncaissementBailleur(
  montant: number,
  ratioInvest: number = RATIO_INVEST_DEFAUT
): { invest: number; admin: number } {
  const m = Math.round(Number(montant || 0) * 100) / 100;
  const r = Math.min(1, Math.max(0, Number(ratioInvest)));
  const invest = Math.round(m * r * 100) / 100;
  const admin = Math.round((m - invest) * 100) / 100;
  return { invest, admin };
}
