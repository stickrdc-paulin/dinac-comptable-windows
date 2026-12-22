export const TIERS_TYPES = [
  "fournisseur",
  "client",
  "agent",
  "prestataire",
  "autre",
] as const;

export type TiersType = (typeof TIERS_TYPES)[number];

/** Types encore proposés à l’ajout. Le personnel se crée dans la RH, plus dans l’Auxiliaire. */
export const TIERS_TYPES_AJOUT = [
  "fournisseur",
  "client",
  "prestataire",
  "autre",
] as const;

export type TiersTypeAjout = (typeof TIERS_TYPES_AJOUT)[number];

export const REFUS_AJOUT_TIERS_AGENT =
  "L’Auxiliaire n’ajoute plus de personnel. La fiche se crée dans Paramètres RH ou dans RH — paiements des salaires.";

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

export function isTiersTypeAjout(value: string): value is TiersTypeAjout {
  return (TIERS_TYPES_AJOUT as readonly string[]).includes(value);
}

/** Un tiers Agent déjà enregistré reste lisible. Un nouveau type Agent est refusé. */
export function refusTypeTiersEcriture(
  typeDemande: string,
  typeActuel?: string | null
): string | null {
  if (typeDemande !== "agent") return null;
  if (String(typeActuel || "") === "agent") return null;
  return REFUS_AJOUT_TIERS_AGENT;
}

/** Préfixe de la série automatique, séparée pour chaque type. */
export const TIERS_CODE_PREFIXE: Record<TiersType, string> = {
  fournisseur: "F",
  client: "C",
  agent: "A",
  prestataire: "P",
  autre: "AU",
};

/**
 * Prochain code du type : le numéro suit le plus haut déjà pris dans la série
 * de ce type. Un code déjà utilisé, même par un autre type, est sauté.
 * Les fiches existantes ne sont pas renumérotées.
 */
export function prochainCodeTiers(
  typeTiers: string,
  fiches: { code?: string | null; type_tiers?: string | null }[]
): string {
  const type = isTiersType(typeTiers) ? typeTiers : "autre";
  const prefixe = TIERS_CODE_PREFIXE[type];
  const pris = new Set(
    fiches.map((f) => String(f.code || "").trim().toUpperCase()).filter(Boolean)
  );
  let max = 0;
  let largeur = 3;
  const motif = new RegExp(`^${prefixe}(\\d+)$`);
  for (const fiche of fiches) {
    if (String(fiche.type_tiers || "") !== type) continue;
    const code = String(fiche.code || "").trim().toUpperCase();
    const m = code.match(motif);
    if (!m) continue;
    const n = Number(m[1]);
    if (n > max) {
      max = n;
      largeur = Math.max(3, m[1].length);
    }
  }
  let suivant = max + 1;
  let code = `${prefixe}${String(suivant).padStart(largeur, "0")}`;
  while (pris.has(code)) {
    suivant += 1;
    code = `${prefixe}${String(suivant).padStart(largeur, "0")}`;
  }
  return code;
}
