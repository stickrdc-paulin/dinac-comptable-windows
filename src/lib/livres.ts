/**
 * Deux jumeaux : livre d’exercice et livre réel. Mêmes écrans, mêmes règles.
 * Les utilisateurs réels sont communs. Un compte réel choisit le jumeau démo ou le jumeau réel.
 * Les comptes démo n’existent que dans le jumeau d’exercice : ils n’entrent pas dans le réel
 * et ne le paramètrent pas. Chaque jumeau a ses données et ses réglages. Le réel part vierge.
 * Un client natif qui ne déclare pas le livre n’écrit que dans le livre d’exercice.
 * Le livre réel n’accepte une écriture que d’une session réelle explicitement sur le livre réel.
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

/** En-tête envoyé par Windows et Android à jour. Un client ancien ne l’envoie pas. */
export const ENTETE_LIVRES = "x-dinac-livres";

export const MESSAGE_LIVRE_REEL_REFUSE =
  "Le livre réel n’accepte une écriture que d’une session réelle explicitement sur le livre réel.";

export const MESSAGE_PARAMETRAGE_REEL_REFUSE =
  "Le paramétrage du livre réel est réservé à un compte réel explicitement sur le livre réel.";

/** Comptes démo : pas de limite de sessions. Comptes réels : limite actuelle. */
export function sessionsIllimiteesPourLogin(
  login: string | null | undefined
): boolean {
  return estLoginDemo(login);
}

/** Paramétrer le livre réel : compte réel, livre déclaré, explicitement sur le réel. */
export function peutParametrerLivreReel(opts: {
  login: string | null | undefined;
  livre: LivreCode;
  livresDeclares: boolean;
  clientCategorie?: string | null;
}): boolean {
  return peutEcrireDansLivreReel(opts);
}

export function clientDeclareLivres(raw: unknown): boolean {
  if (raw === true || raw === 1) return true;
  const v = String(raw ?? "")
    .trim()
    .toLowerCase();
  return v === "1" || v === "true" || v === "oui" || v === "yes";
}

export function estClientNatif(categorie: string | null | undefined): boolean {
  const c = String(categorie || "")
    .trim()
    .toLowerCase();
  return (
    c === "windows" ||
    c === "android" ||
    c === "desktop" ||
    c === "mobile" ||
    c === "ios"
  );
}

/**
 * Livre réellement utilisé pour la session.
 * Compte démo : exercice.
 * Client natif sans livre déclaré : exercice, même si la session porte « reel ».
 * Sinon : le livre autorisé pour le compte.
 */
export function livreEffectifSession(opts: {
  login: string | null | undefined;
  livreSession: unknown;
  clientCategorie?: string | null;
  livresDeclares: boolean;
}): LivreCode {
  if (estLoginDemo(opts.login)) return LIVRE_EXERCICE;
  if (estClientNatif(opts.clientCategorie) && !opts.livresDeclares) {
    return LIVRE_EXERCICE;
  }
  return livreAutorisePourLogin(opts.login, opts.livreSession);
}

/** Le livre réel n’accepte une écriture que d’une session réelle explicitement dessus. */
export function peutEcrireDansLivreReel(opts: {
  login: string | null | undefined;
  livre: LivreCode;
  livresDeclares: boolean;
  clientCategorie?: string | null;
}): boolean {
  if (estLoginDemo(opts.login)) return false;
  if (estClientNatif(opts.clientCategorie) && !opts.livresDeclares) return false;
  if (!opts.livresDeclares) return false;
  return opts.livre === LIVRE_REEL;
}

/**
 * Refuse une écriture demandée dans le livre réel
 * quand la session n’est pas une session réelle explicitement sur ce livre.
 * Sans livre demandé, l’écriture suit le livre effectif (exercice pour un client ancien).
 */
export function refusEcritureLivreDemande(
  session: {
    login: string | null | undefined;
    livre: LivreCode;
    livresDeclares: boolean;
    clientCategorie?: string | null;
  },
  livreDemande: unknown
): string | null {
  const voulu = normaliserLivre(livreDemande);
  if (voulu !== LIVRE_REEL) return null;
  if (peutEcrireDansLivreReel(session)) return null;
  return MESSAGE_LIVRE_REEL_REFUSE;
}
