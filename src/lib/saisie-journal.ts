/**
 * Parcours Sage : le journal ouvre la pièce.
 * Portes de saisie : Entrées de trésorerie (VE), Sorties de trésorerie (AC), Opérations internes (BQ+CA+MM), Opérations diverses (OD).
 * Les codes AC, VE et OD restent en base ; l’affichage utilisateur utilise ces quatre noms.
 * Le journal choisi ouvre la pièce. Pas de second choix de porte ensuite.
 * Dans Opérations internes, seulement le virement interne : compte d’origine et compte de destination.
 * Opérations diverses doit contenir au moins une opération interne et une opération externe.
 * Entrées de trésorerie fixe la réception de fonds. Sorties de trésorerie fixe le paiement.
 * Sens du règlement reste seulement sur Opérations diverses.
 * Choix des comptes suit la porte : réception sur Entrées, sortie sur Sorties.
 * Change et clôture restent des gestes de la pièce ouverte, pas des portes.
 * Paiement et encaissement partagent le même volet Choix des comptes.
 * OD, ligne unique et multi-lignes restent le moteur interne.
 */

export const CODE_JOURNAL_TRESORERIE_SAISIE = "TR";

export const ORDRE_JOURNAUX_SAISIE = ["VE", "AC", "TR", "OD"] as const;

export const LIBELLES_JOURNAUX_SAISIE: Record<
  (typeof ORDRE_JOURNAUX_SAISIE)[number],
  string
> = {
  AC: "Sorties de trésorerie",
  VE: "Entrées de trésorerie",
  TR: "Opérations internes",
  OD: "Opérations diverses",
};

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
  { id: "paiement", label: "Paiement" },
  { id: "encaissement", label: "Encaissement" },
  { id: "change", label: "Change USD↔CDF" },
  { id: "od", label: "OD" },
  { id: "cloture", label: "Clôture" },
  { id: "simple", label: "Ligne unique" },
  { id: "multi", label: "Multi-lignes" },
];

