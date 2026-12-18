/**
 * Hiérarchie plan comptable bi-devises (PCU / SYCEBNL) — helpers purs (OK client).
 * parent sans devise (pas de saisie) + sous-comptes CDF et USD (soldes séparés).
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

/** Parent de regroupement : pas de devise, pas de saisie directe. */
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

/** Compte feuille saisissable (une seule devise). */
export function isCompteFeuille(c: {
  devise?: string | null;
  autorise_saisie?: boolean | null;
}): boolean {
  const d = String(c.devise || "").toUpperCase();
  return (d === "CDF" || d === "USD") && c.autorise_saisie !== false;
}

/**
 * Numéros suggérés pour sous-comptes CDF / USD.
 * Si le parent se termine par 00 → …01 / …02 ; sinon suffixe 01 / 02.
 */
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

/** Libellé d’affichage devise (parent = MULTI). */
export function libelleDeviseCompte(devise: string | null | undefined): string {
  if (devise == null || String(devise).trim() === "") return "MULTI";
  return normalizeDevise(devise);
}

export type { DeviseCode };
