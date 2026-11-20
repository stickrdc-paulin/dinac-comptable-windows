export const TIERS_TYPES = [
  "fournisseur",
  "client",
  "agent",
  "prestataire",
  "autre",
] as const;

export type TiersType = (typeof TIERS_TYPES)[number];

export const TIERS_TYPE_LABELS: Record<TiersType, string> = {
  fournisseur: "Fournisseur",
  client: "Client",
  agent: "Agent",
  prestataire: "Prestataire de services",
  autre: "Autre",
};

/** Préfixe / numéro de compte collectif suggéré (OHADA / pratique DINAC) */
export const TIERS_COMPTE_SUGGERE: Record<TiersType, string> = {
  fournisseur: "401000",
  client: "411000",
  agent: "467000",
  prestataire: "401100",
  autre: "401000",
};

export function isTiersType(value: string): value is TiersType {
  return (TIERS_TYPES as readonly string[]).includes(value);
}