export const MODES_JOURNAL_VISIBLES: ModeJournal[] = [
  "reglement",
  "change",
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

/** Journal affiché à la saisie : BQ, CA et MM deviennent Opérations internes. */
export function journalSaisieDepuisCode(code: string): string {
  const c = codeJournal(code);
  if (c === "CA" || c === "BQ" || c === "MM" || c === "TR") {
    return CODE_JOURNAL_TRESORERIE_SAISIE;
  }
  return c;
}

/** Code de consultation : ET, ST et OI retrouvent le journal enregistré. */
export function journalConsultationDepuisCode(code: string): string {
  const c = journalSaisieDepuisCode(code);
  if (c === "ET") return "VE";
  if (c === "ST") return "AC";
  if (c === "OI") return "TR";
  return c;
}

export function prefixeTresoJournal(code: string): string | null {
  const c = codeJournal(code);
  if (c === "CA") return "53";
  if (c === "BQ") return "52";
  if (c === "MM") return "57";
  return null;
}

export function prefixesTresoJournal(code: string): string[] | null {
  const c = codeJournal(code);
  if (c === "TR") return ["52", "53", "57"];
  const prefixe = prefixeTresoJournal(c);
  return prefixe ? [prefixe] : null;
}

/** Journal d’enregistrement selon le compte de trésorerie choisi. */
export function journalEnregistrementTreso(
  numeroCompte: string
): "BQ" | "CA" | "MM" | null {
  const n = String(numeroCompte || "");
  if (n.startsWith("52")) return "BQ";
  if (n.startsWith("53")) return "CA";
  if (n.startsWith("57")) return "MM";
  return null;
}

export function operationDefautJournal(code: string): ModeJournal {
  return codeJournal(code) ? "reglement" : "reglement";
}

/** Sens par défaut du règlement : entrées de trésorerie = encaissement, sinon paiement. */
export function sensDefautJournal(code: string): "PAIEMENT" | "ENCAISSEMENT" {
  return codeJournal(code) === "VE" ? "ENCAISSEMENT" : "PAIEMENT";
}

/** Journal Opérations internes : virement interne seulement. */
export function journalVirementInterne(code: string): boolean {
  return estJournalTresorerie(code);
}

/** OD peut choisir une contrepartie hors trésorerie ou un autre compte de trésorerie. */
export function journalOdMouvementsMixtes(code: string): boolean {
  return codeJournal(code) === "OD";
}

export const MSG_PAS_OPERATION_DIVERSE =
  "Cette pièce n’est pas une opération diverse. Une opération diverse doit contenir au moins un virement interne (banque, caisse ou mobile money) et au moins une entrée ou une sortie de fonds. Une entrée seule se saisit dans Entrées de trésorerie. Une sortie seule se saisit dans Sorties de trésorerie. Un virement seul se saisit dans Opérations internes.";

const COMPTES_TECHNIQUES_CHANGE = new Set([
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

/** Sur le journal OD, une pièce de trésorerie qui n’est pas mixte est refusée. */
export function refusOperationDiverse(
  journalCode: string,
  lignes: LigneAnalyseDiverse[]
): string | null {
  if (codeJournal(journalCode) !== "OD") return null;
  const toucheTreso = lignes.some(
    (l) => montantLigneDiverse(l) > 0.009 && estCompteTresorerieDiverse(l)
  );
  if (!toucheTreso) return null;
  if (pieceEstOperationDiverse(lignes)) return null;
  return MSG_PAS_OPERATION_DIVERSE;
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

/** Le champ Sens du règlement n’apparaît que sur Opérations diverses. */
export function journalMontreSensReglement(code: string): boolean {
  return journalOdMouvementsMixtes(code);
}

/**
 * Sens appliqué à la pièce.
 * Entrées = réception. Sorties et Opérations internes = paiement.
 * Opérations diverses garde le choix de l’écran.
 */
export function sensReglementEffectif(
  code: string,
  sensOd: "PAIEMENT" | "ENCAISSEMENT"
): "PAIEMENT" | "ENCAISSEMENT" {
  if (journalMontreSensReglement(code)) return sensOd;
  return sensDefautJournal(code);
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
      legend: "Choix des comptes — réception de fonds",
      aide: journalOdMouvementsMixtes(code)
        ? "Réception de fonds. Une opération diverse doit aussi contenir un virement interne, banque, caisse ou mobile money. Sinon, utilisez Entrées de trésorerie. CDF, USD ou mixte, au taux direction. Ajouter une ligne pour le virement interne."
        : "Réception de fonds : compte de contrepartie et compte trésorerie qui reçoit. CDF, USD ou mixte, au taux direction. Comptes du plan uniquement. Pas de 776. Bilan équilibré dans chaque devise. Ajouter une ligne pour une autre contrepartie et un autre compte trésorerie.",
      compteContrepartie: "Compte de contrepartie",
      montant: "Montant reçu",
      devise: "Devise de la réception",
      comment: "Comment recevoir",
      autreContrepartie: "Autre contrepartie",
      autreTreso: "Autre compte trésorerie",
      incomplet:
        "Choix des comptes incomplet : compte de contrepartie, trésorerie, montant, et taux direction.",
      avantLigne:
        "Compléter le compte de contrepartie, la trésorerie et le montant avant d’ajouter une ligne.",
    };
  }
  return {
    legend: "Choix des comptes — sortie de fonds",
    aide: journalOdMouvementsMixtes(code)
      ? "Sortie de fonds. Une opération diverse doit aussi contenir un virement interne, banque, caisse ou mobile money. Sinon, utilisez Sorties de trésorerie. CDF, USD ou mixte, au taux direction. Ajouter une ligne pour le virement interne."
      : "Sortie de fonds : compte à payer et compte trésorerie qui verse. CDF, USD ou mixte, au taux direction. Comptes du plan uniquement. Pas de 776. Bilan équilibré dans chaque devise. Ajouter une ligne pour un autre bénéficiaire et une autre source de fonds.",
    compteContrepartie: "Compte à payer",
    montant: "Montant de la sortie",
    devise: "Devise de la sortie",
    comment: "Comment payer",
    autreContrepartie: "Autre bénéficiaire",
    autreTreso: "Autre source de fonds",
    incomplet:
      "Choix des comptes incomplet : compte à payer, trésorerie, montant, et taux direction.",
    avantLigne:
      "Compléter le compte à payer, la trésorerie et le montant avant d’ajouter une ligne.",
  };
}

/** Ordre des opérations sous le journal. Le journal ouvre déjà le choix des comptes. */
export function ordreModesJournal(code: string): ModeJournal[] {
  return codeJournal(code) ? [...MODES_JOURNAL_VISIBLES] : [...MODES_JOURNAL_VISIBLES];
}

export function libelleModeJournal(mode: ModeJournal): string {
  const found = MODES_JOURNAL.find((m) => m.id === mode);
  return found ? found.label : mode;
}

export function noteRoleJournal(code: string): string {
  const c = codeJournal(code);
  if (c === "CA" || c === "BQ" || c === "MM" || c === "TR") {
    return "Porte Opérations internes : virements internes seulement, banque, caisse ou mobile money. Les fonds tournent dans la même organisation. Compte trésorerie d’origine et compte trésorerie de destination. Ce journal ouvre la pièce et ne sert pas aux entrées ni aux sorties externes.";
  }
  if (c === "AC") {
    return "Porte Sorties de trésorerie : fonds qui sortent de l’organisation. Cette porte fixe le paiement. Ce journal ouvre la pièce.";
  }
  if (c === "VE") {
    return "Porte Entrées de trésorerie : fonds qui entrent dans l’organisation. Cette porte fixe la réception de fonds. Ce journal ouvre la pièce.";
  }
  if (c === "OD") {
    return "Porte Opérations diverses : la pièce doit contenir au moins un virement interne, banque, caisse ou mobile money, et au moins une entrée ou une sortie de fonds. Sinon, ce n’est pas une opération diverse. Sens du règlement reste sur cette porte. Ce journal ouvre la pièce.";
  }
  return "Le journal choisi ouvre la pièce.";
}

export function compteEstTresoJournal(
  numero: string,
  journalCode: string
): boolean {
  const prefixes = prefixesTresoJournal(journalCode);
  if (!prefixes) return true;
  const n = String(numero || "");
  return prefixes.some((p) => n.startsWith(p));
}

export function filtrerTresoJournal<T extends { numero: string }>(
  comptes: T[],
  journalCode: string
): T[] {
  const prefixes = prefixesTresoJournal(journalCode);
  if (!prefixes) return comptes;
  const filtres = comptes.filter((c) =>
    prefixes.some((p) => String(c.numero || "").startsWith(p))
  );
  return filtres.length > 0 ? filtres : comptes;
}

/**
 * Code visible d’un journal, pour un comptable habitué à Sage 100.
 * Les codes internes VE, AC, BQ, CA, MM et TR restent en base.
 * À l’écran : ET, ST, OI, OD, AN — jamais VE ni AC.
 */
export function codeJournalAffiche(code: string): string {
  const c = codeJournal(code);
  const porte = journalSaisieDepuisCode(c);
  if (porte === "VE") return "ET";
  if (porte === "AC") return "ST";
  if (porte === "TR") return "OI";
  if (porte === "OD") return "OD";
  if (c === "AN") return "AN";
  return c;
}

/** Code court et nom complet, comme le code journal Sage à côté de l’intitulé. */
export function journalLibelleAvecCode(code: string, libelle?: string): string {
  return `${codeJournalAffiche(code)} · ${libelleJournalAffiche(code, libelle)}`;
}

/**
 * Nom visible d’un journal. Les codes VE, AC, BQ, CA, MM et OD restent en base.
 * L’utilisateur voit Entrées de trésorerie, Sorties de trésorerie,
 * Opérations internes ou Opérations diverses.
 */
export function libelleJournalAffiche(code: string, libelle?: string): string {
  const c = codeJournal(code);
  const porte = journalSaisieDepuisCode(c);
  if (porte === "AC" || porte === "VE" || porte === "TR" || porte === "OD") {
    return LIBELLES_JOURNAUX_SAISIE[porte];
  }
  const nom = String(libelle || "").trim();
  if (/^(ventes|achats)$/i.test(nom)) {
    if (c === "VE") return LIBELLES_JOURNAUX_SAISIE.VE;
    if (c === "AC") return LIBELLES_JOURNAUX_SAISIE.AC;
  }
  if (c === "VE") return LIBELLES_JOURNAUX_SAISIE.VE;
  if (c === "AC") return LIBELLES_JOURNAUX_SAISIE.AC;
  return nom || c;
}

/** Quatre portes de saisie : Entrées de trésorerie, Sorties de trésorerie, Opérations internes, Opérations diverses. */
export function journauxVisiblesSaisie<
  T extends { code: string; libelle?: string },
>(journaux: T[]): { code: string; libelle: string }[] {
  const presents = new Set(journaux.map((j) => codeJournal(j.code)));
  const visibles: { code: string; libelle: string }[] = [];
  for (const code of ORDRE_JOURNAUX_SAISIE) {
    if (code === "TR") {
      if (presents.has("BQ") || presents.has("CA") || presents.has("MM")) {
        visibles.push({ code: "TR", libelle: LIBELLES_JOURNAUX_SAISIE.TR });
      }
      continue;
    }
    if (presents.has(code)) {
      visibles.push({ code, libelle: LIBELLES_JOURNAUX_SAISIE[code] });
    }
  }
  return visibles;
}

/** Consultation : les quatre journaux de saisie, plus Reports à-nouveaux s’il existe. */
export function journauxVisiblesConsultation<
  T extends { code: string; libelle?: string },
>(journaux: T[]): { code: string; libelle: string }[] {
  const visibles = journauxVisiblesSaisie(journaux);
  const an = journaux.find((j) => codeJournal(j.code) === "AN");
  if (an) {
    visibles.push({
      code: "AN",
      libelle: an.libelle || "Reports à-nouveaux",
    });
  }
  return visibles;
}

export function ordonnerJournauxSaisie<T extends { code: string }>(
  journaux: T[]
): T[] {
  const rang = new Map(
    ORDRE_JOURNAUX_SAISIE.map((code, i) => [code, i] as const)
  );
  return [...journaux].sort((a, b) => {
    const ca = journalSaisieDepuisCode(a.code);
    const cb = journalSaisieDepuisCode(b.code);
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
 * Même devise → obligation ; autre devise → l’autre ; mixte → CDF et USD.
 */
export function devisesSourceLigneAjoutee(
  deviseObligation: string,
  mode: ModeReglementDevise
): Array<"CDF" | "USD"> {
  const obligation = deviseNormee(deviseObligation);
  if (mode === "mixte") return ["CDF", "USD"];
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
