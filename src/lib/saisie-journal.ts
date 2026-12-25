/**
 * Parcours de saisie : la Saisie des écritures s’ouvre sur les portes.
 * Sortie, Entrée, Interne et Report filtrent l’opération, les comptes
 * et le parcours. Achats à crédit s’affiche avant ces portes.
 * Le journal reste un attribut de la pièce, pas l’écran d’entrée.
 * VE, AC et TR ne sont plus des portes.
 */

export const CODE_JOURNAL_TRESORERIE_SAISIE = "TR";

export const PORTES_SAISIE = [
  {
    id: "SORTIE",
    label: "Sortie",
    aide: "Régler un paiement. Choisir ce qui est payé par le nom du compte, puis la banque, la caisse ou le mobile money. Le libellé officiel et le numéro restent affichés.",
  },
  {
    id: "ENTREE",
    label: "Entrée",
    aide: "Recevoir des fonds. Choisir d’où viennent les fonds par le nom du compte, puis la banque, la caisse ou le mobile money qui les reçoit. Le libellé officiel et le numéro restent affichés.",
  },
  {
    id: "DIVERSES",
    label: "Interne",
    aide: "Porte Interne. Les comptes restent ceux du plan autorisé.",
  },
  {
    id: "REPORT",
    label: "Report",
    aide: "Reports à-nouveaux. Réservé au Validateur.",
  },
] as const;

export type PorteSaisie = (typeof PORTES_SAISIE)[number]["id"];

export function estPorteSaisie(value: string): value is PorteSaisie {
  return PORTES_SAISIE.some((p) => p.id === value);
}

/** Ancien code de journal ou alias : la porte correspondante, sinon vide. */
export function porteSaisieDepuisCode(code: string): PorteSaisie | "" {
  const c = codeJournal(code);
  if (c === "ENTREE" || c === "ET" || c === "VE") return "ENTREE";
  if (c === "SORTIE" || c === "ST" || c === "AC") return "SORTIE";
  if (c === "DIVERSES" || c === "OD") return "DIVERSES";
  if (c === "REPORT" || c === "AN") return "REPORT";
  return "";
}

/** Journal imposé par la porte. Entrée et Sortie se précisent ensuite par le compte de trésorerie. */
export function journalImposePorte(porte: PorteSaisie): string {
  if (porte === "DIVERSES") return "OD";
  if (porte === "REPORT") return "AN";
  return "BQ";
}

export function modePorteSaisie(porte: PorteSaisie): ModeJournal {
  if (porte === "ENTREE") return "encaissement";
  if (porte === "SORTIE") return "paiement";
  if (porte === "DIVERSES") return "od";
  return "multi";
}

export function sensPorteSaisie(porte: PorteSaisie): "PAIEMENT" | "ENCAISSEMENT" {
  return porte === "ENTREE" ? "ENCAISSEMENT" : "PAIEMENT";
}

export function modesPrincipauxPorte(porte: PorteSaisie): ModeJournal[] {
  if (porte === "ENTREE") return ["encaissement"];
  if (porte === "SORTIE") return ["paiement"];
  if (porte === "DIVERSES") return ["od", "multi"];
  return ["multi"];
}

export function modesSecondairesPorte(porte: PorteSaisie): ModeJournal[] {
  const principaux = new Set(modesPrincipauxPorte(porte));
  return MODES_JOURNAL_VISIBLES.filter((mode) => {
    if (principaux.has(mode)) return false;
    if (porte === "ENTREE" && mode === "paiement") return false;
    if (porte === "SORTIE" && mode === "encaissement") return false;
    return true;
  });
}

export function libellePorteSaisie(porte: PorteSaisie): string {
  return PORTES_SAISIE.find((p) => p.id === porte)?.label || porte;
}

/** Charge ou immobilisation : le débit d’un achat à crédit. */
export function compteChargeOuImmoAchat(compte: {
  numero?: string | null;
  classe?: number | null;
}): boolean {
  const classe = Number(compte.classe || String(compte.numero || "0")[0] || 0);
  return classe === 2 || classe === 6;
}

/** Compte fournisseur : le crédit d’un achat à crédit. */
export function compteFournisseurAchat(compte: { numero?: string | null }): boolean {
  const n = String(compte.numero || "");
  return n.startsWith("401") || n.startsWith("404");
}

export const MSG_ACHAT_CREDIT =
  "Un achat à crédit n’est pas une sortie de trésorerie : charge ou immobilisation contre fournisseur.";

