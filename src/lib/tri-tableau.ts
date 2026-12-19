/** Tri des tableaux web : un clic sur l’en-tête, un second clic inverse l’ordre. */

export type SensTri = "asc" | "desc";
export type GenreTri = "texte" | "nombre" | "date";

export type TriTableau<K extends string = string> = {
  cle: K;
  sens: SensTri;
};

/** Montant natif d’une devise : CDF et USD ne se comparent jamais comme la même unité. */
export type MontantDeviseTri = {
  montant: number;
  devise: string;
};

export type ValeurTri =
  | string
  | number
  | boolean
  | MontantDeviseTri
  | null
  | undefined;

export function montantDeviseTri(
  montant: number | string | null | undefined,
  devise?: string | null
): MontantDeviseTri {
  const n = Number(montant || 0);
  return {
    montant: Number.isFinite(n) ? n : 0,
    devise: String(devise || "CDF").toUpperCase() === "USD" ? "USD" : "CDF",
  };
}

export function estMontantDeviseTri(valeur: ValeurTri): valeur is MontantDeviseTri {
  return (
    typeof valeur === "object" &&
    valeur != null &&
    "montant" in valeur &&
    "devise" in valeur
  );
}

export function sensPremierTri(genre: GenreTri): SensTri {
  switch (genre) {
    case "texte":
      return "asc";
    case "nombre":
    case "date":
      return "desc";
    default: {
      const _jamais: never = genre;
      return _jamais;
    }
  }
}

export function prochainTriTableau<K extends string>(
  actuel: TriTableau<K> | null,
  cle: K,
  premier: SensTri = "asc"
): TriTableau<K> {
  if (actuel && actuel.cle === cle) {
    return { cle, sens: actuel.sens === "desc" ? "asc" : "desc" };
  }
  return { cle, sens: premier };
}

export function indicateurTriTableau<K extends string>(
  tri: TriTableau<K> | null,
  cle: K
): string {
  if (!tri || tri.cle !== cle) return "";
  return tri.sens === "desc" ? " ▼" : " ▲";
}

export function ariaSortTriTableau<K extends string>(
  tri: TriTableau<K> | null,
  cle: K
): "ascending" | "descending" | "none" {
  if (!tri || tri.cle !== cle) return "none";
  return tri.sens === "asc" ? "ascending" : "descending";
}

function texteTri(valeur: ValeurTri): string {
  if (valeur == null) return "";
  if (typeof valeur === "boolean") return valeur ? "oui" : "non";
  return String(valeur).trim().toLocaleLowerCase("fr");
}

function comparerTexte(a: string, b: string): number {
  return a.localeCompare(b, "fr", { sensitivity: "base", numeric: true });
}

function comparerNombre(a: number, b: number): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function nombreDepuisTexte(valeur: string): number | null {
  const brut = valeur
    .replace(/\u00a0/g, " ")
    .replace(/\s/g, "")
    .replace(",", ".")
    .replace(/[^\d.+-]/g, "");
  if (!brut || brut === "-" || brut === "." || brut === "+") return null;
  const n = Number(brut);
  return Number.isFinite(n) ? n : null;
}

function dateDepuisTexte(valeur: string): string | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(valeur);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const fr = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(valeur);
  if (fr) return `${fr[3]}-${fr[2]}-${fr[1]}`;
  return null;
}

function rangDevise(devise: string): number {
  return String(devise || "").toUpperCase() === "USD" ? 1 : 0;
}

/** CDF avant USD ; dans chaque devise, le montant natif. */
export function comparerMontantsDevise(
  a: MontantDeviseTri,
  b: MontantDeviseTri
): number {
  const da = rangDevise(a.devise);
  const db = rangDevise(b.devise);
  if (da !== db) return da < db ? -1 : 1;
  return comparerNombre(Number(a.montant || 0), Number(b.montant || 0));
}

function deviseDepuisTexte(valeur: string): "CDF" | "USD" | null {
  if (/\busd\b/i.test(valeur)) return "USD";
  if (/\bcdf\b/i.test(valeur)) return "CDF";
  return null;
}

export function comparerValeursTri(a: ValeurTri, b: ValeurTri): number {
  if (estMontantDeviseTri(a) || estMontantDeviseTri(b)) {
    const ma = estMontantDeviseTri(a)
      ? a
      : montantDeviseTri(typeof a === "number" ? a : 0, "CDF");
    const mb = estMontantDeviseTri(b)
      ? b
      : montantDeviseTri(typeof b === "number" ? b : 0, "CDF");
    return comparerMontantsDevise(ma, mb);
  }
  if (typeof a === "number" || typeof b === "number") {
    const na = typeof a === "number" ? a : Number(a);
    const nb = typeof b === "number" ? b : Number(b);
    if (Number.isFinite(na) && Number.isFinite(nb)) {
      return comparerNombre(na, nb);
    }
  }
  if (typeof a === "boolean" || typeof b === "boolean") {
    return comparerNombre(a ? 1 : 0, b ? 1 : 0);
  }
  const ta = texteTri(a);
  const tb = texteTri(b);
  const da = dateDepuisTexte(String(a || ""));
  const db = dateDepuisTexte(String(b || ""));
  if (da && db) return comparerTexte(da, db);
  const na = nombreDepuisTexte(String(a || ""));
  const nb = nombreDepuisTexte(String(b || ""));
  if (na != null && nb != null && /[\d]/.test(ta) && /[\d]/.test(tb)) {
    const seulementNombre =
      /^[\d\s.,+\-−]+(?:\s*(?:cdf|usd|%))?$/i.test(String(a || "").trim()) &&
      /^[\d\s.,+\-−]+(?:\s*(?:cdf|usd|%))?$/i.test(String(b || "").trim());
    if (seulementNombre) {
      const da = deviseDepuisTexte(String(a || ""));
      const db = deviseDepuisTexte(String(b || ""));
      if (da && db) {
        return comparerMontantsDevise(
          { montant: na, devise: da },
          { montant: nb, devise: db }
        );
      }
      return comparerNombre(na, nb);
    }
  }
  return comparerTexte(ta, tb);
}

export function trierTableau<T, K extends string>(
  lignes: T[],
  tri: TriTableau<K> | null,
  lire: (ligne: T, cle: K) => ValeurTri
): T[] {
  if (!tri) return lignes;
  const dir = tri.sens === "asc" ? 1 : -1;
  return [...lignes].sort((a, b) => {
    const primaire = comparerValeursTri(lire(a, tri.cle), lire(b, tri.cle));
    if (primaire !== 0) return primaire * dir;
    return 0;
  });
}
