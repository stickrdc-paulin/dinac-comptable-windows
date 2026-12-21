/** Affichage liste « Dernières écritures » — dates, contrepassation, montants natifs. */

export function formatDateListe(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || "");
}

export function estEcritureContrepassation(
  libelle: string | null | undefined,
  piece?: string | null
): boolean {
  const l = String(libelle || "");
  const p = String(piece || "");
  return (
    /contrepass/i.test(l) ||
    /^annulation\b/i.test(l) ||
    /^CP[-_]/i.test(p) ||
    /[-_]CP$/i.test(p)
  );
}

/** Badge seulement si le libellé ne dit déjà pas contrepassation / annulation. */
export function afficherBadgeContrepassation(
  libelle: string | null | undefined,
  piece?: string | null
): boolean {
  if (!estEcritureContrepassation(libelle, piece)) return false;
  const l = String(libelle || "");
  return !(/contrepass/i.test(l) || /^annulation\b/i.test(l));
}

export type TotauxDeviseListe = {
  debitCdf: number;
  creditCdf: number;
  debitUsd: number;
  creditUsd: number;
};

export function totauxListeDepuisRow(row: {
  debit_cdf?: string | number | null;
  credit_cdf?: string | number | null;
  debit_usd?: string | number | null;
  credit_usd?: string | number | null;
  total_debit?: string | number | null;
  total_credit?: string | number | null;
  devise?: string | null;
}): TotauxDeviseListe {
  const hasSplit =
    row.debit_cdf != null ||
    row.credit_cdf != null ||
    row.debit_usd != null ||
    row.credit_usd != null;
  if (hasSplit) {
    return {
      debitCdf: Number(row.debit_cdf || 0),
      creditCdf: Number(row.credit_cdf || 0),
      debitUsd: Number(row.debit_usd || 0),
      creditUsd: Number(row.credit_usd || 0),
    };
  }
  const usd = String(row.devise || "").toUpperCase() === "USD";
  return {
    debitCdf: usd ? 0 : Number(row.total_debit || 0),
    creditCdf: usd ? 0 : Number(row.total_credit || 0),
    debitUsd: usd ? Number(row.total_debit || 0) : 0,
    creditUsd: usd ? Number(row.total_credit || 0) : 0,
  };
}

export function listeMixteDevises(t: TotauxDeviseListe): boolean {
  const cdf = t.debitCdf !== 0 || t.creditCdf !== 0;
  const usd = t.debitUsd !== 0 || t.creditUsd !== 0;
  return cdf && usd;
}

export function listeUsdSeul(t: TotauxDeviseListe): boolean {
  const cdf = t.debitCdf !== 0 || t.creditCdf !== 0;
  const usd = t.debitUsd !== 0 || t.creditUsd !== 0;
  return usd && !cdf;
}

export const CLES_TRI_LISTE = [
  "date",
  "journal",
  "numero",
  "libelle",
  "projet",
  "piece",
  "debit",
  "credit",
  "saisi_par",
] as const;

export type CleTriListe = (typeof CLES_TRI_LISTE)[number];
export type SensTriListe = "asc" | "desc";

export type TriListeEcritures = {
  cle: CleTriListe;
  sens: SensTriListe;
};

/** Date de pièce la plus récente d’abord ; à date égale, saisie la plus récente. */
export const TRI_LISTE_DEFAUT: TriListeEcritures = {
  cle: "date",
  sens: "desc",
};

export type LigneTriListe = {
  id?: string;
  numero: number;
  date_ecriture: string;
  cree_le?: string | null;
  piece: string | null;
  piece_jointe_nom?: string | null;
  libelle: string;
  journal: string;
  saisi_par: string;
  axe_projet: string | null;
  total_debit?: string | number | null;
  total_credit?: string | number | null;
  debit_cdf?: string | number | null;
  credit_cdf?: string | number | null;
  debit_usd?: string | number | null;
  credit_usd?: string | number | null;
  devise?: string | null;
};

function texteTri(valeur: string | null | undefined): string {
  return String(valeur || "")
    .trim()
    .toLocaleLowerCase("fr");
}

function comparerTexte(a: string, b: string): number {
  return a.localeCompare(b, "fr", { sensitivity: "base", numeric: true });
}

function comparerNombre(a: number, b: number): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function montantsTri(
  row: LigneTriListe,
  sens: "debit" | "credit"
): { cdf: number; usd: number } {
  const t = totauxListeDepuisRow(row);
  return sens === "debit"
    ? { cdf: t.debitCdf, usd: t.debitUsd }
    : { cdf: t.creditCdf, usd: t.creditUsd };
}

