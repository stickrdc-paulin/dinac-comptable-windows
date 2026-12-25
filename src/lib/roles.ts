/**
 * Clés techniques stables (DB / API).
 * Libellés métier Stick : Ordonnateur, Validateur, Préparateur, Vérificateur, Lecteur.
 */
export const ROLES = [
  "administrateur",
  "validateur",
  "saisie",
  "tresorerie",
  "consultation",
] as const;

export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  administrateur: "Ordonnateur",
  validateur: "Validateur",
  saisie: "Préparateur",
  tresorerie: "Vérificateur",
  consultation: "Lecteur",
};

/** Ordre hiérarchique (0 = plus élevé) pour upgrade / downgrade */
export const ROLE_RANK: Record<Role, number> = {
  administrateur: 0,
  validateur: 1,
  saisie: 2,
  tresorerie: 3,
  consultation: 4,
};

export type RoleGuide = {
  resume: string;
  peut: string[];
  nePeutPas: string[];
};

export const ROLE_GUIDES: Record<Role, RoleGuide> = {
  administrateur: {
    resume:
      "Ordonnateur — pilotage complet et 5 comptes nominatifs (plafond DAO).",
    peut: [
      "Tout ce que les autres rôles peuvent faire",
      "Gérer le plan comptable et les utilisateurs",
      "Valider / refuser les demandes d’enregistrement (Gmail) et attribuer le rôle",
      "Paramétrer le budget prévisionnel",
      "Créer / activer les projets (axes analytiques)",
      "Créer / modifier les bailleurs et les rattacher aux projets",
      "Voir et contrôler tous les projets, sans affectation",
      "Affecter un ou plusieurs projets aux autres comptes",
      "Module RH bonus (agents / paiements)",
      "Exporter et consulter toute la traçabilité",
    ],
    nePeutPas: [
      "Laisser un compte Gmail opérationnel sans validation ni rôle attribué",
      "Modifier la marque ou les licences hors périmètre STICK",
    ],
  },
  validateur: {
    resume:
      "Validateur — contrôle métier et paramétrage, sans gestion des comptes nominatifs.",
    peut: [
      "Créer / modifier le plan comptable",
      "Écrire une pièce dans les livres, ou la placer au brouillard",
      "Saisir et consulter écritures, journaux, grand livre, balance",
      "Paramétrer le budget prévisionnel (sans bloquer la saisie)",
      "Créer / activer les projets (axes analytiques)",
      "Créer / modifier les bailleurs et les rattacher aux projets",
      "Gérer tiers, banque, états et exports métier",
      "Module RH bonus (agents / paiements)",
      "Lire uniquement les projets affectés par l’administrateur",
    ],
    nePeutPas: [
      "Changer le rôle d’un autre utilisateur",
      "Administrer la liste des comptes nominatifs",
      "Lire un projet qui ne lui est pas affecté",
    ],
  },
  saisie: {
    resume:
      "Préparateur — prépare les écritures et les éléments RH agents (pas le plan ni la banque).",
    peut: [
      "Préparer des écritures au brouillard, sans les écrire directement dans les livres",
      "Créer / modifier des tiers",
      "Module RH bonus : agents et préparation des paiements (uniquement ce module)",
      "Consulter journaux, grand livre, balance, états, statistiques, budget (lecture)",
      "Lire uniquement les projets affectés par l’administrateur",
    ],
    nePeutPas: [
      "Modifier le plan comptable",
      "Modifier le budget prévisionnel",
      "Pointer ou importer un relevé bancaire (rôle Vérificateur)",
      "Changer les rôles ou droits des utilisateurs",
      "Lire un projet qui ne lui est pas affecté",
    ],
  },
  tresorerie: {
    resume:
      "Vérificateur — rapprochement bancaire / pointage, distinct de la préparation d’écritures.",
    peut: [
      "Créer un compte bancaire, importer un relevé CSV",
      "Pointer / dépointer les mouvements bancaires",
      "Consulter journaux, grand livre, balance, états, statistiques, budget, tiers et RH (lecture)",
      "Lire uniquement les projets affectés par l’administrateur",
    ],
    nePeutPas: [
      "Saisir ou modifier une écriture comptable",
      "Créer / modifier des tiers ou le plan comptable",
      "Modifier le budget prévisionnel",
      "Préparer les paiements RH (Préparateur / Validateur / Ordonnateur)",
      "Changer les rôles utilisateurs",
      "Lire un projet qui ne lui est pas affecté",
    ],
  },
  consultation: {
    resume: "Lecteur — consultation seule, sans écriture ni préparation RH.",
    peut: [
      "Consulter plan, écritures, journaux, grand livre, balance",
      "Consulter tiers, banque, RH, états, statistiques, budget et traçabilité",
      "Télécharger les exports CSV (lecture)",
      "Lire uniquement les projets affectés par l’administrateur",
    ],
    nePeutPas: [
      "Saisir ou modifier une écriture",
      "Créer un tiers, pointer la banque, changer un rôle",
      "Modifier le budget prévisionnel",
      "Préparer ou valider les paiements RH",
      "Modifier le plan comptable",
      "Lire un projet qui ne lui est pas affecté",
    ],
  },
};

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

