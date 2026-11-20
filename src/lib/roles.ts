export const ROLES = [
  "administrateur",
  "validateur",
  "saisie",
  "consultation",
] as const;

export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  administrateur: "Administrateur",
  validateur: "Validateur",
  saisie: "Saisie",
  consultation: "Consultation",
};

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

export function canWriteMetier(role: Role) {
  return (
    role === "administrateur" ||
    role === "validateur" ||
    role === "saisie"
  );
}
