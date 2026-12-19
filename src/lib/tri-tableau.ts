/** Tri des tableaux web : un clic sur l’en-tête, un second clic inverse l’ordre. */

export type SensTri = "asc" | "desc";
export type GenreTri = "texte" | "nombre" | "date";

export type TriTableau<K extends string = string> = {
  cle: K;
  sens: SensTri;
};

export type ValeurTri = string | number | boolean | null | undefined;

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

export function comparerValeursTri(a: ValeurTri, b: ValeurTri): number {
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
    if (seulementNombre) return comparerNombre(na, nb);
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
