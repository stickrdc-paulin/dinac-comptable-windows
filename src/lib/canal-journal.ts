/**
 * Canal unique des écritures DINAC.
 * Toute pièce future passe par la saisie d’écritures (journal unique)
 * ou par le sync hors ligne de cette même saisie.
 */

export const CANAL_JOURNAL = "journal" as const;

export type CanalEcriture = typeof CANAL_JOURNAL;

export const MESSAGE_HORS_CANAL =
  "Écriture refusée : toutes les pièces passent par la Saisie des écritures (journal unique). Cette porte ne poste plus.";

/** POST encore joignables hors UI, fermés côté serveur. */
export const PORTES_POST_HORS_CANAL = [
  "/api/tresorerie/recu-fonds",
  "/api/tresorerie/avance-logisticien",
  "/api/tresorerie/retour-avance",
  "/api/tresorerie/retour-caisse",
  "/api/tresorerie/reset",
  "/api/cloture-fonds",
  "/api/rh/paiements/comptabiliser",
] as const;

export function isPortePostHorsCanal(pathname: string): boolean {
  const path = String(pathname || "").split("?")[0];
  return (PORTES_POST_HORS_CANAL as readonly string[]).includes(path);
}

export function assertCanalJournal(canal: unknown): asserts canal is CanalEcriture {
  if (canal !== CANAL_JOURNAL) {
    throw new Error("CANAL_JOURNAL_REQUIS");
  }
}

export function throwHorsCanalJournal(): never {
  throw new Error("CANAL_JOURNAL_REQUIS");
}
