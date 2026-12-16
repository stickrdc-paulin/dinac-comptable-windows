/** Origine publique derrière reverse-proxy (évite 0.0.0.0:3000). */
export function publicOrigin(req: Request): string {
  const env = process.env.DINAC_PUBLIC_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (env) {
    try {
      return new URL(env).origin;
    } catch {
      /* ignore */
    }
  }
  const xfProto = req.headers.get("x-forwarded-proto") || "https";
  const xfHost =
    req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (xfHost) {
    return `${xfProto.split(",")[0].trim()}://${xfHost.split(",")[0].trim()}`;
  }
  return new URL(req.url).origin;
}
