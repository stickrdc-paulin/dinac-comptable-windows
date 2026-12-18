/**
 * Domaines e-mail autorisés pour la création / demande de compte DINAC.
 *
 * Confirmé dans les docs marché / mails DINAC-UNESCO (DAO, brouillons) :
 * adresses du type `…@unesco.org` uniquement — pas de variante locale
 * type `@unesco.cd` dans le corpus Stick. Sous-domaines `*.unesco.org`
 * acceptés par précaution (sites officiels UNESCO).
 *
 * Les comptes démo (login/mot de passe, sans e-mail Google) ne passent
 * pas par ce filtre.
 */

export const UNESCO_EMAIL_DOMAINS = ["unesco.org"] as const;

export const UNESCO_EMAIL_REFUS_MESSAGE =
  "Seules les adresses e-mail UNESCO (@unesco.org) peuvent demander un compte. " +
  "Utilisez votre adresse professionnelle UNESCO, ou connectez-vous avec un compte démo ci-dessous.";

export function emailDomain(email: string): string | null {
  const normalized = String(email || "")
    .trim()
    .toLowerCase();
  const at = normalized.lastIndexOf("@");
  if (at < 1 || at === normalized.length - 1) return null;
  return normalized.slice(at + 1);
}

/** True si le domaine est unesco.org ou un sous-domaine (ex. bureau.unesco.org). */
export function isUNESCOEmail(email: string): boolean {
  const domain = emailDomain(email);
  if (!domain) return false;
  for (const allowed of UNESCO_EMAIL_DOMAINS) {
    if (domain === allowed || domain.endsWith(`.${allowed}`)) return true;
  }
  return false;
}