export function canWriteComptes(role: Role) {
  return role === "administrateur" || role === "validateur";
}

export function canSaisirEcritures(role: Role) {
  return (
    role === "administrateur" ||
    role === "validateur" ||
    role === "saisie"
  );
}

/** Écriture directe dans les livres : Ordonnateur et Validateur. Le Préparateur reste au brouillard. */
export function canEcrireDirectement(role: Role) {
  return role === "administrateur" || role === "validateur";
}

/** Validation du brouillard : même droit que l’écriture directe. */
export function canValiderBrouillard(role: Role) {
  return canEcrireDirectement(role);
}

/** Validation du bulletin, de l’ordre et du paiement de salaire : Ordonnateur et Validateur. */
export function canValiderPaie(role: Role) {
  return canEcrireDirectement(role);
}

/** Pose et liaison du paiement du personnel de l’organisation : Ordonnateur et Validateur. Le Préparateur ne le fait pas. */
export function canPayerPersonnelOrganisation(role: Role) {
  return canValiderPaie(role);
}

export function canManageUsers(role: Role) {
  return role === "administrateur";
}

/** Budget prévisionnel : Ordonnateur / Validateur paramètrent ; les autres en lecture. */
export function canWriteBudget(role: Role) {
  return role === "administrateur" || role === "validateur";
}

/** Proposition d’avenant de dépense : mêmes droits que la création de ligne. */
export function canProposerAvenantDepense(role: Role) {
  return canWriteBudget(role);
}

/** Validation d’avenant : le décideur est l’ordonnateur. Le préparateur et le validateur ne valident pas. */
export function canValiderAvenantDepense(role: Role) {
  return role === "administrateur";
}

/** Axes projets (paramètres) : Ordonnateur / Validateur. */
export function canWriteAxes(role: Role) {
  return role === "administrateur" || role === "validateur";
}

/** Plafond d’engagement avant fonds : Ordonnateur / Validateur. */
export function canAutoriserEngagement(role: Role) {
  return role === "administrateur" || role === "validateur";
}

/** Choix du sort des fonds non utilisés à la clôture de projet : Ordonnateur seul. */
export function canChoisirFondsCloture(role: Role) {
  return role === "administrateur";
}

/** Tiers / lettrage (hors banque) */
export function canWriteMetier(role: Role) {
  return (
    role === "administrateur" ||
    role === "validateur" ||
    role === "saisie"
  );
}

/** Rapprochement bancaire (pointage, relevés, comptes bancaires) */
export function canWriteBanque(role: Role) {
  return (
    role === "administrateur" ||
    role === "validateur" ||
    role === "tresorerie"
  );
}

/**
 * Module bonus RH — écriture type Préparateur, limitée aux agents / paiements
 * (pas un élargissement de toute la saisie pour les autres rôles).
 */
export function canWriteRh(role: Role) {
  return (
    role === "administrateur" ||
    role === "validateur" ||
    role === "saisie"
  );
}

/** Attacher / ouvrir des pièces jointes (saisie ou validation). */
export function canGererPieces(role: Role) {
  return canSaisirEcritures(role);
}

/** Exports CSV des états financiers (tous les rôles authentifiés autorisés en lecture). */
export function canExporterEtats(role: Role) {
  return isRole(role);
}
