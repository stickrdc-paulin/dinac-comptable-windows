/**
 * Nature d’un compte de l’annexe SYCEBNL : type et sens de solde.
 * L’annexe donne le numéro, le nom et la classe. Le type suit le SYSCOHADA
 * auquel l’Acte uniforme renvoie, sans inventer de numéro.
 */

export type MetaCompteOfficiel = {
  type_compte: "actif" | "passif" | "charge" | "produit" | "hors_bilan";
  sens_solde: "debiteur" | "crediteur";
};

function digits(numero: string): string {
  return String(numero || "").replace(/\D/g, "");
}

function commence(numero: string, prefixes: string[]): boolean {
  return prefixes.some((p) => numero === p || numero.startsWith(p));
}

const CLASSE4_DEBITEUR = [
  "409",
  "411",
  "412",
  "413",
  "416",
  "418",
  "421",
  "425",
  "4452",
  "4453",
  "4454",
  "4455",
  "4456",
  "448",
  "449",
  "458",
  "478",
];

const CLASSE6_CREDITEUR = [
  "6019",
  "6029",
  "6049",
  "6059",
  "6089",
  "619",
  "649",
  "659",
  "669",
  "679",
  "69",
];

const CLASSE7_DEBITEUR = ["759", "779", "79"];

export function metaCompteOfficiel(
  numero: string,
  classe: number
): MetaCompteOfficiel {
  const n = digits(numero);
  switch (classe) {
    case 1:
      if (commence(n, ["129", "139"])) {
        return { type_compte: "actif", sens_solde: "debiteur" };
      }
      return { type_compte: "passif", sens_solde: "crediteur" };
    case 2:
      if (commence(n, ["28", "29"])) {
        return { type_compte: "passif", sens_solde: "crediteur" };
      }
      return { type_compte: "actif", sens_solde: "debiteur" };
    case 3:
      if (commence(n, ["39"])) {
        return { type_compte: "passif", sens_solde: "crediteur" };
      }
      return { type_compte: "actif", sens_solde: "debiteur" };
    case 4:
      if (n === "40" || n === "41" || n === "42" || n === "43" || n === "44" || n === "45" || n === "46" || n === "47" || n === "48" || n === "49") {
        if (n === "41") return { type_compte: "actif", sens_solde: "debiteur" };
        return { type_compte: "passif", sens_solde: "crediteur" };
      }
      if (commence(n, CLASSE4_DEBITEUR) || (n.startsWith("41") && !n.startsWith("419"))) {
        return { type_compte: "actif", sens_solde: "debiteur" };
      }
      return { type_compte: "passif", sens_solde: "crediteur" };
    case 5:
      if (commence(n, ["59"])) {
        return { type_compte: "passif", sens_solde: "crediteur" };
      }
      return { type_compte: "actif", sens_solde: "debiteur" };
    case 6:
      if (commence(n, CLASSE6_CREDITEUR)) {
        return { type_compte: "charge", sens_solde: "crediteur" };
      }
      return { type_compte: "charge", sens_solde: "debiteur" };
    case 7:
      if (commence(n, CLASSE7_DEBITEUR)) {
        return { type_compte: "produit", sens_solde: "debiteur" };
      }
      return { type_compte: "produit", sens_solde: "crediteur" };
    case 8:
      if (commence(n, ["81", "83", "85", "87"])) {
        return { type_compte: "charge", sens_solde: "debiteur" };
      }
      return { type_compte: "produit", sens_solde: "crediteur" };
    case 9:
      if (commence(n, ["90"])) {
        return { type_compte: "hors_bilan", sens_solde: "debiteur" };
      }
      return { type_compte: "hors_bilan", sens_solde: "crediteur" };
    default:
      return { type_compte: "actif", sens_solde: "debiteur" };
  }
}

export function officielADesEnfants(
  numero: string,
  numerosOfficiels: Iterable<string>
): boolean {
  const n = digits(numero);
  for (const autre of numerosOfficiels) {
    if (autre !== n && autre.startsWith(n)) return true;
  }
  return false;
}

export function parentOfficielNumero(
  numero: string,
  numerosOfficiels: Set<string>
): string | null {
  const n = digits(numero);
  for (let len = n.length - 1; len >= 2; len -= 1) {
    const prefixe = n.slice(0, len);
    if (numerosOfficiels.has(prefixe)) return prefixe;
  }
  return null;
}
