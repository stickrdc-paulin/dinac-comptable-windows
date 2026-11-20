export const ROLES = [
  "administrateur",
  "validateur",
  "saisie",
  "tresorerie",
  "consultation",
] as const;

export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  administrateur: "Administrateur",
  validateur: "Validateur",
  saisie: "Saisie",
  tresorerie: "Trésorerie",
  consultation: "Consultation",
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
      "Pilotage complet de l’application et des 5 comptes nominatifs.",
    peut: [
      "Tout ce que les autres rôles peuvent faire",
      "Gérer le plan comptable",
      "Changer le rôle des utilisateurs (upgrade / downgrade)",
      "Exporter les données et consulter toute la traçabilité",
    ],
    nePeutPas: [
      "Créer plus de 5 utilisateurs (plafond DAO)",
      "Modifier la marque ou les licences hors périmètre STICK",
    ],
  },
  validateur: {
    resume:
      "Contrôle métier : paramétrage et saisie, sans gestion des comptes utilisateurs.",
    peut: [
      "Créer / modifier le plan comptable",
      "Saisir et consulter les écritures, journaux, grand livre, balance",
      "Gérer tiers, banque, états et exports métier",
    ],
    nePeutPas: [
      "Changer le rôle d’un autre utilisateur",
      "Administrer la liste des comptes nominatifs",
    ],
  },
  saisie: {
    resume: "Opérateur de saisie quotidienne — pas de paramétrage du plan.",
    peut: [
      "Saisir des écritures équilibrées",
      "Créer / modifier des tiers",
      "Consulter journaux, grand livre, balance, états et banque (lecture)",
    ],
    nePeutPas: [
      "Modifier le plan comptable",
      "Pointer ou importer un relevé bancaire (rôle Trésorerie)",
      "Changer les rôles ou droits des utilisateurs",
    ],
  },
  tresorerie: {
    resume:
      "Trésorerie / banque : rapprochement et pointage — distinct de la saisie d’écritures.",
    peut: [
      "Créer un compte bancaire, importer un relevé CSV",
      "Pointer / dépointer les mouvements bancaires",
      "Consulter journaux, grand livre, balance, états et tiers (lecture)",
    ],
    nePeutPas: [
      "Saisir ou modifier une écriture comptable",
      "Créer / modifier des tiers ou le plan comptable",
      "Changer les rôles utilisateurs",
    ],
  },
  consultation: {
    resume: "Lecture seule — contrôle et reporting sans écriture.",
    peut: [
      "Consulter plan, écritures, journaux, grand livre, balance",
      "Consulter tiers, banque, états et traçabilité",
      "Télécharger les exports CSV (lecture)",
    ],
    nePeutPas: [
      "Saisir ou modifier une écriture",
      "Créer un tiers, pointer la banque, changer un rôle",
      "Modifier le plan comptable",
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

export function canManageUsers(role: Role) {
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
