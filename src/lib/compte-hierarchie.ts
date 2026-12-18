/**
 * Hiérarchie / devises comptes DINAC.
 *
 * Modèle Stick : trésorerie cl.5 = **un numéro → deux soldes** (CDF + USD)
 * portés par les lignes d’écriture. Pas de sous-comptes / numéros séparés.
 * (Un parent structurel sans saisie peut exister pour d’autres regroupements.)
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
 * Compte trésorerie à soldes multi-devises (même numéro).
 * devise NULL + saisie autorisée, ou classe 5 (caisse / banque / MM).
 */
export function isCompteTresoMultiDevise(c: {
  devise?: string | null;
  autorise_saisie?: boolean | null;
  classe?: number | null;
  numero?: string | null;
}): boolean {
  if (c.autorise_saisie === false) return false;
  const d = c.devise;
  if (d == null || String(d).trim() === "") return true;
  const classe = Number(c.classe);
  if (classe === 5) return true;
  const n = String(c.numero || "");
  return /^(52|53|54|55|57|58)/.test(n);
}

/** Compte feuille mono-devise (hors trésorerie multi). */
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
