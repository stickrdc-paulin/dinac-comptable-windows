/**
 * Période d’un projet : ouverture, préparation, exécution, fin, prorogation.
 * Les dates ne convertissent aucun montant.
 */

export type PhaseProjet = "preparation" | "execution";

export type DatesProjet = {
  code?: string | null;
  dateOuverture?: string | null;
  dateDebutPreparation?: string | null;
  dateDebutExecution?: string | null;
  dateFin?: string | null;
  clos?: boolean | null;
};

export function dateIsoValide(raw: string | null | undefined): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(raw || "").trim());
}

/** Date du jour à Lubumbashi, pour la prorogation. */
export function dateJourLubumbashi(maintenant: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lubumbashi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(maintenant);
}

export function datesProjetCompletes(d: DatesProjet): boolean {
  return (
    dateIsoValide(d.dateOuverture) &&
    dateIsoValide(d.dateDebutPreparation) &&
    dateIsoValide(d.dateDebutExecution) &&
    dateIsoValide(d.dateFin)
  );
}

export function messageDatesProjet(d: DatesProjet): string | null {
  const code = String(d.code || "projet");
  if (!datesProjetCompletes(d)) {
    return `DATES_PROJET_REQUISES:${code}`;
  }
  const ouverture = String(d.dateOuverture);
  const preparation = String(d.dateDebutPreparation);
  const execution = String(d.dateDebutExecution);
  const fin = String(d.dateFin);
  if (preparation < ouverture) {
    return `PREPARATION_AVANT_OUVERTURE:${code}`;
  }
  if (execution < preparation) {
    return `EXECUTION_AVANT_PREPARATION:${code}`;
  }
  if (fin < execution) {
    return `FIN_AVANT_EXECUTION:${code}`;
  }
  if (fin < ouverture) {
    return `FIN_AVANT_OUVERTURE:${code}`;
  }
  return null;
}

export function phaseBudgetDemandee(raw: unknown): PhaseProjet | null {
  const v = String(raw || "")
    .trim()
    .toLowerCase();
  if (v === "preparation" || v === "préparation") return "preparation";
  if (v === "execution" || v === "exécution") return "execution";
  return null;
}

export function libellePhaseProjet(phase: string | null | undefined): string {
  if (phase === "preparation") return "Préparation";
  if (phase === "execution") return "Exécution";
  return "Phase à préciser";
}

/** Phase affichée pour le suivi d’un projet, au jour de Lubumbashi. */
export function phaseCouranteProjet(opts: {
  clos?: boolean | null;
  dateOuverture?: string | null;
  dateDebutPreparation?: string | null;
  dateDebutExecution?: string | null;
  dateFin?: string | null;
  aujourdhui: string;
}): string {
  if (opts.clos) return "Clos";
  if (
    !dateIsoValide(opts.dateOuverture) ||
    !dateIsoValide(opts.dateDebutPreparation) ||
    !dateIsoValide(opts.dateDebutExecution) ||
    !dateIsoValide(opts.dateFin)
  ) {
    return "Dates à saisir";
  }
  const jour = String(opts.aujourdhui || "").trim();
  if (!dateIsoValide(jour)) return "Dates à saisir";
  if (jour < String(opts.dateOuverture)) return "Avant ouverture";
  if (jour < String(opts.dateDebutPreparation)) return "Avant préparation";
  if (jour < String(opts.dateDebutExecution)) return "Préparation";
  if (jour <= String(opts.dateFin)) return "Exécution";
  return "Période terminée";
}

export function phraseDatesProjet(
  p: {
    dateOuverture?: string | null;
    dateDebutPreparation?: string | null;
    dateDebutExecution?: string | null;
    dateFin?: string | null;
    date_ouverture?: string | null;
    date_debut_preparation?: string | null;
    date_debut_execution?: string | null;
    date_fin?: string | null;
  } | null | undefined,
  datePiece?: string | null
): string {
  if (!p) return "";
  const ouverture = p.dateOuverture || p.date_ouverture;
  const preparation = p.dateDebutPreparation || p.date_debut_preparation;
  const execution = p.dateDebutExecution || p.date_debut_execution;
  const fin = p.dateFin || p.date_fin;
  if (!ouverture || !preparation || !execution || !fin) {
    return "Dates du projet à saisir dans Paramètres → Projets.";
  }
  const dates = `Ouverture ${ouverture} · préparation ${preparation} · exécution ${execution} · fin ${fin}.`;
  const date = String(datePiece || "").trim();
  if (dateIsoValide(date) && date < preparation) {
    return `${dates} Avant la préparation, les fonds peuvent être reçus. Aucune dépense n’est permise.`;
  }
  if (dateIsoValide(date) && date < execution) {
    return `${dates} Avant l’exécution, seules les dépenses de préparation sont permises. Les fonds peuvent être reçus.`;
  }
  if (dateIsoValide(date) && date >= execution) {
    return `${dates} À partir de l’exécution, les dépenses d’exécution sont permises dans la période. Les fonds peuvent être reçus.`;
  }
  return `${dates} Avant l’exécution, seules les dépenses de préparation sont permises. Les fonds peuvent être reçus dès l’ouverture.`;
}

