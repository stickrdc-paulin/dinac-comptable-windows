import { App as CapApp } from "@capacitor/app";
import { Filesystem, Directory } from "@capacitor/filesystem";
import { Preferences } from "@capacitor/preferences";

const GITHUB_LATEST =
  "https://api.github.com/repos/stickrdc-paulin/dinac-comptable-android/releases/latest";
const APK_LATEST =
  "https://github.com/stickrdc-paulin/dinac-comptable-android/releases/latest/download/DINAC-Comptable.apk";
const SKIP_KEY = "dinac.update.skip";
const CHECK_KEY = "dinac.update.lastCheck";
const LAST_VER_KEY = "dinac.update.lastSeenVersion";
const CACHE_APK = "DINAC-Comptable-update.apk";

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

export async function clearSkip() {
  await Preferences.remove({ key: SKIP_KEY });
}

async function markChecked() {
  await Preferences.set({ key: CHECK_KEY, value: String(Date.now()) });
}

async function deleteQuiet(
  path: string,
  directory: Directory
): Promise<boolean> {
  try {
    await Filesystem.deleteFile({ path, directory });
    return true;
  } catch {
    return false;
  }
}

async function deleteMatching(
  directory: Directory,
  folder: string,
  re: RegExp
): Promise<number> {
  let n = 0;
  try {
    const { files } = await Filesystem.readdir({
      path: folder || "",
      directory,
    });
    for (const f of files || []) {
      const name = typeof f === "string" ? f : (f as { name?: string }).name || "";
      if (!re.test(name)) continue;
      const p = folder ? `${folder}/${name}` : name;
      if (await deleteQuiet(p, directory)) n++;
    }
  } catch {
    /* pas d’accès */
  }
  return n;
}

/**
 * Supprime les APK de mise à jour (cache app + téléchargements connus)
 * pour ne pas encombrer le stockage après install/MAJ.
 */
export async function cleanupUpdateArtifacts(): Promise<{ removed: number }> {
  let removed = 0;
  removed += (await deleteQuiet(CACHE_APK, Directory.Cache)) ? 1 : 0;
  removed += (await deleteQuiet(CACHE_APK, Directory.ExternalCache)) ? 1 : 0;
  removed += await deleteMatching(Directory.Cache, "", /DINAC.*\.apk$/i);
  removed += await deleteMatching(Directory.ExternalCache, "", /DINAC.*\.apk$/i);
  // Téléchargements système (si permission / scoped storage le permet)
  removed += await deleteMatching(Directory.ExternalStorage, "Download", /DINAC.*\.apk$/i);
  removed += await deleteMatching(Directory.ExternalStorage, "Downloads", /DINAC.*\.apk$/i);
  removed += await deleteMatching(Directory.Documents, "", /DINAC.*\.apk$/i);
  return { removed };
}

/**
 * Au démarrage : si la version installée a changé (MAJ faite), nettoyer
 * les APK orphelins et réinitialiser le « Plus tard ».
 */
export async function onAppLaunchCleanup(): Promise<void> {
  const current = await getLocalVersion();
  const { value: last } = await Preferences.get({ key: LAST_VER_KEY });
  if (last && last !== current) {
    await cleanupUpdateArtifacts();
    const { value: skipped } = await Preferences.get({ key: SKIP_KEY });
    if (skipped && !isNewer(skipped, current)) {
      await clearSkip();
    }
  }
  // Toujours tenter un ménage léger du cache MAJ
  await cleanupUpdateArtifacts();
  await Preferences.set({ key: LAST_VER_KEY, value: current });
}

/**
 * Vérifie GitHub latest.
 * - force : ignore le throttle 30 min
 * - ignoreSkip : ignore « Plus tard » (vérification manuelle)
 */
export async function checkForUpdate(opts?: {
  force?: boolean;
  ignoreSkip?: boolean;
}): Promise<UpdateInfo | null> {
  try {
    if (!opts?.force && !opts?.ignoreSkip) {
      const { value } = await Preferences.get({ key: CHECK_KEY });
      const last = Number(value || 0);
      if (last && Date.now() - last < 30 * 60 * 1000) {
        return null;
      }
    }
    const info = await fetchLatestRelease();
    await markChecked();
    if (!info) return null;
    if (!isNewer(info.latest, info.current)) return null;
    if (!opts?.ignoreSkip && (await wasSkipped(info.latest))) return null;
    return info;
  } catch {
    return null;
  }
}

/** Résultat explicite pour le bouton manuel (à jour / disponible / erreur). */
export async function manualCheck(): Promise<{
  status: "up-to-date" | "available" | "error";
  info?: UpdateInfo;
  erreur?: string;
}> {
  try {
    const info = await fetchLatestRelease();
    await markChecked();
    if (!info) return { status: "error", erreur: "Impossible de joindre GitHub Releases." };
    if (!isNewer(info.latest, info.current)) {
      return { status: "up-to-date", info };
    }
    return { status: "available", info };
  } catch (e) {
    return {
      status: "error",
      erreur: e instanceof Error ? e.message : "Échec vérification",
    };
  }
}

function openHttpsApk(url: string) {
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
}

/**
 * Télécharge l’APK dans le cache app (pas Téléchargements), ouvre l’installateur,
 * puis programme le ménage au prochain lancement.
 */
export async function openApkDownload(url: string): Promise<void> {
  try {
    await cleanupUpdateArtifacts();
    const result = await Filesystem.downloadFile({
      url,
      path: CACHE_APK,
      directory: Directory.Cache,
      recursive: true,
    });
    const localPath = result.path || CACHE_APK;
    let uri = localPath;
    try {
      const got = await Filesystem.getUri({
        path: CACHE_APK,
        directory: Directory.Cache,
      });
      if (got?.uri) uri = got.uri;
    } catch {
      /* keep path */
    }
    // Intent FILE / content
    try {
      const pathPart = uri.replace(/^file:\/\//i, "").replace(/^content:\/\//i, "");
      if (uri.startsWith("content://") || uri.startsWith("file://")) {
        const intent =
          `intent://${pathPart.replace(/^\/+/, "")}` +
          `#Intent;scheme=${uri.startsWith("content://") ? "content" : "file"};` +
          `action=android.intent.action.VIEW;` +
          `type=application/vnd.android.package-archive;` +
          `end`;
        window.location.href = intent;
        return;
      }
    } catch {
      /* fallback https */
    }
  } catch {
    /* fallback https si download cache KO */
  }
  openHttpsApk(url);
}