/** Refuse un achat à crédit mal formé. USD et CDF restent séparés. */
export function refusAchatCredit(
  lignes: {
    compteId: string;
    debit: number;
    credit: number;
    devise?: string | null;
    tiersId?: string | null;
  }[],
  comptes: { id: string; numero?: string | null; classe?: number | null }[]
): string | null {
  const utiles = (lignes || []).filter(
    (l) => Number(l.debit) > 0.009 || Number(l.credit) > 0.009
  );
  if (utiles.length !== 2) {
    return "Un achat à crédit a deux lignes : la charge ou l’immobilisation, puis le fournisseur.";
  }
  const devises = new Set(
    utiles.map((l) => (String(l.devise || "CDF").toUpperCase() === "USD" ? "USD" : "CDF"))
  );
  if (devises.size !== 1) {
    return "USD et CDF restent séparés. Un achat à crédit se saisit dans une seule devise.";
  }
  const debit = utiles.find((l) => Number(l.debit) > 0.009);
  const credit = utiles.find((l) => Number(l.credit) > 0.009);
  if (!debit || !credit) return MSG_ACHAT_CREDIT;
  const compteDebit = comptes.find((c) => c.id === debit.compteId);
  const compteCredit = comptes.find((c) => c.id === credit.compteId);
  if (!compteDebit || !compteChargeOuImmoAchat(compteDebit)) {
    return "Le débit d’un achat à crédit est une charge ou une immobilisation.";
  }
  if (!compteCredit || !compteFournisseurAchat(compteCredit)) {
    return "Le crédit d’un achat à crédit est un compte fournisseur.";
  }
  for (const ligne of utiles) {
    const compte = comptes.find((c) => c.id === ligne.compteId);
    const numero = String(compte?.numero || "");
    if (/^(52|53|55|57)/.test(numero) || Number(compte?.classe || 0) === 5) {
      return MSG_ACHAT_CREDIT;
    }
  }
  return null;
}

export function aidePorteSaisie(porte: PorteSaisie): string {
  return PORTES_SAISIE.find((p) => p.id === porte)?.aide || "";
}

/** Portes ouvertes selon les journaux encore autorisés. */
export function portesSaisieVisibles(
  journauxAutorises: string[] | null | undefined,
  role?: string
): PorteSaisie[] {
  const ouverts = new Set(
    (journauxAutorises || []).map((c) => codeJournal(c)).filter(Boolean)
  );
  const sansRestriction = !journauxAutorises || journauxAutorises.length === 0;
  const treso =
    sansRestriction ||
    ouverts.has("BQ") ||
    ouverts.has("CA") ||
    ouverts.has("MM");
  const diverses = sansRestriction || ouverts.has("OD");
  const report =
    (role === "validateur" || role === "administrateur") &&
    (sansRestriction || ouverts.has("AN"));
  const portes: PorteSaisie[] = [];
  if (treso) portes.push("SORTIE", "ENTREE");
  if (diverses) portes.push("DIVERSES");
  if (report) portes.push("REPORT");
  return portes;
}

/** Compte proposable sur la porte. Entrée et Sortie écartent la contrepartie hors parcours. */
export function compteAutorisePorte(
  compte: { numero?: string | null; classe?: number | null },
  porte: PorteSaisie
): boolean {
  if (porte === "DIVERSES" || porte === "REPORT") return true;
  const classe = Number(compte.classe || String(compte.numero || "0")[0] || 0);
  if (classe === 5) return true;
  return compteContrepartiePorte(compte, "BQ", sensPorteSaisie(porte));
}

export const ORDRE_JOURNAUX_SAISIE = ["BQ", "CA", "MM", "OD", "AN"] as const;

export const LIBELLES_JOURNAUX_SAISIE: Record<string, string> = {
  BQ: "Banque",
  CA: "Caisse",
  MM: "Mobile Money",
  OD: "Opérations diverses",
  AN: "Reports à-nouveaux",
  AC: "Sorties de trésorerie",
  VE: "Entrées de trésorerie",
  TR: "Trésorerie",
};

const JOURNAUX_HORS_PORTE = new Set(["VE", "AC", "TR"]);

export const TYPES_JOURNAL_CREATION = [
  { id: "BANQUE", label: "Banque" },
  { id: "CAISSE", label: "Caisse" },
  { id: "MOBILE_MONEY", label: "Mobile Money" },
  { id: "OD", label: "Opérations diverses" },
  { id: "ACHAT", label: "Achats" },
  { id: "VENTE", label: "Ventes" },
] as const;

export type TypeJournalCreation = (typeof TYPES_JOURNAL_CREATION)[number]["id"];

export function estJournalHorsPorte(code: string): boolean {
  return JOURNAUX_HORS_PORTE.has(codeJournal(code));
}

export function typeJournalCreationValide(type: string): type is TypeJournalCreation {
  return TYPES_JOURNAL_CREATION.some((t) => t.id === type);
}