/**
 * Contrôle d’une pièce sur la période du projet.
 * `nature` : ressource (fonds reçus), depense, ou autre (virement, change, OD sans ligne).
 * `phaseLigne` : phase de la ligne budgétaire de dépense.
 */
export function refusEcriturePeriodeProjet(opts: {
  projet: DatesProjet;
  dateEcriture: string;
  nature: "ressource" | "depense" | "autre";
  phaseLigne?: string | null;
  aujourdhui?: string;
  clotureProjet?: boolean;
  reportsOuReevaluation?: boolean;
}): string | null {
  if (opts.reportsOuReevaluation) return null;
  const projet = opts.projet;
  const code = String(projet.code || "projet");
  if (projet.clos && !opts.clotureProjet) {
    return `PROJET_CLOS:${code}`;
  }
  const manque = messageDatesProjet(projet);
  if (manque) return manque;

  const date = String(opts.dateEcriture || "").trim();
  if (!dateIsoValide(date)) return "DATE_INVALIDE";

  const ouverture = String(projet.dateOuverture);
  const preparation = String(projet.dateDebutPreparation);
  const execution = String(projet.dateDebutExecution);
  const fin = String(projet.dateFin);

  if (date < ouverture || date > fin) {
    return `DATE_HORS_PERIODE_PROJET:${code}:${ouverture}:${fin}`;
  }

  if (!opts.clotureProjet) {
    const jour = opts.aujourdhui || dateJourLubumbashi();
    if (jour > fin) {
      return `PROJET_PERIODE_TERMINEE:${code}:${fin}`;
    }
  }

  if (opts.nature !== "depense") return null;

  const phase = phaseBudgetDemandee(opts.phaseLigne);
  if (!phase) {
    return `PHASE_DEPENSE_REQUISE:${code}`;
  }
  if (phase === "preparation" && date < preparation) {
    return `DEPENSE_AVANT_PREPARATION:${code}:${preparation}`;
  }
  if (phase === "preparation" && date >= execution) {
    return `DEPENSE_PREPARATION_APRES_EXECUTION:${code}:${execution}`;
  }
  if (phase === "execution" && date < execution) {
    return `DEPENSE_EXECUTION_AVANT_DEBUT:${code}:${execution}`;
  }
  return null;
}

/** Une ligne de dépense n’est proposée que dans sa phase, à la date de la pièce. */
export function depensePhasePermiseADate(opts: {
  dateEcriture: string;
  dateDebutPreparation?: string | null;
  dateDebutExecution?: string | null;
  phaseLigne?: string | null;
}): boolean {
  const phase = phaseBudgetDemandee(opts.phaseLigne);
  if (!phase) return false;
  const date = String(opts.dateEcriture || "").trim();
  if (!dateIsoValide(date)) return false;
  const preparation = String(opts.dateDebutPreparation || "").trim();
  const execution = String(opts.dateDebutExecution || "").trim();
  if (phase === "preparation") {
    if (dateIsoValide(preparation) && date < preparation) return false;
    if (dateIsoValide(execution) && date >= execution) return false;
    return true;
  }
  if (dateIsoValide(execution) && date < execution) return false;
  return true;
}

