/** URL API d’un démarrage local. Le live reste le défaut hors machine locale. */
export const API_LOCALE = "http://127.0.0.1:3000";
export const API_LIVE = "https://dinac.stickrdc.cd";

export function estHoteLocal(hostname: string | null | undefined): boolean {
  const h = String(hostname || "").trim().toLowerCase();
  return h === "127.0.0.1" || h === "localhost" || h === "::1";
}

export function estUrlApiLocale(apiUrl: string | null | undefined): boolean {
  try {
    const u = new URL(String(apiUrl || ""));
    return estHoteLocal(u.hostname);
  } catch {
    return false;
  }
}

export function apiUrlDemarrage(opts: {
  hostname?: string | null;
  port?: string | null;
  packaged?: boolean;
}): string {
  if (opts.packaged) return API_LIVE;
  if (estHoteLocal(opts.hostname)) return API_LOCALE;
  if (opts.port === "5179" || opts.port === "5180") return API_LOCALE;
  return API_LIVE;
}

export function libelleConnexionServeur(opts: {
  online: boolean;
  apiUrl?: string | null;
}): string {
  if (!opts.online) return "Hors ligne";
  if (estUrlApiLocale(opts.apiUrl)) return "Connecté au serveur local";
  return "Connecté au live";
}
