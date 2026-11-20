export const RH_AGENT_TYPES = ["agent", "fonctionnaire"] as const;
export type RhAgentType = (typeof RH_AGENT_TYPES)[number];

export const RH_AGENT_TYPE_LABELS: Record<RhAgentType, string> = {
  agent: "Agent",
  fonctionnaire: "Fonctionnaire",
};

export const RH_ELEMENT_TYPES = ["salaire", "prime", "autre"] as const;
export type RhElementType = (typeof RH_ELEMENT_TYPES)[number];

export const RH_ELEMENT_TYPE_LABELS: Record<RhElementType, string> = {
  salaire: "Salaire",
  prime: "Prime",
  autre: "Autre",
};

export const RH_STATUTS = ["prepare", "valide", "paye", "annule"] as const;
export type RhStatut = (typeof RH_STATUTS)[number];

export const RH_STATUT_LABELS: Record<RhStatut, string> = {
  prepare: "Préparé",
  valide: "Validé",
  paye: "Payé",
  annule: "Annulé",
};

export function isRhAgentType(v: string): v is RhAgentType {
  return (RH_AGENT_TYPES as readonly string[]).includes(v);
}

export function isRhElementType(v: string): v is RhElementType {
  return (RH_ELEMENT_TYPES as readonly string[]).includes(v);
}

export function isRhStatut(v: string): v is RhStatut {
  return (RH_STATUTS as readonly string[]).includes(v);
}

/** Période attendue : YYYY-MM */
export function isPeriodeRh(v: string) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
}