export function refusProrogation(opts: {
  projet: DatesProjet;
  nouvelleDateFin: string;
  motif: string;
  aujourdhui?: string;
}): string | null {
  const code = String(opts.projet.code || "projet");
  if (opts.projet.clos) return `PROJET_CLOS:${code}`;
  const manque = messageDatesProjet(opts.projet);
  if (manque) return manque;
  const jour = opts.aujourdhui || dateJourLubumbashi();
  const fin = String(opts.projet.dateFin);
  if (jour > fin) {
    return `PROROGATION_APRES_FIN:${code}:${fin}`;
  }
  const nouvelle = String(opts.nouvelleDateFin || "").trim();
  if (!dateIsoValide(nouvelle)) return "DATE_INVALIDE";
  if (nouvelle <= fin) {
    return `PROROGATION_FIN_NON_POSTERIEURE:${code}:${fin}`;
  }
  if (!String(opts.motif || "").trim()) {
    return "MOTIF_PROROGATION_REQUIS";
  }
  return null;
}

export function messageErreurPeriode(code: string): string {
  const [cle, ...rest] = String(code || "").split(":");
  const projet = rest[0] || "";
  switch (cle) {
    case "DATES_PROJET_REQUISES":
      return `Le projet ${projet} n’a pas encore ses dates d’ouverture, de préparation, d’exécution et de fin.`;
    case "PREPARATION_AVANT_OUVERTURE":
      return `La préparation du projet ${projet} ne peut pas commencer avant l’ouverture.`;
    case "EXECUTION_AVANT_PREPARATION":
      return `Le début d’exécution du projet ${projet} ne peut pas précéder le début de préparation.`;
    case "FIN_AVANT_EXECUTION":
    case "FIN_AVANT_OUVERTURE":
      return `La date de fin du projet ${projet} ne peut pas précéder le début d’exécution ni l’ouverture.`;
    case "PROJET_CLOS":
      return `Le projet ${projet} est clos. Aucune nouvelle écriture n’est acceptée. La consultation reste ouverte.`;
    case "DATE_HORS_PERIODE_PROJET":
      return `Date hors période du projet ${projet} (${rest[1] || ""} → ${rest[2] || ""}).`;
    case "PROJET_PERIODE_TERMINEE":
      return `La période du projet ${projet} est terminée le ${rest[1] || ""}. Proroger avant cette date, ou clôturer le projet.`;
    case "PHASE_DEPENSE_REQUISE":
      return `La ligne de dépense du projet ${projet} doit indiquer Préparation ou Exécution.`;
    case "DEPENSE_AVANT_PREPARATION":
      return `Dépense de préparation refusée avant le début de préparation du projet ${projet} (${rest[1] || ""}).`;
    case "DEPENSE_PREPARATION_APRES_EXECUTION":
      return `Dépense de préparation refusée à partir du début d’exécution du projet ${projet} (${rest[1] || ""}). La préparation est terminée.`;
    case "DEPENSE_EXECUTION_AVANT_DEBUT":
      return `Dépense d’exécution refusée avant le début d’exécution du projet ${projet} (${rest[1] || ""}). Seules les dépenses de préparation sont permises.`;
    case "PROROGATION_APRES_FIN":
      return `La prorogation du projet ${projet} n’est plus possible après le ${rest[1] || ""}.`;
    case "PROROGATION_FIN_NON_POSTERIEURE":
      return `La nouvelle date de fin doit être postérieure au ${rest[1] || ""}.`;
    case "MOTIF_PROROGATION_REQUIS":
      return "Le motif de la prorogation est obligatoire.";
    case "DATE_INVALIDE":
      return "Date invalide.";
    case "CHOIX_FONDS_REQUIS":
      return "Des fonds non utilisés restent. L’ordonnateur doit choisir : retour au bailleur, réaffectation aux fonds propres, ou transfert vers un autre projet.";
    case "CHOIX_FONDS_INVALIDE":
      return "Le choix des fonds non utilisés est invalide.";
    case "ACCORD_BAILLEUR_REQUIS":
      return "La réaffectation aux fonds propres exige l’accord du bailleur.";
    case "PROJET_CIBLE_REQUIS":
      return "Le transfert exige un projet destinataire.";
    case "PROJET_CIBLE_INVALIDE":
      return "Le projet destinataire est invalide, déjà clos, ou hors de sa période à la date de clôture.";
    case "TRESORERIE_RELIQUAT_INSUFFISANTE":
      return "La trésorerie native du projet ne couvre pas les fonds non utilisés. Aucune conversion n’est faite.";
    case "CONFIRMATION_CLOTURE_PROJET":
      return "Pour confirmer, recopier la phrase demandée.";
    case "RAPPORT_CLOTURE_ABSENT":
      return "Le rapport d’exécution en dépenses et produits n’a pas pu être produit.";
    default:
      return code;
  }
}
