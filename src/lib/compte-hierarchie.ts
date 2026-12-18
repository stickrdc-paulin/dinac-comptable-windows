/**
 * Hiérarchie plan comptable bi-devises (PCU / SYCEBNL) :
 * parent sans devise (pas de saisie) + sous-comptes CDF et USD (soldes séparés).
 */
import { query } from "./db";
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

export async function numeroLibre(
  candidat: string,
  exceptIds: string[] = []
): Promise<string> {
  let n = candidat;
  for (let i = 0; i < 50; i++) {
    const res = await query<{ id: string }>(
      `SELECT id FROM comptes WHERE numero = $1 LIMIT 1`,
      [n]
    );
    const hit = res.rows[0];
    if (!hit || exceptIds.includes(hit.id)) return n;
    n = `${candidat}_${i + 1}`;
  }
  throw new Error("NUMERO_SOUS_COMPTE_OCCUPE");
}

export async function listerSousComptes(
  parentId: string
): Promise<CompteRow[]> {
  const res = await query<CompteRow>(
    `SELECT id, numero, libelle, classe, type_compte, sens_solde, actif,
            COALESCE(autorise_saisie, TRUE) AS autorise_saisie,
            devise, parent_id
     FROM comptes
     WHERE parent_id = $1
     ORDER BY devise NULLS LAST, numero`,
    [parentId]
  );
  return res.rows;
}

/**
 * Résout un compte (parent ou feuille) vers la feuille de la devise demandée.
 * - Feuille déjà dans la bonne devise → inchangé
 * - Feuille mauvaise devise mais même parent → frère de la bonne devise
 * - Parent → sous-compte de la devise
 */
export async function resolveComptePourDevise(
  compteId: string,
  deviseDemandee: DeviseCode | string
): Promise<CompteRow> {
  const devise = normalizeDevise(deviseDemandee);
  const res = await query<CompteRow>(
    `SELECT id, numero, libelle, classe, type_compte, sens_solde, actif,
            COALESCE(autorise_saisie, TRUE) AS autorise_saisie,
            devise, parent_id
     FROM comptes WHERE id = $1`,
    [compteId]
  );
  const c = res.rows[0];
  if (!c || !c.actif) throw new Error("COMPTE_INCONNU");

  if (isCompteFeuille(c) && normalizeDevise(c.devise) === devise) {
    return c;
  }

  const parentId = isCompteParent(c)
    ? c.id
    : c.parent_id
      ? c.parent_id
      : null;

  if (!parentId) {
    if (isCompteFeuille(c) && normalizeDevise(c.devise) !== devise) {
      throw new Error(`DEVISE_COMPTE_INCOMPATIBLE:${c.numero}:${c.devise}:${devise}`);
    }
    throw new Error(`COMPTE_PARENT_SANS_SOUS:${c.numero}:${devise}`);
  }

  const enfants = await listerSousComptes(parentId);
  const match = enfants.find(
    (e) =>
      e.actif &&
      isCompteFeuille(e) &&
      normalizeDevise(e.devise) === devise
  );
  if (!match) {
    throw new Error(`SOUS_COMPTE_DEVISE_MANQUANT:${parentId}:${devise}`);
  }
  return match;
}

/** Libellé d’affichage devise (parent = MULTI). */
export function libelleDeviseCompte(devise: string | null | undefined): string {
  if (devise == null || String(devise).trim() === "") return "MULTI";
  return normalizeDevise(devise);
}
