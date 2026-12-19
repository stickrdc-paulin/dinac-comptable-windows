/**
 * Parcours Sage : le journal ouvre la pièce.
 * CA / BQ / MM = trésorerie de ce journal.
 * AC / VE = achats et ventes.
 * OD = opérations internes.
 * Les modes (paiement, encaissement, change, OD, clôture, ligne unique,
 * multi-lignes) restent disponibles dans le journal choisi.
 */

export const ORDRE_JOURNAUX_SAISIE = ["AC", "BQ", "CA", "MM", "OD", "VE"] as const;

export type ModeJournal =
  | "paiement"
  | "encaissement"
  | "change"
  | "od"
  | "cloture"
  | "simple"
  | "multi";

export const MODES_JOURNAL: { id: ModeJournal; label: string }[] = [
  { id: "paiement", label: "Paiement" },
  { id: "encaissement", label: "Encaissement" },
  { id: "change", label: "Change USD↔CDF" },
  { id: "od", label: "OD" },
  { id: "cloture", label: "Clôture" },
  { id: "simple", label: "Ligne unique" },
  { id: "multi", label: "Multi-lignes" },
];

export function codeJournal(code: string): string {
  return String(code || "")
    .trim()
    .toUpperCase();
}

export function estJournalTresorerie(code: string): boolean {
  const c = codeJournal(code);
  return c === "CA" || c === "BQ" || c === "MM";
}

export function prefixeTresoJournal(code: string): string | null {
  const c = codeJournal(code);
  if (c === "CA") return "53";
  if (c === "BQ") return "52";
  if (c === "MM") return "57";
  return null;
}

export function operationDefautJournal(code: string): ModeJournal {
  const c = codeJournal(code);
  if (c === "VE") return "encaissement";
  if (c === "OD") return "od";
  if (c === "AC" || estJournalTresorerie(c)) return "paiement";
  return "paiement";
}

/** Ordre des opérations sous le journal. Le journal ouvre déjà la bonne en premier. */
export function ordreModesJournal(code: string): ModeJournal[] {
  const c = codeJournal(code);
  if (c === "OD") {
    return ["od", "cloture", "simple", "multi", "paiement", "encaissement", "change"];
  }
  if (c === "VE") {
    return [
      "encaissement",
      "paiement",
      "change",
      "simple",
      "multi",
      "od",
      "cloture",
    ];
  }
  return [
    "paiement",
    "encaissement",
    "change",
    "simple",
    "multi",
    "od",
    "cloture",
  ];
}

export function libelleModeJournal(mode: ModeJournal): string {
  const found = MODES_JOURNAL.find((m) => m.id === mode);
  return found ? found.label : mode;
}

export function noteRoleJournal(code: string): string {
  const c = codeJournal(code);
  if (c === "CA") {
    return "Journal caisse : trésorerie de ce journal (comptes 53). Paiement, encaissement, change, OD, clôture, ligne unique et multi-lignes restent disponibles.";
  }
  if (c === "BQ") {
    return "Journal banque : trésorerie de ce journal (comptes 52). Paiement, encaissement, change, OD, clôture, ligne unique et multi-lignes restent disponibles.";
  }
  if (c === "MM") {
    return "Journal mobile money : trésorerie de ce journal (comptes 57). Paiement, encaissement, change, OD, clôture, ligne unique et multi-lignes restent disponibles.";
  }
  if (c === "AC") {
    return "Journal achats : fournisseurs et charges. Le paiement se fait dans ce journal. Les autres modes restent disponibles.";
  }
  if (c === "VE") {
    return "Journal ventes : clients et produits. L’encaissement se fait dans ce journal. Les autres modes restent disponibles.";
  }
  if (c === "OD") {
    return "Journal OD : opérations internes, OD et clôture. Paiement, encaissement, change, ligne unique et multi-lignes restent disponibles.";
  }
  return "Le journal ouvre la pièce. Paiement, encaissement, change, OD, clôture, ligne unique et multi-lignes se saisissent dans ce journal.";
}

export function compteEstTresoJournal(
  numero: string,
  journalCode: string
): boolean {
  const prefixe = prefixeTresoJournal(journalCode);
  if (!prefixe) return true;
  return String(numero || "").startsWith(prefixe);
}

export function filtrerTresoJournal<T extends { numero: string }>(
  comptes: T[],
  journalCode: string
): T[] {
  const prefixe = prefixeTresoJournal(journalCode);
  if (!prefixe) return comptes;
  const filtres = comptes.filter((c) =>
    String(c.numero || "").startsWith(prefixe)
  );
  return filtres.length > 0 ? filtres : comptes;
}

export function ordonnerJournauxSaisie<T extends { code: string }>(
  journaux: T[]
): T[] {
  const rang = new Map(
    ORDRE_JOURNAUX_SAISIE.map((code, i) => [code, i] as const)
  );
  return [...journaux].sort((a, b) => {
    const ca = codeJournal(a.code);
    const cb = codeJournal(b.code);
    const ia = rang.has(ca as (typeof ORDRE_JOURNAUX_SAISIE)[number])
      ? (rang.get(ca as (typeof ORDRE_JOURNAUX_SAISIE)[number]) as number)
      : 100;
    const ib = rang.has(cb as (typeof ORDRE_JOURNAUX_SAISIE)[number])
      ? (rang.get(cb as (typeof ORDRE_JOURNAUX_SAISIE)[number]) as number)
      : 100;
    if (ia !== ib) return ia - ib;
    return ca.localeCompare(cb);
  });
}

export function modeSaisieDepuisJournal(
  mode: ModeJournal
): "simple" | "multi" | "change" | "reglement" {
  switch (mode) {
    case "paiement":
    case "encaissement":
      return "reglement";
    case "change":
      return "change";
    case "multi":
      return "multi";
    case "od":
    case "cloture":
    case "simple":
      return "simple";
    default: {
      const _exhaustive: never = mode;
      return _exhaustive;
    }
  }
}

export function legendLigneUnique(mode: ModeJournal): string {
  if (mode === "od") return "OD — comptes, somme et taux";
  if (mode === "cloture") return "Clôture — comptes, somme et taux";
  return "Ligne unique — comptes, somme et taux";
}

export type LigneSaisieUi = {
  compteId: string;
  debit: string;
  credit: string;
  devise: string;
};

/** Recopie le paiement (ou l’encaissement) en lignes, plus une source de fonds. */
export function lignesMultiDepuisReglement(
  lignes: {
    compteId: string;
    debit: number;
    credit: number;
    devise?: string | null;
  }[],
  extra?: { compteId: string; devise: string } | null
): LigneSaisieUi[] {
  const deviseDefaut = String(lignes[0]?.devise || extra?.devise || "CDF");
  const out: LigneSaisieUi[] = lignes.map((l) => ({
    compteId: l.compteId,
    debit: Number(l.debit) > 0 ? String(l.debit) : "",
    credit: Number(l.credit) > 0 ? String(l.credit) : "",
    devise: String(l.devise || deviseDefaut),
  }));
  out.push({
    compteId: extra?.compteId || "",
    debit: "",
    credit: "",
    devise: extra?.devise || deviseDefaut,
  });
  return out;
}
