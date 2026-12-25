/** Origines autorisées pour les clients natifs et le Vite local. */
const ALLOWED_ORIGINS = new Set([
  "https://localhost",
  "http://localhost",
  "capacitor://localhost",
  "ionic://localhost",
  "https://dinac.stickrdc.cd",
]);

export function corsOriginFromHeader(origin: string | null): string | null {
  if (!origin) return null;
  if (ALLOWED_ORIGINS.has(origin)) return origin;
  if (
    /^(https?|capacitor|ionic):\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(
      origin
    )
  ) {
    return origin;
  }
  if (origin === "null") return "*";
  return null;
}