export type ModeJournal =
  | "reglement"
  | "paiement"
  | "encaissement"
  | "change"
  | "od"
  | "cloture"
  | "simple"
  | "multi";

export const MODES_JOURNAL: { id: ModeJournal; label: string }[] = [
  { id: "reglement", label: "Choix des comptes" },
  { id: "paiement", label: "Régler" },
  { id: "encaissement", label: "Recevoir des fonds" },
  { id: "change", label: "Convertir dollars et francs" },
  { id: "od", label: "OD" },
  { id: "cloture", label: "Clôture" },
  { id: "simple", label: "Ligne unique" },
  { id: "multi", label: "Multi-lignes" },
];

export const MODES_JOURNAL_VISIBLES: ModeJournal[] = [
  "paiement",
  "encaissement",
  "change",
  "od",
  "simple",
  "multi",
  "cloture",
];

export function codeJournal(code: string): string {
  return String(code || "")
    .trim()
    .toUpperCase();
}

export function estJournalTresorerie(code: string): boolean {
  const c = codeJournal(code);
  return c === "CA" || c === "BQ" || c === "MM" || c === "TR";
}

/** Journal de saisie : le code réel, sans regrouper banque, caisse et mobile money. */
export function journalSaisieDepuisCode(code: string): string {
  const c = codeJournal(code);
  if (c === "ET") return "VE";
  if (c === "ST") return "AC";
  if (c === "OI") return "TR";
  return c;
}

/** Code de consultation : le journal enregistré, ou l’alias historique. */
export function journalConsultationDepuisCode(code: string): string {
  return journalSaisieDepuisCode(code);
}

export function prefixeTresoJournal(code: string): string | null {
  const c = codeJournal(code);
  if (c === "CA") return "57";
  if (c === "BQ") return "52";
  if (c === "MM") return "55";
  return null;
}

export function prefixesTresoJournal(code: string): string[] | null {
  const c = codeJournal(code);
  if (c === "TR") return ["52", "53", "54", "55", "57"];
  if (c === "CA") return ["57", "53"];
  if (c === "BQ") return ["52", "54"];
  if (c === "MM") return ["55"];
  return null;
}

