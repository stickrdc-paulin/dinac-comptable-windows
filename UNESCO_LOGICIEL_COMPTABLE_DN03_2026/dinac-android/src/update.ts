import { App as CapApp } from "@capacitor/app";
import { Preferences } from "@capacitor/preferences";

const GITHUB_LATEST =
  "https://api.github.com/repos/stickrdc-paulin/dinac-comptable-android/releases/latest";
const APK_LATEST =
  "https://github.com/stickrdc-paulin/dinac-comptable-android/releases/latest/download/DINAC-Comptable.apk";
const SKIP_KEY = "dinac.update.skip";
const CHECK_KEY = "dinac.update.lastCheck";

export type UpdateInfo = {
  current: string;
  latest: string;
  apkUrl: string;
  releaseUrl: string;
  notes?: string;
};

function parseVer(v: string): number[] {
  return String(v || "")
    .replace(/^v/i, "")
    .split(/[.+-]/)
    .map((p) => parseInt(p, 10) || 0);
}

/** true si remote > local */
export function isNewer(remote: string, local: string): boolean {
  const a = parseVer(remote);
  const b = parseVer(local);
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x > y) return true;
    if (x < y) return false;
  }
  return false;
}

export async function getLocalVersion(): Promise<string> {
  try {
    const info = await CapApp.getInfo();
    if (info?.version) return info.version;
  } catch {
    /* web preview */
  }
  return String((import.meta as any).env?.VITE_APP_VERSION || "0.0.0");
}

export async function fetchLatestRelease(): Promise<UpdateInfo | null> {
  const current = await getLocalVersion();
  const res = await fetch(GITHUB_LATEST, {
    headers: { Accept: "application/vnd.github+json" },
  });
  if (!res.ok) return null;
  const data = await res.json();
  const tag = String(data.tag_name || data.name || "").replace(/^v/i, "");
  if (!tag) return null;
  const assets: { name?: string; browser_download_url?: string }[] =
    data.assets || [];
  const apk =
    assets.find((a) => a.name === "DINAC-Comptable.apk") ||
    assets.find((a) => /\.apk$/i.test(a.name || "")) ||
    null;
  return {
    current,
    latest: tag,
    apkUrl: apk?.browser_download_url || APK_LATEST,
    releaseUrl: data.html_url || APK_LATEST,
    notes: typeof data.body === "string" ? data.body.slice(0, 280) : undefined,
  };
}

async function wasSkipped(latest: string): Promise<boolean> {
  const { value } = await Preferences.get({ key: SKIP_KEY });
  return value === latest;
}

export async function skipVersion(latest: string) {
  await Preferences.set({ key: SKIP_KEY, value: latest });
}

async function markChecked() {
  await Preferences.set({ key: CHECK_KEY, value: String(Date.now()) });
}

/**
 * Vérifie GitHub latest. Retourne UpdateInfo si une MAJ est proposée
 * (et pas déjà « Plus tard » pour cette version).
 */
export async function checkForUpdate(opts?: {
  /** Ignore le throttle 30 min (pas le « Plus tard ») */
  force?: boolean;
}): Promise<UpdateInfo | null> {
  try {
    if (!opts?.force) {
      const { value } = await Preferences.get({ key: CHECK_KEY });
      const last = Number(value || 0);
      // Évite de spammer l’API si check < 30 min (sauf force)
      if (last && Date.now() - last < 30 * 60 * 1000) {
        return null;
      }
    }
    const info = await fetchLatestRelease();
    await markChecked();
    if (!info) return null;
    if (!isNewer(info.latest, info.current)) return null;
    // « Plus tard » : ne plus proposer cette version jusqu’à la suivante
    if (await wasSkipped(info.latest)) return null;
    return info;
  } catch {
    return null;
  }
}

export function openApkDownload(url: string) {
  // Intent VIEW sur l’APK HTTPS (installer / remplacer) — pas dinac://
  const https = url.replace(/^https:\/\//i, "");
  const intent =
    `intent://${https}` +
    `#Intent;scheme=https;` +
    `action=android.intent.action.VIEW;` +
    `type=application/vnd.android.package-archive;` +
    `S.browser_fallback_url=${encodeURIComponent(url)};` +
    `end`;
  try {
    window.location.href = intent;
  } catch {
    window.location.href = url;
  }
  // Fallback navigateur
  try {
    const a = document.createElement("a");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch {
    /* ignore */
  }
}
