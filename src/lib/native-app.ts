export type NativePlatform = "windows" | "android" | "other";

export const NATIVE_APP = {
  scheme: "dinac",
  openPath: "open",
  /**
   * Toujours la **dernière Release publiée** (`/releases/latest/…`).
   * Alias `DINAC-Comptable-Setup.exe` re-uploadé à chaque tag — jamais un numéro de version figé.
   * Quand Stick désignera une « stable » distincte, brancher un autre canal ici.
   */
  windowsDownload:
    "https://github.com/stickrdc-paulin/dinac-comptable-windows/releases/latest/download/DINAC-Comptable-Setup.exe",
  /** Feed electron-updater = même canal latest. */
  windowsLatestYml:
    "https://github.com/stickrdc-paulin/dinac-comptable-windows/releases/latest/download/latest.yml",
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

/** Ouvre l’app déjà installée (deep link) — jamais pour une MAJ APK. */
export function nativeOpenUrl(
  platform: NativePlatform,
  query?: Record<string, string>
): string {
  const schemeUrl = nativeSchemeUrl(query);
  if (platform === "android") {
    const pathAndQuery = schemeUrl.replace(`${NATIVE_APP.scheme}://`, "");
    return `intent://${pathAndQuery}#Intent;scheme=${NATIVE_APP.scheme};package=${NATIVE_APP.androidPackage};end`;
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

/**
 * Intent Android VIEW sur l’APK HTTPS (installer / remplacer).
 * Pas de scheme dinac:// — sinon l’ancienne app se lance.
 */
export function androidApkInstallUrl(
  apkUrl: string = NATIVE_APP.androidDownload
): string {
  const https = apkUrl.replace(/^https:\/\//i, "");
  return (
    `intent://${https}` +
    `#Intent;scheme=https;` +
    `action=android.intent.action.VIEW;` +
    `type=application/vnd.android.package-archive;` +
    `S.browser_fallback_url=${encodeURIComponent(apkUrl)};` +
    `end`
  );
}

/** URL à utiliser pour forcer téléchargement / install (pas deep link). */
export function installOrUpdateUrl(platform: NativePlatform): string {
  if (platform === "android") return androidApkInstallUrl(NATIVE_APP.androidDownload);
  return downloadUrlFor(platform);
}

export function platformLabel(platform: NativePlatform): string {
  if (platform === "android") return "Android";
  if (platform === "windows") return "Windows";
  return "poste";
}

/**
 * Sonde si l’app semble installée (deep link).
 * Ne doit PAS être utilisé pour déclencher un téléchargement APK.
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

    const timer = window.setTimeout(() => finish(false), timeoutMs);
  });
}

/** Ouvre l’app installée (éventuellement avec handoff session). */
export function openNativeApp(
  platform: NativePlatform,
  query?: Record<string, string>
) {
  if (typeof window === "undefined") return;
  const url = nativeOpenUrl(platform, query) || nativeSchemeUrl(query);
  window.location.href = url;
}

/** Télécharge / installe la dernière version (APK ou Setup) — jamais dinac://. */
export function downloadOrUpdateNative(platform: NativePlatform) {
  if (typeof window === "undefined") return;
  const url = installOrUpdateUrl(platform);
  if (!url) return;
  // <a> explicite : plus fiable qu’un simple location.href (popup blockers / SPA).
  const a = document.createElement("a");
  a.href = url;
  a.rel = "noopener noreferrer";
  a.target = "_blank";
  if (platform === "windows") {
    a.download = "DINAC-Comptable-Setup.exe";
  }
  document.body.appendChild(a);
  a.click();
  a.remove();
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
  openNativeApp(platform, query);
}
