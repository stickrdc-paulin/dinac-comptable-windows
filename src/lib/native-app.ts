export type NativePlatform = "windows" | "android" | "other";

export const NATIVE_APP = {
  scheme: "dinac",
  openPath: "open",
  windowsDownload:
    "https://github.com/stickrdc-paulin/dinac-comptable-windows/releases/latest/download/DINAC-Comptable-Setup.exe",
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

export function nativeOpenUrl(platform: NativePlatform): string {
  if (platform === "android") {
    // Intent fallback ouvre le Play/install si le package n'existe pas ;
    // le schéma custom suffit si l'app est installée.
    return `intent://${NATIVE_APP.openPath}#Intent;scheme=${NATIVE_APP.scheme};package=${NATIVE_APP.androidPackage};S.browser_fallback_url=${encodeURIComponent(NATIVE_APP.androidDownload)};end`;
  }
  if (platform === "windows") {
    return `${NATIVE_APP.scheme}://${NATIVE_APP.openPath}`;
  }
  return "";
}

export function nativeSchemeUrl(): string {
  return `${NATIVE_APP.scheme}://${NATIVE_APP.openPath}`;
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
