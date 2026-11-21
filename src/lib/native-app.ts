export type NativePlatform = "windows" | "android" | "other";

export const NATIVE_APP = {
  scheme: "dinac",
  openPath: "open",
  windowsDownload:
    "https://github.com/stickrdc-paulin/dinac-comptable-windows/releases/latest/download/DINAC-Comptable-Setup-0.1.5.exe",
  androidDownload:
    "https://github.com/stickrdc-paulin/dinac-comptable-android/releases/latest/download/DINAC-Comptable.apk",
  windowsReleases:
    "https://github.com/stickrdc-paulin/dinac-comptable-windows/releases/latest",
  androidReleases:
    "https://github.com/stickrdc-paulin/dinac-comptable-android/releases/latest",
  androidPackage: "cd.stickrdc.dinac.android",
  choiceKey: "dinac-app-choice-v1",
} as const;

export function detectNativePlatform(
  ua = typeof navigator !== "undefined" ? navigator.userAgent : ""
): NativePlatform {
  const s = ua || "";
  if (/Android/i.test(s)) return "android";
  if (/Windows NT|Win64|WOW64|Windows /i.test(s)) return "windows";
  return "other";
}

export function nativeSchemeUrl(query?: Record<string, string>): string {
  const qs = query
    ? "?" +
      Object.entries(query)
        .filter(([, v]) => v != null && v !== "")
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join("&")
    : "";
  return `${NATIVE_APP.scheme}://${NATIVE_APP.openPath}${qs}`;
}

export function nativeOpenUrl(
  platform: NativePlatform,
  query?: Record<string, string>
): string {
  const schemeUrl = nativeSchemeUrl(query);
  if (platform === "android") {
    // Intent : ouvre l’app si installée, sinon fallback APK.
    const pathAndQuery = schemeUrl.replace(`${NATIVE_APP.scheme}://`, "");
    return `intent://${pathAndQuery}#Intent;scheme=${NATIVE_APP.scheme};package=${NATIVE_APP.androidPackage};S.browser_fallback_url=${encodeURIComponent(NATIVE_APP.androidDownload)};end`;
  }
  if (platform === "windows") {
    return schemeUrl;
  }
  return "";
}

export function downloadUrlFor(platform: NativePlatform): string {
  if (platform === "android") return NATIVE_APP.androidDownload;
  if (platform === "windows") return NATIVE_APP.windowsDownload;
  return "";
}

export function platformLabel(platform: NativePlatform): string {
  if (platform === "android") return "Android";
  if (platform === "windows") return "Windows";
  return "poste";
}

/**
 * Tente d'ouvrir l'app native. Retourne true si le focus quitte la page
 * (signe probable d'installation). Indétectable → false (fallback téléchargement).
 */
export function probeNativeAppInstalled(
  platform: NativePlatform,
  timeoutMs = 1600
): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (platform === "other") return Promise.resolve(false);

  const schemeUrl = nativeSchemeUrl();

  return new Promise((resolve) => {
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      cleanup();
      resolve(ok);
    };

    const onHide = () => finish(true);
    const cleanup = () => {
      window.removeEventListener("blur", onHide);
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVis);
      if (timer) window.clearTimeout(timer);
      if (iframe?.parentNode) iframe.parentNode.removeChild(iframe);
    };

    const onVis = () => {
      if (document.hidden) finish(true);
    };

    window.addEventListener("blur", onHide);
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVis);

    const iframe = document.createElement("iframe");
    iframe.style.display = "none";
    iframe.setAttribute("aria-hidden", "true");
    iframe.src = schemeUrl;
    document.body.appendChild(iframe);

    // Android Chrome : tenter aussi location en parallèle soft (sans quitter si échec)
    if (platform === "android") {
      try {
        const a = document.createElement("a");
        a.href = schemeUrl;
        a.style.display = "none";
        document.body.appendChild(a);
        a.click();
        a.remove();
      } catch {
        /* ignore */
      }
    }

    const timer = window.setTimeout(() => finish(false), timeoutMs);
  });
}

/** Ouvre l’app avec un Bearer de handoff (session web → native). */
export function openNativeWithSession(
  platform: NativePlatform,
  token: string,
  expireLe?: string
) {
  if (typeof window === "undefined" || !token) return;
  const query: Record<string, string> = { token };
  if (expireLe) query.expire_le = expireLe;
  const url =
    platform === "android"
      ? nativeOpenUrl("android", query)
      : nativeSchemeUrl(query);
  window.location.href = url;
}
