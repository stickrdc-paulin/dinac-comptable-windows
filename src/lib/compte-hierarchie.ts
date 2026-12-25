/**
 * Hiérarchie / devises comptes DINAC.
 *
 * Modèle Stick : **un numéro → CDF et USD**. La devise de la ligne / de la
 * pièce décide. Pas de sous-comptes séparés. Un parent structurel sans saisie
 * peut exister pour d’autres regroupements.
 * La trésorerie (cl. 5) reste le seul lieu du change.
 */
import { normalizeDevise, type DeviseCode } from "./currency";

export type CompteRow = {
  id: string;
  numero: string;
  libelle: string;
  classe: number;
  type_compte: string;
  sens_solde: string;
  actif: boolean;
  autorise_saisie: boolean;
  devise: string | null;
  parent_id: string | null;
};

/** Parent de regroupement structurel : pas de devise, pas de saisie. */
export function isCompteParent(c: {
  devise?: string | null;
  autorise_saisie?: boolean | null;
  parent_id?: string | null;
}): boolean {
  const d = c.devise;
  return (
    (d == null || String(d).trim() === "") &&
    c.autorise_saisie === false &&
    (c.parent_id == null || c.parent_id === "")
  );
}

/**
 * Compte de trésorerie (change / règlement). Tous les comptes saisissables
 * portent CDF et USD ; seuls caisse / banque / MM sont de la trésorerie.
 */
export function isCompteTresoMultiDevise(c: {
  devise?: string | null;
  autorise_saisie?: boolean | null;
  classe?: number | null;
  numero?: string | null;
}): boolean {
  if (c.autorise_saisie === false) return false;
  const classe = Number(c.classe);
  if (classe === 5) return true;
  const n = String(c.numero || "");
  return /^(52|53|54|55|57|58)/.test(n);
}

/** Compte saisissable : un numéro, soldes CDF et USD portés par les lignes. */
export function isCompteSaisieBiDevise(c: {
  autorise_saisie?: boolean | null;
}): boolean {
  return c.autorise_saisie !== false;
}

/** Compte feuille mono-devise (conservé pour l’ancien modèle sous-comptes). */
export function isCompteFeuille(c: {
  devise?: string | null;
  autorise_saisie?: boolean | null;
  classe?: number | null;
  numero?: string | null;
}): boolean {
  if (c.autorise_saisie === false) return false;
  if (isCompteTresoMultiDevise(c) && (c.devise == null || String(c.devise).trim() === "")) {
    return false;
  }
  const d = String(c.devise || "").toUpperCase();
  return d === "CDF" || d === "USD";
}

export function numerosSousComptesSuggeres(numeroParent: string): {
  cdf: string;
  usd: string;
} {
  const base = String(numeroParent || "").trim();
  if (!base) return { cdf: "", usd: "" };
  if (/00$/.test(base) && base.length >= 3) {
    const stem = base.slice(0, -2);
    return { cdf: `${stem}01`, usd: `${stem}02` };
  }
  return { cdf: `${base}01`, usd: `${base}02` };
}

/** Libellé devise compte : MULTI = 2 soldes ou parent. */
export function libelleDeviseCompte(devise: string | null | undefined): string {
  if (devise == null || String(devise).trim() === "") return "MULTI";
  return normalizeDevise(devise);
}

/** Affichage plan : un numéro saisissable porte USD et CDF. */
export function libelleDevisesCompte(c: {
  devise?: string | null;
  autorise_saisie?: boolean | null;
}): string {
  if (c.autorise_saisie === false) return "Regroupement";
  return "USD + CDF";
}

/** Libellé de choix : nom officiel, puis numéro, sans coller une devise au compte. */
export function libelleCompteChoix(c: {
  numero: string;
  libelle: string;
}): string {
  const libelle = String(c.libelle || "").trim();
  const numero = String(c.numero || "").trim();
  if (!libelle) return numero;
  if (!numero) return libelle;
  return `${libelle} — ${numero}`;
}

/** Devise effective d’une ligne (priorité ligne, sinon compte, défaut CDF). */
export function deviseLigneEffective(
  ligneDevise: unknown,
  compte: { devise?: string | null; classe?: number | null; numero?: string | null }
): DeviseCode {
  if (ligneDevise != null && String(ligneDevise).trim() !== "") {
    return normalizeDevise(ligneDevise);
  }
  if (compte.devise != null && String(compte.devise).trim() !== "") {
    return normalizeDevise(compte.devise);
  }
  return "CDF";
}

export type { DeviseCode };
