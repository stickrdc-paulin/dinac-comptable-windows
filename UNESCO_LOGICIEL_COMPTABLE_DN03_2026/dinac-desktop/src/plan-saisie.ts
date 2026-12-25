/**
 * Filtre de saisie Windows : seuls les comptes de l’annexe SYCEBNL
 * et leurs prolongements autorisés restent proposés.
 */
import planOfficiel from "./plan-officiel.json";

type CompteOfficiel = { numero: string; libelle: string; classe: number };
type ComptePlanRef = { numero?: string | null; libelle?: string | null };

const COMPTES_OFFICIELS = (planOfficiel as { comptes: CompteOfficiel[] }).comptes;
const PAR_NUMERO = new Map(COMPTES_OFFICIELS.map((c) => [c.numero, c]));
const NUMEROS_OFFICIELS = COMPTES_OFFICIELS.map((c) => c.numero).sort(
  (a, b) => b.length - a.length
);

function digits(numero: string | null | undefined): string {
  return String(numero || "").replace(/\D/g, "");
}

function normaliserLibelle(libelle: string | null | undefined): string {
  return String(libelle || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

function compteOfficielParent(numero: string): CompteOfficiel | null {
  const n = digits(numero);
  if (!n) return null;
  if (/^(656|756)/.test(n)) return null;
  const exact = PAR_NUMERO.get(n);
  if (exact) return exact;
  for (const code of NUMEROS_OFFICIELS) {
    if (code.length >= 3 && n.startsWith(code) && n.length > code.length) {
      return PAR_NUMERO.get(code) || null;
    }
  }
  return null;
}

function compteDansArbreOfficiel(numero: string): boolean {
  return compteOfficielParent(numero) != null;
}

const ECARTS: Array<{
  numero: string;
  test?: (libelle: string) => boolean;
}> = [
  { numero: "161000", test: (l) => /emprunt|pret/.test(l) },
  { numero: "408000", test: (l) => /bailleur|ressource/.test(l) },
  { numero: "411000", test: (l) => /client|usager/.test(l) },
  { numero: "421000", test: (l) => /remuneration/.test(l) },
  { numero: "467000" },
  { numero: "467100" },
  { numero: "531000", test: (l) => /caisse/.test(l) || l.length === 0 },
  { numero: "571000", test: (l) => /mobile|money|electronique/.test(l) },
  { numero: "611000" },
  {
    numero: "641000",
    test: (l) => /remuneration|personnel|salaire/.test(l) || l.length === 0,
  },
  {
    numero: "651000",
    test: (l) => /autre|emploi|charge/.test(l) || l.length === 0,
  },
  { numero: "701000" },
  { numero: "751000" },
  { numero: "478100", test: (l) => /position|change/.test(l) || l.length === 0 },
  { numero: "478200", test: (l) => /position|change/.test(l) || l.length === 0 },
  { numero: "166000" },
  { numero: "16500" },
  { numero: "528800" },
  { numero: "528801" },
  { numero: "528802" },
];

export function nouvelleSaisieAutoriseeSurCompte(compte: ComptePlanRef): boolean {
  const numero = digits(compte.numero);
  if (!numero || !compteDansArbreOfficiel(numero)) return false;
  const libelle = normaliserLibelle(compte.libelle);
  for (const ecart of ECARTS) {
    if (ecart.numero !== numero) continue;
    if (ecart.test && !ecart.test(libelle)) continue;
    return false;
  }
  return true;
}
