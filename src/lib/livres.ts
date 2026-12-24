/**
 * Livres séparés : exercice (démo) et réel.
 * Les comptes démo restent dans le livre d’exercice.
 * Un compte réel arrive sur le livre réel, vierge au départ, et peut basculer en démo.
 * Les données déjà en base restent dans le livre d’exercice.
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

/** Projets déjà présents pendant la phase d’exercices. Ils restent dans le livre d’exercice. */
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
  "PRJ-DN03",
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
 * Classement d’un code projet déjà en base.
 * Tant que le livre réel est vierge, tout projet existant reste dans le livre d’exercice,
 * y compris PRJ-DN03. Un projet créé ensuite dans le livre réel porte le livre de la session.
 */
export function livreDuCodeProjet(code: string | null | undefined): LivreCode {
  void code;
  return LIVRE_EXERCICE;
}

export function projetAppartientAuLivre(
  code: string | null | undefined,
  livre: LivreCode
): boolean {
  return livreDuCodeProjet(code) === livre;
}
