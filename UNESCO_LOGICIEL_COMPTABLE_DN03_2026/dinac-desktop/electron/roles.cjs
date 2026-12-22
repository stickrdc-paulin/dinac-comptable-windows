/**
 * Droits offline Windows — alignés sur dinac-comptable/src/lib/roles.ts
 * Clés techniques stables (DB / API). Libellés métier Stick.
 */

const ROLES = [
  "administrateur",
  "validateur",
  "saisie",
  "tresorerie",
  "consultation",
];

const ROLE_LABELS = {
  administrateur: "Ordonnateur",
  validateur: "Validateur",
  saisie: "Préparateur",
  tresorerie: "Vérificateur",
  consultation: "Lecteur",
};

const ROLE_GUIDES = {
  administrateur: {
    resume:
      "Ordonnateur — pilotage complet et 5 comptes nominatifs (plafond DAO).",
    peut: [
      "Tout ce que les autres rôles peuvent faire",
      "Gérer le plan comptable et les utilisateurs",
      "Module RH bonus (agents / paiements)",
      "Exporter et consulter toute la traçabilité",
    ],
    nePeutPas: [
      "Créer plus de 5 utilisateurs (plafond DAO)",
      "Modifier la marque ou les licences hors périmètre STICK",
    ],
  },
  validateur: {
    resume:
      "Validateur — contrôle métier et paramétrage, sans gestion des comptes nominatifs.",
    peut: [
      "Créer / modifier le plan comptable",
      "Saisir et consulter écritures, journaux, grand livre, balance",
      "Gérer tiers, banque, états et exports métier",
      "Module RH bonus (agents / paiements)",
    ],
    nePeutPas: [
      "Changer le rôle d’un autre utilisateur",
      "Administrer la liste des comptes nominatifs",
    ],
  },
  saisie: {
    resume:
      "Préparateur — prépare les écritures et les éléments RH agents (pas le plan ni la banque).",
    peut: [
      "Préparer des écritures équilibrées",
      "Créer / modifier des tiers",
      "Module RH bonus : agents et préparation des paiements (uniquement ce module)",
      "Consulter journaux, grand livre, balance, états et banque (lecture)",
    ],
    nePeutPas: [
      "Modifier le plan comptable",
      "Pointer ou importer un relevé bancaire (rôle Vérificateur)",
      "Changer les rôles ou droits des utilisateurs",
    ],
  },
  tresorerie: {
    resume:
      "Vérificateur — rapprochement bancaire / pointage, distinct de la préparation d’écritures.",
    peut: [
      "Créer un compte bancaire, importer un relevé CSV",
      "Pointer / dépointer les mouvements bancaires",
      "Consulter journaux, grand livre, balance, états, tiers et RH (lecture)",
    ],
    nePeutPas: [
      "Saisir ou modifier une écriture comptable",
      "Créer / modifier des tiers ou le plan comptable",
      "Préparer les paiements RH (Préparateur / Validateur / Ordonnateur)",
      "Changer les rôles utilisateurs",
    ],
  },
  consultation: {
    resume: "Lecteur — consultation seule, sans écriture ni préparation RH.",
    peut: [
      "Consulter plan, écritures, journaux, grand livre, balance",
      "Consulter tiers, banque, RH, états et traçabilité",
      "Télécharger les exports CSV (lecture)",
    ],
    nePeutPas: [
      "Saisir ou modifier une écriture",
      "Créer un tiers, pointer la banque, changer un rôle",
      "Préparer ou valider les paiements RH",
      "Modifier le plan comptable",
    ],
  },
};

function isRole(value) {
  return ROLES.includes(value);
}

function canWriteComptes(role) {
  return role === "administrateur" || role === "validateur";
}

function canSaisirEcritures(role) {
  return (
    role === "administrateur" ||
    role === "validateur" ||
    role === "saisie"
  );
}

function canManageUsers(role) {
  return role === "administrateur";
}

function canWriteMetier(role) {
  return (
    role === "administrateur" ||
    role === "validateur" ||
    role === "saisie"
  );
}

function canWriteBanque(role) {
  return (
    role === "administrateur" ||
    role === "validateur" ||
    role === "tresorerie"
  );
}

function canWriteRh(role) {
  return (
    role === "administrateur" ||
    role === "validateur" ||
    role === "saisie"
  );
}

function canGererPieces(role) {
  return canSaisirEcritures(role);
}

function canExporterEtats(role) {
  return isRole(role);
}

/** Taux de change : Ordonnateur uniquement (comme le web). */
function canWriteTaux(role) {
  return role === "administrateur";
}

/** Budget prévisionnel : Ordonnateur / Validateur. */
function canWriteBudget(role) {
  return role === "administrateur" || role === "validateur";
}

const DROIT_INSUFFISANT = "Droit insuffisant pour cette action.";

/**
 * Visibilité menu latéral — masque les entrées sans droit d’écriture
 * quand le module n’a d’intérêt que pour l’écriture (saisie, admin users).
 * Les écrans de consultation restent visibles pour tous.
 */
function canOpenModule(role, moduleId) {
  switch (moduleId) {
    case "accueil":
    case "aide":
    case "a-propos":
    case "journaux":
    case "grand-livre":
    case "balance":
    case "etats":
    case "tracabilite":
    case "export":
    case "plan":
    case "auxiliaire":
    case "banque":
    case "parametres-change":
    case "parametres-budget":
    case "parametres-rh":
    case "rh":
      return true;
    case "ecritures":
      // Lecteur / Vérificateur : pas d’entrée saisie (consultation via journaux / GL)
      return canSaisirEcritures(role);
    case "utilisateurs":
      return canManageUsers(role);
    default:
      return true;
  }
}

module.exports = {
  ROLES,
  ROLE_LABELS,
  ROLE_GUIDES,
  DROIT_INSUFFISANT,
  isRole,
  canWriteComptes,
  canSaisirEcritures,
  canManageUsers,
  canWriteMetier,
  canWriteBanque,
  canWriteRh,
  canGererPieces,
  canExporterEtats,
  canWriteTaux,
  canWriteBudget,
  canOpenModule,
};