function libelleNormalise(libelle?: string | null): string {
  return String(libelle || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

/** Journal d’enregistrement selon le compte de trésorerie choisi. */
export function journalEnregistrementTreso(
  numeroCompte: string,
  libelle?: string | null
): "BQ" | "CA" | "MM" | null {
  const n = String(numeroCompte || "");
  const lib = libelleNormalise(libelle);
  if (/caisse/.test(lib)) return "CA";
  if (/mobile|money|electronique/.test(lib)) return "MM";
  if (n.startsWith("55")) return "MM";
  if (n.startsWith("57")) return "CA";
  if (n.startsWith("53")) return "CA";
  if (n.startsWith("52") || n.startsWith("54")) return "BQ";
  return null;
}

export function operationDefautJournal(code: string): ModeJournal {
  const c = codeJournal(code);
  if (c === "OD") return "od";
  if (c === "AN") return "multi";
  if (c === "BQ" || c === "CA" || c === "MM" || c === "TR") return "paiement";
  return "simple";
}

/** Sens par défaut : le paiement, sauf si le geste choisi est l’encaissement. */
export function sensDefautJournal(code: string): "PAIEMENT" | "ENCAISSEMENT" {
  return codeJournal(code) ? "PAIEMENT" : "PAIEMENT";
}

/** L’ancien journal TR reste un virement. Banque, caisse et mobile money ne le sont plus. */
export function journalVirementInterne(code: string): boolean {
  return codeJournal(code) === "TR";
}

/** OD peut choisir une contrepartie hors trésorerie ou un autre compte de trésorerie. */
export function journalOdMouvementsMixtes(code: string): boolean {
  return codeJournal(code) === "OD";
}

export const MSG_PAS_OPERATION_DIVERSE =
  "Cette pièce n’est pas une opération diverse. Une opération diverse doit contenir au moins un virement interne (banque, caisse ou mobile money) et au moins une entrée ou une sortie de fonds. Une entrée ou une sortie seule se saisit dans Banque, Caisse ou Mobile Money. Un virement seul se saisit aussi dans ces journaux.";

const COMPTES_TECHNIQUES_CHANGE = new Set([
  "478600",
  "479700",
  "478100",
  "478200",
  "676000",
  "776000",
]);

export type LigneAnalyseDiverse = {
  compteId?: string | null;
  numero?: string | null;
  classe?: number | null;
  debit?: number | null;
  credit?: number | null;
};

function montantLigneDiverse(ligne: LigneAnalyseDiverse): number {
  return Math.abs(Number(ligne.debit || 0)) + Math.abs(Number(ligne.credit || 0));
}

/** Banque, caisse ou mobile money : classe 5, ou préfixe 52 / 53 / 57. */
export function estCompteTresorerieDiverse(ligne: LigneAnalyseDiverse): boolean {
  if (Number(ligne.classe || 0) === 5) return true;
  return /^(52|53|57)/.test(String(ligne.numero || ""));
}

function cleCompteDiverse(ligne: LigneAnalyseDiverse): string {
  return String(ligne.compteId || ligne.numero || "");
}

/**
 * Virement interne : au moins deux comptes de trésorerie distincts,
 * l’un débité et l’autre crédité.
 */
export function pieceContientOperationInterne(
  lignes: LigneAnalyseDiverse[]
): boolean {
  const treso = lignes.filter(
    (l) => montantLigneDiverse(l) > 0.009 && estCompteTresorerieDiverse(l)
  );
  const comptes = new Set(treso.map(cleCompteDiverse).filter(Boolean));
  const debit = treso.some((l) => Number(l.debit || 0) > 0.009);
  const credit = treso.some((l) => Number(l.credit || 0) > 0.009);
  return comptes.size >= 2 && debit && credit;
}

/**
 * Entrée ou sortie : au moins un compte de trésorerie et au moins
 * une contrepartie hors trésorerie, hors comptes techniques de change.
 */
export function pieceContientOperationExterne(
  lignes: LigneAnalyseDiverse[]
): boolean {
  const utiles = lignes.filter((l) => montantLigneDiverse(l) > 0.009);
  const aTreso = utiles.some((l) => estCompteTresorerieDiverse(l));
  const aExterne = utiles.some((l) => {
    if (estCompteTresorerieDiverse(l)) return false;
    return !COMPTES_TECHNIQUES_CHANGE.has(String(l.numero || ""));
  });
  return aTreso && aExterne;
}

/** Une pièce diverse exige le virement interne et l’entrée ou la sortie. */
export function pieceEstOperationDiverse(
  lignes: LigneAnalyseDiverse[]
): boolean {
  return (
    pieceContientOperationInterne(lignes) &&
    pieceContientOperationExterne(lignes)
  );
}

/**
 * OD est un journal réel. Une entrée, une sortie ou un virement s’y saisit
 * comme dans les autres journaux. La règle des quatre portes ne s’applique plus.
 */
export function refusOperationDiverse(
  journalCode: string,
  lignes: LigneAnalyseDiverse[]
): string | null {
  void journalCode;
  void lignes;
  return null;
}

function numeroCompte(compte: { numero?: string | null }): string {
  return String(compte.numero || "");
}

function classeCompte(compte: { classe?: number | null }): number {
  return Number(compte.classe || 0);
}

/** Comptes techniques hors contrepartie Entrées / Sorties. */
export function compteTechniqueHorsPorte(compte: {
  numero?: string | null;
}): boolean {
  const n = numeroCompte(compte);
  return (
    n === "478600" ||
    n === "479700" ||
    n === "478100" ||
    n === "478200" ||
    n === "676000" ||
    n === "776000" ||
    /^702/.test(n)
  );
}

/**
 * Contrepartie utilisable sur Entrées ou Sorties.
 * Un compte refusé à l’enregistrement n’apparaît pas.
 * OD garde la liste mixte. Opérations internes restent en classe 5.
 */
export function compteContrepartiePorte(
  compte: { numero?: string | null; classe?: number | null },
  journalCode: string,
  sens: "PAIEMENT" | "ENCAISSEMENT"
): boolean {
  const n = numeroCompte(compte);
  const classe = classeCompte(compte);
  if (n === "676000" || n === "776000") return false;
  if (journalOdMouvementsMixtes(journalCode)) return true;
  if (journalVirementInterne(journalCode)) return classe === 5;
  if (codeJournal(journalCode) === "AN") return true;
  if (classe === 5) return false;
  if (compteTechniqueHorsPorte(compte)) return false;
  if (sens === "ENCAISSEMENT") {
    return classe === 1 || classe === 4 || classe === 7;
  }
  if (sens === "PAIEMENT") {
    return classe === 1 || classe === 4 || classe === 6;
  }
  const _jamais: never = sens;
  return _jamais;
}

/** Paiement et encaissement sont des gestes du journal ouvert. */
export function journalMontreSensReglement(code: string): boolean {
  return Boolean(codeJournal(code));
}

/** Le sens choisi sur la pièce s’applique, quel que soit le journal. */
export function sensReglementEffectif(
  code: string,
  sensOd: "PAIEMENT" | "ENCAISSEMENT"
): "PAIEMENT" | "ENCAISSEMENT" {
  if (!codeJournal(code)) return sensDefautJournal(code);
  return sensOd;
}

export type LibellesChoixComptes = {
  legend: string;
  aide: string;
  compteContrepartie: string;
  montant: string;
  devise: string;
  comment: string;
  autreContrepartie: string;
  autreTreso: string;
  incomplet: string;
  avantLigne: string;
};

/** Libellés de Choix des comptes selon la porte et, sur OD, le sens choisi. */
export function libellesChoixComptes(
  code: string,
  sensOd: "PAIEMENT" | "ENCAISSEMENT"
): LibellesChoixComptes {
  if (journalVirementInterne(code)) {
    return {
      legend: "Virement interne — origine et destination",
      aide: "Les fonds tournent dans la même organisation. Compte trésorerie d’origine et compte trésorerie de destination, banque, caisse ou mobile money. Pas d’entrée ni de sortie externe dans ce journal.",
      compteContrepartie: "Compte trésorerie de destination",
      montant: "Montant de l’obligation",
      devise: "Devise de l’obligation",
      comment: "Comment régler",
      autreContrepartie: "Autre compte de destination",
      autreTreso: "Autre compte d’origine",
      incomplet:
        "Virement interne incomplet : compte d’origine, compte de destination, montant, et taux direction.",
      avantLigne:
        "Compléter le compte d’origine, le compte de destination et le montant avant d’ajouter une ligne.",
    };
  }
  const reception = sensReglementEffectif(code, sensOd) === "ENCAISSEMENT";
  if (reception) {
    return {
      legend: "Recevoir des fonds",
      aide: journalOdMouvementsMixtes(code)
        ? "Recevoir des fonds. Une opération diverse doit aussi contenir un virement interne, banque, caisse ou mobile money. Sinon, utilisez Banque, Caisse ou Mobile Money. Dollars, francs, ou les deux, au cours fixé par la direction. Ajouter une ligne pour le virement interne. Le libellé officiel et le numéro restent affichés."
        : "Choisir d’où viennent les fonds par le nom du compte, indiquer le montant, puis enregistrer. Dollars et francs restent séparés. Le libellé officiel et le numéro restent affichés.",
      compteContrepartie: "D’où viennent les fonds",
      montant: "Montant reçu",
      devise: "Devise de la réception",
      comment: "Comment recevoir",
      autreContrepartie: "Autre origine des fonds",
      autreTreso: "Autre compte de banque, caisse ou mobile money",
      incomplet:
        "Réception incomplète : origine des fonds, banque, caisse ou mobile money, montant, et cours fixé par la direction.",
      avantLigne:
        "Compléter l’origine des fonds, la banque, la caisse ou le mobile money, et le montant avant d’ajouter une ligne.",
    };
  }
  return {
    legend: "Régler un paiement",
    aide: journalOdMouvementsMixtes(code)
      ? "Régler un paiement. Une opération diverse doit aussi contenir un virement interne, banque, caisse ou mobile money. Sinon, utilisez Sorties de trésorerie. Dollars, francs, ou les deux, au cours fixé par la direction. Ajouter une ligne pour le virement interne. Le libellé officiel et le numéro restent affichés."
      : "Choisir ce qui est payé par le nom du compte, indiquer le montant, puis enregistrer. Dollars et francs restent séparés. Le libellé officiel et le numéro restent affichés.",
    compteContrepartie: "Ce qui est payé",
    montant: "Montant payé",
    devise: "Devise du paiement",
    comment: "Comment payer",
    autreContrepartie: "Autre paiement",
    autreTreso: "Autre source de fonds",
    incomplet:
      "Paiement incomplet : ce qui est payé, banque, caisse ou mobile money, montant, et cours fixé par la direction.",
    avantLigne:
      "Compléter ce qui est payé, la banque, la caisse ou le mobile money, et le montant avant d’ajouter une ligne.",
  };
}

/** Un axe unique s’ouvre déjà choisi, comme le compte du journal Sage. */
export function idAxeSiUnique<T extends { id: string }>(axes: T[]): string {
  return axes.length === 1 ? String(axes[0]?.id || "") : "";
}

/** Sage 100 : le numéro de compte se tape, puis le programme vérifie. */
export function resoudreCompteParNumero<T extends { id: string; numero: string }>(
  comptes: T[],
  saisie: string
): T | null {
  const q = saisie.trim();
  if (!q) return null;
  return comptes.find((c) => c.numero === q) || null;
}

/** Nom officiel, numéro, ou les deux affichés ensemble. Un nom partagé n’est retenu que s’il est unique. */
export function resoudreCompteParSaisie<
  T extends { id: string; numero: string; libelle: string },
>(comptes: T[], saisie: string): T | null {
  const q = saisie.trim();
  if (!q) return null;
  const parNumero = resoudreCompteParNumero(comptes, q);
  if (parNumero) return parNumero;
  const forme = q.match(/^(.*) — (\S+)$/);
  if (forme) {
    const parFin = comptes.find((c) => c.numero === forme[2]);
    if (parFin) return parFin;
    const parDebut = comptes.find((c) => c.numero === forme[1]);
    if (parDebut) return parDebut;
  }
  const qn = q.toLowerCase();
  const parLibelle = comptes.filter(
    (c) => c.libelle.trim().toLowerCase() === qn
  );
  if (parLibelle.length === 1) return parLibelle[0];
  return null;
}

export function comptesDontNumeroCommence<
  T extends { numero: string; libelle: string },
>(comptes: T[], saisie: string): T[] {
  const q = saisie.trim().toLowerCase();
  if (!q) return comptes;
  return comptes.filter(
    (c) =>
      c.numero.toLowerCase().startsWith(q) ||
      c.libelle.toLowerCase().includes(q) ||
      `${c.libelle} — ${c.numero}`.toLowerCase().includes(q)
  );
}

/** Le sens est déjà choisi en ouvrant Paiement ou Encaissement. */
export function montreSensReglementPiece(
  journalCode: string,
  mode: ModeJournal
): boolean {
  if (mode === "paiement" || mode === "encaissement") return false;
  return journalMontreSensReglement(journalCode);
}

/** Opérations montrées tout de suite : le journal ouvre déjà la pièce utile. */
export function modesPrincipauxJournal(code: string): ModeJournal[] {
  const porte = porteSaisieDepuisCode(code);
  if (porte) return modesPrincipauxPorte(porte);
  const c = codeJournal(code);
  if (c === "BQ" || c === "CA" || c === "MM" || c === "TR") {
    return ["paiement", "encaissement"];
  }
  if (c === "OD") return ["od", "multi"];
  if (c === "AN") return ["multi"];
  return ["simple", "multi"];
}

/** Opérations encore disponibles, repliées sous Autres opérations. */
export function modesSecondairesJournal(code: string): ModeJournal[] {
  const principaux = new Set(modesPrincipauxJournal(code));
  return MODES_JOURNAL_VISIBLES.filter((mode) => !principaux.has(mode));
}

/** Ordre des opérations sous le journal. Le journal ouvre déjà le choix des comptes. */
export function ordreModesJournal(code: string): ModeJournal[] {
  return [...modesPrincipauxJournal(code), ...modesSecondairesJournal(code)];
}

export function libelleModeJournal(mode: ModeJournal): string {
  const found = MODES_JOURNAL.find((m) => m.id === mode);
  return found ? found.label : mode;
}

export function noteRoleJournal(code: string): string {
  const c = codeJournal(code);
  const nom = libelleJournalAffiche(c);
  if (c === "BQ" || c === "CA" || c === "MM") {
    return `${nom} ouvre la pièce. Paiement ou encaissement d’abord. Change, OD et lignes restent sous Autres opérations.`;
  }
  if (c === "OD") {
    return "Opérations diverses ouvre la pièce. OD ou multi-lignes d’abord. Les autres opérations restent repliées.";
  }
  if (c === "AN") {
    return "Reports à-nouveaux ouvre la pièce. Le Validateur peut écrire dans les livres ou placer au brouillard.";
  }
  return `${nom} ouvre la pièce. Tout journal créé s’ajoute à cette porte.`;
}

export function compteEstTresoJournal(
  numero: string,
  journalCode: string,
  libelle?: string | null
): boolean {
  const prefixes = prefixesTresoJournal(journalCode);
  if (!prefixes) return true;
  const journal = journalEnregistrementTreso(numero, libelle);
  const c = codeJournal(journalCode);
  if (c === "TR") return journal != null;
  if (journal) return journal === c;
  const n = String(numero || "");
  return prefixes.some((p) => n.startsWith(p));
}

export function filtrerTresoJournal<
  T extends { numero: string; libelle?: string | null },
>(comptes: T[], journalCode: string): T[] {
  const prefixes = prefixesTresoJournal(journalCode);
  if (!prefixes) return comptes;
  const filtres = comptes.filter((c) =>
    compteEstTresoJournal(c.numero, journalCode, c.libelle)
  );
  return filtres.length > 0 ? filtres : comptes;
}

/** Code visible : le code réel du journal. */
export function codeJournalAffiche(code: string): string {
  return journalSaisieDepuisCode(code);
}

/** Code court et nom complet, comme le code journal Sage à côté de l’intitulé. */
export function journalLibelleAvecCode(code: string, libelle?: string): string {
  return `${codeJournalAffiche(code)} · ${libelleJournalAffiche(code, libelle)}`;
}

/** Nom visible : le libellé du journal, sinon le nom de départ. */
export function libelleJournalAffiche(code: string, libelle?: string): string {
  const c = journalSaisieDepuisCode(code);
  const nom = String(libelle || "").trim();
  if (
    (c === "VE" || c === "AC") &&
    (!nom || /ventes|achats/i.test(nom))
  ) {
    return LIBELLES_JOURNAUX_SAISIE[c] || nom || c;
  }
  if (nom && !/^(ventes|achats|ventes \(legacy\))$/i.test(nom)) return nom;
  return LIBELLES_JOURNAUX_SAISIE[c] || nom || c;
}

function rangJournal(code: string): number {
  const i = (ORDRE_JOURNAUX_SAISIE as readonly string[]).indexOf(code);
  return i >= 0 ? i : 100;
}

/**
 * Porte de saisie : journaux réels présents en base.
 * Banque, Caisse, Mobile Money, OD et Reports à-nouveaux d’abord.
 * Un journal créé ensuite s’ajoute seul. VE, AC et TR restent hors porte.
 */
export function journauxVisiblesSaisie<
  T extends { code: string; libelle?: string },
>(journaux: T[]): { code: string; libelle: string }[] {
  const vus = new Set<string>();
  const visibles: { code: string; libelle: string }[] = [];
  for (const journal of journaux) {
    const code = codeJournal(journal.code);
    if (!code || JOURNAUX_HORS_PORTE.has(code) || vus.has(code)) continue;
    vus.add(code);
    visibles.push({
      code,
      libelle: libelleJournalAffiche(code, journal.libelle),
    });
  }
  return visibles.sort((a, b) => {
    const ia = rangJournal(a.code);
    const ib = rangJournal(b.code);
    if (ia !== ib) return ia - ib;
    return a.code.localeCompare(b.code);
  });
}

/**
 * Consultation : journaux déjà présents, y compris ceux qui portent
 * des pièces historiques. VE, AC et TR restent hors porte de saisie.
 */
export function journauxVisiblesConsultation<
  T extends { code: string; libelle?: string },
>(journaux: T[]): { code: string; libelle: string }[] {
  const vus = new Set<string>();
  const visibles: { code: string; libelle: string }[] = [];
  for (const journal of journaux) {
    const code = codeJournal(journal.code);
    if (!code || code === "TR" || vus.has(code)) continue;
    vus.add(code);
    visibles.push({
      code,
      libelle: libelleJournalAffiche(code, journal.libelle),
    });
  }
  return visibles.sort((a, b) => {
    const ia = rangJournal(a.code);
    const ib = rangJournal(b.code);
    if (ia !== ib) return ia - ib;
    return a.code.localeCompare(b.code);
  });
}

export function ordonnerJournauxSaisie<T extends { code: string }>(
  journaux: T[]
): T[] {
  return [...journaux].sort((a, b) => {
    const ca = codeJournal(a.code);
    const cb = codeJournal(b.code);
    const ia = rangJournal(ca);
    const ib = rangJournal(cb);
    if (ia !== ib) return ia - ib;
    return ca.localeCompare(cb);
  });
}

export function modeSaisieDepuisJournal(
  mode: ModeJournal
): "simple" | "multi" | "change" | "reglement" {
  switch (mode) {
    case "reglement":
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
  const deviseDefaut = String(lignes[0]?.devise || extra?.devise || "USD");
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

export type SourceSupplementaire = {
  compteId: string;
  montant: number;
  devise: string;
};

export type ContrepartieSupplementaire = {
  compteId: string;
  montant: number;
  devise: string;
};

export type ModeReglementDevise = "meme" | "autre" | "mixte";

function deviseNormee(devise: string): "CDF" | "USD" {
  return String(devise || "").toUpperCase() === "USD" ? "USD" : "CDF";
}

/** Contrepartie ajoutée : toujours la devise de l’obligation. */
export function deviseBeneficiaireLigneAjoutee(deviseObligation: string): "CDF" | "USD" {
  return deviseNormee(deviseObligation);
}

/**
 * Source ajoutée : Comment régler décide.
 * Même devise → obligation ; autre devise → l’autre ; mixte → USD et CDF.
 */
export function devisesSourceLigneAjoutee(
  deviseObligation: string,
  mode: ModeReglementDevise
): Array<"CDF" | "USD"> {
  const obligation = deviseNormee(deviseObligation);
  if (mode === "mixte") return ["USD", "CDF"];
  if (mode === "autre") return [obligation === "USD" ? "CDF" : "USD"];
  if (mode === "meme") return [obligation];
  const _jamais: never = mode;
  return _jamais;
}

function tauxCdfLigneAjoutee(
  devise: string,
  modele: { taux_cdf?: number } | undefined,
  lignes: { taux_cdf?: number }[]
): number | undefined {
  if (modele == null || !("taux_cdf" in modele)) return undefined;
  if (String(devise || "").toUpperCase() !== "USD") return 1;
  const duModele = Number(modele.taux_cdf || 0);
  if (duModele > 1) return duModele;
  const usd = lignes.find((l) => Number(l.taux_cdf || 0) > 1);
  return usd ? Number(usd.taux_cdf) : 1;
}

/** Garde les lignes déjà saisies et ajoute source et bénéficiaire, sans vider la pièce. */
export function lignesAvecSourcesSupplementaires<
  T extends {
    compteId: string;
    debit: number;
    credit: number;
    devise: string;
    montant_saisi?: number;
    devise_saisie?: string;
    taux_cdf?: number;
  },
>(
  lignes: T[],
  compteTresoId: string,
  extras: SourceSupplementaire[],
  sens: "PAIEMENT" | "ENCAISSEMENT",
  montantTreso?: number | null,
  contreparties: ContrepartieSupplementaire[] = []
): T[] {
  const out = lignes.map((l) => ({ ...l }));
  if (montantTreso != null && Number.isFinite(Number(montantTreso))) {
    const montant = Math.round(Number(montantTreso) * 100) / 100;
    const treso = out.find((l) => l.compteId === compteTresoId);
    if (treso) {
      if (sens === "PAIEMENT") treso.credit = montant;
      else treso.debit = montant;
    }
  }
  const modele = out.find((l) => l.compteId === compteTresoId) || out[0];
  const pousser = (
    extra: { compteId: string; montant: number; devise: string },
    debit: number,
    credit: number
  ) => {
    const montant = Math.round(Number(extra.montant || 0) * 100) / 100;
    if (!extra.compteId || !(montant > 0.009)) return;
    const taux = tauxCdfLigneAjoutee(extra.devise, modele, out);
    out.push({
      ...(modele as T),
      compteId: extra.compteId,
      debit,
      credit,
      devise: extra.devise,
      montant_saisi: montant,
      devise_saisie: extra.devise,
      ...(taux != null ? { taux_cdf: taux } : {}),
    });
  };
  for (const extra of contreparties) {
    const montant = Math.round(Number(extra.montant || 0) * 100) / 100;
    if (sens === "PAIEMENT") pousser(extra, montant, 0);
    else pousser(extra, 0, montant);
  }
  for (const extra of extras) {
    const montant = Math.round(Number(extra.montant || 0) * 100) / 100;
    if (sens === "PAIEMENT") pousser(extra, 0, montant);
    else pousser(extra, montant, 0);
  }
  return out.filter((l) => Number(l.debit) > 0.009 || Number(l.credit) > 0.009);
}

export type EcartEquilibre = {
  devise: string;
  debit: number;
  credit: number;
  manque: number;
  sens: "credit" | "debit";
};

/** Écarts débit/crédit par devise. manque = montant à ajouter du côté indiqué. */
export function ecartsEquilibreParDevise(
  lignes: { debit: number; credit: number; devise?: string | null }[]
): EcartEquilibre[] {
  const totaux: Record<string, { debit: number; credit: number }> = {};
  for (const l of lignes || []) {
    const devise = String(l.devise || "CDF").toUpperCase() === "USD" ? "USD" : "CDF";
    const cur = totaux[devise] || { debit: 0, credit: 0 };
    cur.debit = Math.round((cur.debit + Number(l.debit || 0)) * 100) / 100;
    cur.credit = Math.round((cur.credit + Number(l.credit || 0)) * 100) / 100;
    totaux[devise] = cur;
  }
  const ecarts: EcartEquilibre[] = [];
  for (const devise of Object.keys(totaux)) {
    const debit = totaux[devise].debit;
    const credit = totaux[devise].credit;
    if (debit === 0 && credit === 0) continue;
    const delta = Math.round((debit - credit) * 100) / 100;
    if (Math.abs(delta) < 0.005) continue;
    ecarts.push({
      devise,
      debit,
      credit,
      manque: Math.abs(delta),
      sens: delta > 0 ? "credit" : "debit",
    });
  }
  return ecarts;
}

export function libelleEcartEquilibre(
  ecarts: EcartEquilibre[],
  format: (montant: number, devise: string) => string
): string {
  return ecarts
    .map((e) =>
      e.sens === "credit"
        ? `Crédit manquant ${format(e.manque, e.devise)}`
        : `Débit manquant ${format(e.manque, e.devise)}`
    )
    .join(" · ");
}
