/**
 * Livres séparés : exercice (démo) et réel.
 * Les comptes démo restent dans le livre d’exercice.
 * Un compte réel arrive sur le livre réel et peut basculer en démo.
 */

export type LivreCode = "exercice" | "reel";

export const LIVRE_EXERCICE: LivreCode = "exercice";
export const LIVRE_REEL: LivreCode = "reel";

export const LOGINS_DEMO = [
  "admin",
  "validateur",
  "saisie1",
  "tresorerie",
  "lecture",
] as const;

/** Suivi réel : uniquement ce projet. */
export const PROJET_LIVRE_REEL = "PRJ-DN03";

/** Projets d’exercice, livre démo. */
export const PROJETS_LIVRE_EXERCICE = [
  "PRJ-ESSAI-LOGICIEL",
  "PRJ-ESSAI-CLOTURE",
  "PRJ-PANNEAUX-2026",
  "PRJ-ECOLES-2025",
  "PADI",
  "001",
  "78958",
  "TAS",
  "8999PEQ",
] as const;

export const LIVRE_LABELS: Record<LivreCode, string> = {
  exercice: "Livre d’exercice",
  reel: "Livre réel",
};

export function estLoginDemo(login: string | null | undefined): boolean {
  const voulu = String(login || "")
    .trim()
    .toLowerCase();
  return (LOGINS_DEMO as readonly string[]).includes(voulu);
}

export function peutChoisirLivre(login: string | null | undefined): boolean {
  return !estLoginDemo(login);
}

export function livreDefautPourLogin(login: string | null | undefined): LivreCode {
  return estLoginDemo(login) ? LIVRE_EXERCICE : LIVRE_REEL;
}

export function normaliserLivre(raw: unknown): LivreCode | null {
  const v = String(raw || "")
    .trim()
    .toLowerCase();
  if (v === LIVRE_EXERCICE || v === "demo" || v === "démo") return LIVRE_EXERCICE;
  if (v === LIVRE_REEL || v === "réel" || v === "real") return LIVRE_REEL;
  return null;
}

/** Un compte démo ne peut pas quitter le livre d’exercice. */
export function livreAutorisePourLogin(
  login: string | null | undefined,
  demande: unknown
): LivreCode {
  if (estLoginDemo(login)) return LIVRE_EXERCICE;
  return normaliserLivre(demande) || LIVRE_REEL;
}

/**
 * Classement d’un code projet.
 * PRJ-DN03 → réel. Les codes d’exercice listés → exercice.
 * Tout autre code déjà en base, hors suivi réel, reste dans le livre d’exercice.
 */
export function livreDuCodeProjet(code: string | null | undefined): LivreCode {
  const c = String(code || "")
    .trim()
    .toUpperCase();
  if (c === PROJET_LIVRE_REEL) return LIVRE_REEL;
  return LIVRE_EXERCICE;
}

export function projetAppartientAuLivre(
  code: string | null | undefined,
  livre: LivreCode
): boolean {
  return livreDuCodeProjet(code) === livre;
}