/** USD seul, puis pièces mixtes, puis CDF seul. Jamais 1 000 USD comparé à 2 300 CDF. */
function rangGroupeMontant(m: { cdf: number; usd: number }): number {
  const cdf = m.cdf !== 0;
  const usd = m.usd !== 0;
  if (cdf && usd) return 1;
  if (usd) return 0;
  return 2;
}

function comparerMontantsListe(
  a: { cdf: number; usd: number },
  b: { cdf: number; usd: number }
): number {
  const ga = rangGroupeMontant(a);
  const gb = rangGroupeMontant(b);
  if (ga !== gb) return ga < gb ? -1 : 1;
  if (ga === 0) return comparerNombre(a.usd, b.usd);
  const usd = comparerNombre(a.usd, b.usd);
  return usd !== 0 ? usd : comparerNombre(a.cdf, b.cdf);
}

function comparerCle(a: LigneTriListe, b: LigneTriListe, cle: CleTriListe): number {
  switch (cle) {
    case "date":
      return comparerTexte(String(a.date_ecriture || ""), String(b.date_ecriture || ""));
    case "journal":
      return comparerTexte(texteTri(a.journal), texteTri(b.journal));
    case "numero":
      return comparerNombre(Number(a.numero || 0), Number(b.numero || 0));
    case "libelle":
      return comparerTexte(texteTri(a.libelle), texteTri(b.libelle));
    case "projet":
      return comparerTexte(texteTri(a.axe_projet), texteTri(b.axe_projet));
    case "piece":
      return comparerTexte(
        texteTri(a.piece_jointe_nom || a.piece),
        texteTri(b.piece_jointe_nom || b.piece)
      );
    case "debit":
      return comparerMontantsListe(montantsTri(a, "debit"), montantsTri(b, "debit"));
    case "credit":
      return comparerMontantsListe(
        montantsTri(a, "credit"),
        montantsTri(b, "credit")
      );
    case "saisi_par":
      return comparerTexte(texteTri(a.saisi_par), texteTri(b.saisi_par));
    default: {
      const _jamais: never = cle;
      return _jamais;
    }
  }
}

function comparerSaisie(a: LigneTriListe, b: LigneTriListe): number {
  return comparerTexte(String(a.cree_le || ""), String(b.cree_le || ""));
}

/** Compare deux lignes selon le tri choisi. */
export function comparerEcrituresListe(
  a: LigneTriListe,
  b: LigneTriListe,
  tri: TriListeEcritures = TRI_LISTE_DEFAUT
): number {
  const dir = tri.sens === "asc" ? 1 : -1;
  const primaire = comparerCle(a, b, tri.cle);
  if (primaire !== 0) return primaire * dir;

  if (tri.cle === "date") {
    const saisie = comparerSaisie(a, b);
    if (saisie !== 0) return saisie * dir;
  } else {
    const date = comparerCle(a, b, "date");
    if (date !== 0) return -date;
    const saisie = comparerSaisie(a, b);
    if (saisie !== 0) return -saisie;
  }

  const numero = comparerNombre(Number(a.numero || 0), Number(b.numero || 0));
  if (numero !== 0) return -numero;
  return comparerTexte(String(a.id || ""), String(b.id || ""));
}

export function trierEcrituresListe<T extends LigneTriListe>(
  lignes: T[],
  tri: TriListeEcritures = TRI_LISTE_DEFAUT
): T[] {
  return [...lignes].sort((a, b) => comparerEcrituresListe(a, b, tri));
}

/** Clic sur un en-tête : inverse le sens, ou passe à cette colonne. */
export function prochainTriListe(
  actuel: TriListeEcritures,
  cle: CleTriListe
): TriListeEcritures {
  if (actuel.cle === cle) {
    return { cle, sens: actuel.sens === "desc" ? "asc" : "desc" };
  }
  switch (cle) {
    case "date":
    case "numero":
    case "debit":
    case "credit":
      return { cle, sens: "desc" };
    case "journal":
    case "libelle":
    case "projet":
    case "piece":
    case "saisi_par":
      return { cle, sens: "asc" };
    default: {
      const _jamais: never = cle;
      return _jamais;
    }
  }
}

export function indicateurTriListe(
  tri: TriListeEcritures,
  cle: CleTriListe
): string {
  if (tri.cle !== cle) return "";
  return tri.sens === "desc" ? " ▼" : " ▲";
}

export function ariaSortTriListe(
  tri: TriListeEcritures,
  cle: CleTriListe
): "ascending" | "descending" | "none" {
  if (tri.cle !== cle) return "none";
  return tri.sens === "asc" ? "ascending" : "descending";
}
