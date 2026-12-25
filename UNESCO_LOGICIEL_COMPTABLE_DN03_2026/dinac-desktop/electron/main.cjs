const {
  app,
  BrowserWindow,
  ipcMain,
  safeStorage,
  dialog,
  net,
  shell,
  Menu,
} = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { randomUUID } = require("node:crypto");
const { createLocalStore } = require("./local-store.cjs");
const roles = require("./roles.cjs");
const planLock = require("./sycebnl/plan-lock.cjs");
const { autoUpdater } = require("electron-updater");

const isDev = !app.isPackaged;
/** Mises à jour via GitHub Releases (alléger Verpex). Repo public. */
const UPDATE_OWNER = "stickrdc-paulin";
const UPDATE_REPO = "dinac-comptable-windows";
const DAY_PACK_FORMAT = "dinac-day-pack";
const DAY_PACK_VERSION = 2;

function userDataPaths() {
  const root = path.join(app.getPath("userData"), "dinac");
  return {
    root,
    config: path.join(root, "config.json"),
    token: path.join(root, "token.bin"),
    snapshot: path.join(root, "snapshot-comptes.json"),
    outbox: path.join(root, "outbox.jsonl"),
    meta: path.join(root, "meta.json"),
    poste: path.join(root, "poste-id.txt"),
  };
}

function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
}

const store = createLocalStore(() => userDataPaths().root);

function getPosteId() {
  const { poste, root } = userDataPaths();
  ensureDir(root);
  if (fs.existsSync(poste)) {
    return fs.readFileSync(poste, "utf8").trim();
  }
  const id = randomUUID();
  fs.writeFileSync(poste, id, "utf8");
  return id;
}

function localDateISO(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function opOnJour(op, jour) {
  const created = String(op.created_at || "").slice(0, 10);
  return created === jour;
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(file, data) {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
}

function defaultConfig() {
  const local = process.env.DINAC_API_URL || (!app.isPackaged ? "http://127.0.0.1:3000" : "");
  return {
    apiUrl: local || "https://dinac.stickrdc.cd",
    nasPath: "",
    syncIntervalSec: 20,
  };
}

function loadConfig() {
  const { config } = userDataPaths();
  return { ...defaultConfig(), ...readJson(config, {}) };
}

function saveConfig(partial) {
  const next = { ...loadConfig(), ...partial };
  writeJson(userDataPaths().config, next);
  return next;
}

function saveToken(token) {
  const { token: tokenFile, root } = userDataPaths();
  ensureDir(root);
  if (safeStorage.isEncryptionAvailable()) {
    const buf = safeStorage.encryptString(token);
    fs.writeFileSync(tokenFile, buf);
  } else {
    fs.writeFileSync(tokenFile + ".txt", token, "utf8");
  }
}

function loadToken() {
  const { token: tokenFile } = userDataPaths();
  try {
    if (fs.existsSync(tokenFile) && safeStorage.isEncryptionAvailable()) {
      return safeStorage.decryptString(fs.readFileSync(tokenFile));
    }
    const plain = tokenFile + ".txt";
    if (fs.existsSync(plain)) return fs.readFileSync(plain, "utf8");
  } catch {
    /* ignore */
  }
  return null;
}

function clearToken() {
  const { token: tokenFile } = userDataPaths();
  for (const f of [tokenFile, tokenFile + ".txt"]) {
    try {
      fs.unlinkSync(f);
    } catch {
      /* ignore */
    }
  }
}

function nasMirrorPaths(nasPath) {
  if (!nasPath || !String(nasPath).trim()) return null;
  const base = path.join(String(nasPath).trim(), "dinac-sync");
  return {
    base,
    outbox: path.join(base, "outbox.jsonl"),
    snapshot: path.join(base, "snapshot-comptes.json"),
    meta: path.join(base, "meta.json"),
  };
}

function nasReachable(nasPath) {
  const m = nasMirrorPaths(nasPath);
  if (!m) return { ok: false, reason: "non_configure" };
  try {
    ensureDir(m.base);
    const probe = path.join(m.base, ".probe");
    fs.writeFileSync(probe, String(Date.now()), "utf8");
    fs.unlinkSync(probe);
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      reason: e instanceof Error ? e.message : "nas_inaccessible",
    };
  }
}

function readOutbox() {
  const { outbox } = userDataPaths();
  if (!fs.existsSync(outbox)) return [];
  return fs
    .readFileSync(outbox, "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

function writeOutbox(ops) {
  const { outbox, root } = userDataPaths();
  ensureDir(root);
  const body = ops.map((o) => JSON.stringify(o)).join("\n") + (ops.length ? "\n" : "");
  fs.writeFileSync(outbox, body, "utf8");
  mirrorOutboxToNas(ops);
}

function appendOutbox(op) {
  const ops = readOutbox();
  ops.push(op);
  writeOutbox(ops);
  return ops;
}

function mirrorOutboxToNas(ops) {
  const cfg = loadConfig();
  const m = nasMirrorPaths(cfg.nasPath);
  if (!m) return;
  const reach = nasReachable(cfg.nasPath);
  if (!reach.ok) return;
  try {
    ensureDir(m.base);
    const body =
      ops.map((o) => JSON.stringify(o)).join("\n") + (ops.length ? "\n" : "");
    fs.writeFileSync(m.outbox, body, "utf8");
    writeJson(m.meta, {
      mirrored_at: new Date().toISOString(),
      pending: ops.length,
    });
  } catch {
    /* best-effort */
  }
}

function saveSnapshot(records, serveurHeure) {
  const { snapshot, meta, root } = userDataPaths();
  ensureDir(root);
  writeJson(snapshot, { serveur_heure: serveurHeure, records });
  writeJson(meta, {
    ...readJson(meta, {}),
    last_pull_at: new Date().toISOString(),
    serveur_heure: serveurHeure,
    count: records.length,
  });
  const cfg = loadConfig();
  const m = nasMirrorPaths(cfg.nasPath);
  if (m && nasReachable(cfg.nasPath).ok) {
    try {
      ensureDir(m.base);
      writeJson(m.snapshot, { serveur_heure: serveurHeure, records });
    } catch {
      /* ignore */
    }
  }
}

function loadSnapshot() {
  return readJson(userDataPaths().snapshot, {
    serveur_heure: null,
    records: [],
  });
}

async function apiFetch(pathname, options = {}) {
  const cfg = loadConfig();
  const base = String(cfg.apiUrl || "").replace(/\/$/, "");
  const token = loadToken();
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json",
    "X-Dinac-Livres": "1",
    ...(options.headers || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${base}${pathname}`, {
    ...options,
    headers,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { ok: res.ok, status: res.status, data };
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 740,
    minWidth: 860,
    minHeight: 560,
    title: "DINAC Comptable",
    backgroundColor: "#e8ecf0",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev) {
    win.loadURL("http://127.0.0.1:5179");
  } else {
    win.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }
}

function focusedWebContents() {
  const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
  return win ? win.webContents : null;
}

function focusedWindow() {
  return BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
}

/** Menu natif Windows en français — actions branchées (pas de stubs). */
function buildAppMenu() {
  const isMac = process.platform === "darwin";
  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: "about", label: "À propos de DINAC Comptable" },
              { type: "separator" },
              { role: "services", label: "Services" },
              { type: "separator" },
              { role: "hide", label: "Masquer DINAC" },
              { role: "hideOthers", label: "Masquer les autres" },
              { role: "unhide", label: "Tout afficher" },
              { type: "separator" },
              { role: "quit", label: "Quitter DINAC Comptable" },
            ],
          },
        ]
      : []),
    {
      label: "Fichier",
      submenu: [
        {
          label: "Exporter le jour…",
          accelerator: "CmdOrCtrl+E",
          click: () => {
            const wc = focusedWebContents();
            if (wc) wc.send("menu:export-day");
          },
        },
        {
          label: "Importer un pack jour…",
          accelerator: "CmdOrCtrl+I",
          click: () => {
            const wc = focusedWebContents();
            if (wc) wc.send("menu:import-day");
          },
        },
        { type: "separator" },
        {
          label: "Vérifier les mises à jour…",
          click: () => {
            const wc = focusedWebContents();
            if (wc) wc.send("menu:check-update");
            else void autoUpdater.checkForUpdates().catch(() => {});
          },
        },
        { type: "separator" },
        isMac
          ? { role: "close", label: "Fermer la fenêtre" }
          : { role: "quit", label: "Quitter" },
      ],
    },
    {
      label: "Édition",
      submenu: [
        { role: "undo", label: "Annuler" },
        { role: "redo", label: "Rétablir" },
        { type: "separator" },
        { role: "cut", label: "Couper" },
        { role: "copy", label: "Copier" },
        { role: "paste", label: "Coller" },
        { role: "delete", label: "Supprimer" },
        { type: "separator" },
        { role: "selectAll", label: "Tout sélectionner" },
      ],
    },
    {
      label: "Affichage",
      submenu: [
        {
          label: "Recharger",
          accelerator: "CmdOrCtrl+R",
          click: () => {
            const wc = focusedWebContents();
            if (wc) wc.reload();
          },
        },
        {
          label: "Recharger sans cache",
          accelerator: "CmdOrCtrl+Shift+R",
          click: () => {
            const wc = focusedWebContents();
            if (wc) wc.reloadIgnoringCache();
          },
        },
        { type: "separator" },
        {
          role: "resetZoom",
          label: "Zoom normal",
        },
        {
          role: "zoomIn",
          label: "Zoom avant",
        },
        {
          role: "zoomOut",
          label: "Zoom arrière",
        },
        { type: "separator" },
        {
          role: "togglefullscreen",
          label: "Plein écran",
        },
        ...(isDev
          ? [
              { type: "separator" },
              {
                label: "Outils de développement",
                accelerator: "F12",
                click: () => {
                  const wc = focusedWebContents();
                  if (wc) wc.toggleDevTools();
                },
              },
            ]
          : []),
      ],
    },
    {
      label: "Fenêtre",
      submenu: [
        { role: "minimize", label: "Réduire" },
        {
          label: "Agrandir / Restaurer",
          click: () => {
            const win = focusedWindow();
            if (!win) return;
            if (win.isMaximized()) win.unmaximize();
            else win.maximize();
          },
        },
        { type: "separator" },
        {
          label: "Fermer",
          accelerator: "CmdOrCtrl+W",
          click: () => {
            const win = focusedWindow();
            if (win) win.close();
          },
        },
      ],
    },
    {
      label: "Aide",
      submenu: [
        {
          label: "Guide / FAQ…",
          click: () => {
            const wc = focusedWebContents();
            if (wc) wc.send("menu:open-module", "aide");
          },
        },
        {
          label: "À propos de DINAC Comptable",
          click: () => {
            const version = app.getVersion();
            dialog.showMessageBox(focusedWindow() || undefined, {
              type: "info",
              title: "À propos",
              message: "DINAC Comptable",
              detail: [
                `Version ${version}`,
                "Comptabilité OHADA SYCEBNL",
                "Éditeur : STICK RDC SARLU",
                "https://dinac.stickrdc.cd",
              ].join("\n"),
              buttons: ["OK"],
            });
          },
        },
        {
          label: "Ouvrir le site DINAC…",
          click: () => {
            void shell.openExternal("https://dinac.stickrdc.cd");
          },
        },
        {
          label: "Ouvrir le guide web…",
          click: () => {
            void shell.openExternal("https://dinac.stickrdc.cd/aide");
          },
        },
        {
          label: "Releases / mises à jour (GitHub)…",
          click: () => {
            void shell.openExternal(
              `https://github.com/${UPDATE_OWNER}/${UPDATE_REPO}/releases/latest`
            );
          },
        },
        { type: "separator" },
        {
          label: "Site STICK RDC…",
          click: () => {
            void shell.openExternal("https://stickrdc.cd");
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

let updatePromptOpen = false;
let pendingUpdateInfo = null;

function notifyRenderer(channel, payload) {
  for (const win of BrowserWindow.getAllWindows()) {
    try {
      win.webContents.send(channel, payload);
    } catch {
      /* ignore */
    }
  }
}

function rmQuiet(p) {
  try {
    if (!p || !fs.existsSync(p)) return 0;
    const st = fs.statSync(p);
    fs.rmSync(p, { recursive: true, force: true });
    return st.isDirectory() ? 1 : 1;
  } catch {
    return 0;
  }
}

/** Supprime caches / installateurs de MAJ pour ne pas encombrer le disque. */
function cleanupUpdaterArtifacts() {
  let removed = 0;
  const local = process.env.LOCALAPPDATA || "";
  const home = app.getPath("home");
  const downloads = path.join(home, "Downloads");
  const candidates = [
    path.join(app.getPath("userData"), "pending"),
    path.join(app.getPath("userData"), "updates"),
    path.join(app.getPath("temp"), "DINAC-Comptable-Setup.exe"),
  ];
  if (local) {
    for (const name of [
      "dinac-desktop-updater",
      "dinac-comptable-updater",
      "DINAC Comptable-updater",
      "dinac-desktop-updater-updater",
    ]) {
      candidates.push(path.join(local, name));
    }
  }
  for (const c of candidates) removed += rmQuiet(c);
  // Installateurs laissés dans Téléchargements
  try {
    if (fs.existsSync(downloads)) {
      for (const name of fs.readdirSync(downloads)) {
        if (/^DINAC-Comptable-Setup.*\.exe$/i.test(name)) {
          removed += rmQuiet(path.join(downloads, name));
        }
      }
    }
  } catch {
    /* ignore */
  }
  return { ok: true, removed };
}

function rememberInstalledVersion() {
  const metaPath = path.join(app.getPath("userData"), "dinac-last-version.txt");
  const current = app.getVersion();
  let previous = "";
  try {
    if (fs.existsSync(metaPath)) previous = fs.readFileSync(metaPath, "utf8").trim();
  } catch {
    /* ignore */
  }
  if (previous && previous !== current) {
    cleanupUpdaterArtifacts();
  }
  try {
    fs.writeFileSync(metaPath, current, "utf8");
  } catch {
    /* ignore */
  }
}

async function promptUpdateAvailable(info) {
  if (updatePromptOpen) return;
  updatePromptOpen = true;
  pendingUpdateInfo = info;
  const win = BrowserWindow.getAllWindows()[0];
  notifyRenderer("updater:available", {
    version: info?.version || null,
    current: app.getVersion(),
  });
  try {
    const r = await dialog.showMessageBox(win || undefined, {
      type: "info",
      title: "Nouvelle version DINAC",
      message: `Une nouvelle version est disponible : ${info.version}`,
      detail: `Version installée : ${app.getVersion()}.\nChoisissez Installer pour télécharger la mise à jour, ou Plus tard pour reporter.`,
      buttons: ["Installer", "Plus tard"],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    });
    if (r.response === 0) {
      notifyRenderer("updater:status", { state: "downloading", version: info.version });
      await autoUpdater.downloadUpdate();
    }
  } catch (e) {
    console.warn("[updater] prompt", e);
  } finally {
    updatePromptOpen = false;
  }
}

async function promptUpdateDownloaded(info) {
  const win = BrowserWindow.getAllWindows()[0];
  notifyRenderer("updater:downloaded", { version: info?.version || null });
  try {
    const r = await dialog.showMessageBox(win || undefined, {
      type: "info",
      title: "Mise à jour prête",
      message: `La version ${info.version} est téléchargée.`,
      detail: "Redémarrez maintenant pour l’installer, ou Plus tard (installation au prochain quitter).",
      buttons: ["Redémarrer maintenant", "Plus tard"],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    });
    if (r.response === 0) autoUpdater.quitAndInstall(false, true);
  } catch (e) {
    console.warn("[updater] downloaded prompt", e);
  }
}

function setupAutoUpdater() {
  if (isDev) return;
  try {
    // L’utilisateur choisit « Installer » avant le téléchargement.
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.setFeedURL({
      provider: "github",
      owner: UPDATE_OWNER,
      repo: UPDATE_REPO,
    });
    autoUpdater.on("update-available", (info) => {
      console.log("[updater] disponible", info?.version);
      void promptUpdateAvailable(info);
    });
    autoUpdater.on("update-not-available", () => {
      notifyRenderer("updater:status", { state: "up-to-date", version: app.getVersion() });
    });
    autoUpdater.on("update-downloaded", (info) => {
      console.log("[updater] téléchargée", info?.version);
      void promptUpdateDownloaded(info);
    });
    autoUpdater.on("error", (err) => {
      console.warn("[updater]", err?.message || err);
      notifyRenderer("updater:status", {
        state: "error",
        erreur: err?.message || String(err),
      });
    });
    // Au démarrage (légère attente pour laisser la fenêtre s’ouvrir)
    setTimeout(() => {
      autoUpdater.checkForUpdates().catch((e) => {
        console.warn("[updater] check", e?.message || e);
      });
    }, 4000);
    // Puis toutes les 6 h
    setInterval(() => {
      autoUpdater.checkForUpdates().catch(() => {});
    }, 6 * 60 * 60 * 1000);
  } catch (e) {
    console.warn("[updater] init", e);
  }
}

const PROTOCOL = "dinac";

function registerProtocol() {
  if (process.defaultApp) {
    if (process.argv.length >= 2) {
      app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [
        path.resolve(process.argv[1]),
      ]);
      return;
    }
  }
  app.setAsDefaultProtocolClient(PROTOCOL);
}

function focusMainWindow() {
  const win = BrowserWindow.getAllWindows()[0];
  if (!win) {
    createWindow();
    return;
  }
  if (win.isMinimized()) win.restore();
  win.focus();
  return win;
}

function parseDinacUrl(raw) {
  const out = { url: String(raw || "") };
  try {
    const u = new URL(out.url);
    out.host = u.hostname;
    out.token = u.searchParams.get("token") || undefined;
    out.expire_le = u.searchParams.get("expire_le") || undefined;
    out.status = u.searchParams.get("status") || undefined;
    out.email = u.searchParams.get("email") || undefined;
    out.message = u.searchParams.get("message") || undefined;
  } catch {
    const m = /[?&]token=([^&]+)/.exec(out.url);
    const e = /[?&]expire_le=([^&]+)/.exec(out.url);
    const s = /[?&]status=([^&]+)/.exec(out.url);
    if (m) out.token = decodeURIComponent(m[1]);
    if (e) out.expire_le = decodeURIComponent(e[1]);
    if (s) out.status = decodeURIComponent(s[1]);
    if (/dinac:\/\/open/i.test(out.url)) out.host = "open";
    if (/dinac:\/\/auth/i.test(out.url)) out.host = "auth";
  }
  if (out.host === "open" && out.token && !out.status) out.status = "ok";
  return out;
}

async function applyDeepLinkSession(parsed) {
  if (!parsed?.token) return { ok: false, erreur: "Jeton manquant." };
  const cfg = loadConfig();
  const base = String(cfg.apiUrl || "").replace(/\/$/, "");
  let res;
  try {
    res = await fetch(`${base}/api/auth/me`, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${parsed.token}`,
        "X-Dinac-Livres": "1",
      },
    });
  } catch (e) {
    return {
      ok: false,
      erreur: "Internet requis pour finaliser la connexion Gmail.",
      detail: e instanceof Error ? e.message : "network",
    };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.utilisateur) {
    return { ok: false, erreur: data.erreur || "Jeton Gmail invalide." };
  }
  saveToken(parsed.token);
  store.enregistrerRestrictionProjets(data);
  writeJson(userDataPaths().meta, {
    ...readJson(userDataPaths().meta, {}),
    user: data.utilisateur,
    expire_le: parsed.expire_le || null,
    logged_in_at: new Date().toISOString(),
    poste_id: getPosteId(),
  });
  return {
    ok: true,
    utilisateur: data.utilisateur,
    expire_le: parsed.expire_le || null,
  };
}

async function handleProtocolUrl(rawUrl) {
  const parsed = parseDinacUrl(rawUrl);
  const win = focusMainWindow();
  if (parsed.status === "ok" && parsed.token) {
    const applied = await applyDeepLinkSession(parsed);
    if (win && !win.isDestroyed()) {
      win.webContents.send("auth:deep-link", {
        ...parsed,
        status: applied.ok ? "ok" : "error",
        message: applied.ok ? undefined : applied.erreur,
        utilisateur: applied.utilisateur,
        expire_le: applied.expire_le || parsed.expire_le,
      });
    }
    return;
  }
  if (win && !win.isDestroyed()) {
    win.webContents.send("auth:deep-link", parsed);
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", (_event, argv) => {
    // Windows : dinac://… arrive dans argv
    const deep = argv.find((a) => String(a).startsWith(`${PROTOCOL}://`));
    if (deep) {
      void handleProtocolUrl(deep);
    } else {
      focusMainWindow();
    }
  });
}

app.whenReady().then(() => {
  ensureDir(userDataPaths().root);
  rememberInstalledVersion();
  cleanupUpdaterArtifacts();
  registerProtocol();
  buildAppMenu();
  createWindow();
  setupAutoUpdater();
  // Cold start via dinac://…
  const cold = process.argv.find((a) => String(a).startsWith(`${PROTOCOL}://`));
  if (cold) {
    setTimeout(() => void handleProtocolUrl(cold), 600);
  }
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("open-url", (event, url) => {
  event.preventDefault();
  if (String(url || "").startsWith(`${PROTOCOL}://`)) {
    void handleProtocolUrl(url);
  }
});

ipcMain.handle("app:version", () => ({
  version: app.getVersion(),
  packaged: app.isPackaged,
}));

async function fetchGithubLatestVersion() {
  try {
    const url = `https://api.github.com/repos/${UPDATE_OWNER}/${UPDATE_REPO}/releases/latest`;
    const res = await net.fetch(url, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const tag = String(data.tag_name || data.name || "").replace(/^v/i, "");
    return tag || null;
  } catch {
    return null;
  }
}

function isVersionNewer(remote, local) {
  const parse = (v) =>
    String(v || "")
      .replace(/^v/i, "")
      .split(/[.+-]/)
      .map((p) => parseInt(p, 10) || 0);
  const a = parse(remote);
  const b = parse(local);
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x > y) return true;
    if (x < y) return false;
  }
  return false;
}

ipcMain.handle("updater:check", async () => {
  const version = app.getVersion();
  // Toujours interroger GitHub (À propos / bandeau), même en dev.
  const githubLatest = await fetchGithubLatestVersion();
  if (isDev) {
    return {
      ok: true,
      raison: "dev",
      version,
      latest: githubLatest,
      pending: null,
      updateAvailable: githubLatest
        ? isVersionNewer(githubLatest, version)
        : false,
      feed: `https://github.com/${UPDATE_OWNER}/${UPDATE_REPO}/releases/latest`,
    };
  }
  try {
    const result = await autoUpdater.checkForUpdates();
    const latest =
      result?.updateInfo?.version || githubLatest || null;
    const updateAvailable = latest
      ? isVersionNewer(latest, version)
      : false;
    if (updateAvailable && latest) {
      pendingUpdateInfo = { version: latest };
      notifyRenderer("updater:available", { version: latest });
    }
    return {
      ok: true,
      version,
      latest,
      pending: pendingUpdateInfo?.version || null,
      updateAvailable,
      feed: `https://github.com/${UPDATE_OWNER}/${UPDATE_REPO}/releases/latest`,
    };
  } catch (e) {
    const updateAvailable = githubLatest
      ? isVersionNewer(githubLatest, version)
      : false;
    if (updateAvailable && githubLatest) {
      pendingUpdateInfo = { version: githubLatest };
      notifyRenderer("updater:available", { version: githubLatest });
    }
    return {
      ok: !!githubLatest,
      version,
      latest: githubLatest,
      pending: pendingUpdateInfo?.version || null,
      updateAvailable,
      feed: `https://github.com/${UPDATE_OWNER}/${UPDATE_REPO}/releases/latest`,
      erreur: githubLatest
        ? undefined
        : e instanceof Error
          ? e.message
          : "updater",
    };
  }
});

ipcMain.handle("updater:install", async () => {
  if (isDev) return { ok: false, raison: "dev" };
  try {
    await autoUpdater.downloadUpdate();
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      erreur: e instanceof Error ? e.message : "download",
    };
  }
});

ipcMain.handle("updater:cleanup", () => cleanupUpdaterArtifacts());

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

ipcMain.handle("config:get", () => loadConfig());
ipcMain.handle("config:set", (_e, partial) => saveConfig(partial || {}));

function readLocalSession() {
  const meta = readJson(userDataPaths().meta, {});
  const tokenPresent = Boolean(loadToken());
  if (!tokenPresent || !meta.user) {
    return {
      ok: false,
      reason: "none",
      tokenPresent: false,
      utilisateur: null,
    };
  }
  if (meta.expire_le && new Date(meta.expire_le).getTime() <= Date.now()) {
    return {
      ok: false,
      reason: "expired",
      tokenPresent: true,
      utilisateur: meta.user,
      expire_le: meta.expire_le,
    };
  }
  return {
    ok: true,
    reason: "local",
    tokenPresent: true,
    utilisateur: meta.user,
    expire_le: meta.expire_le || null,
    logged_in_at: meta.logged_in_at || null,
    mode: "session_locale",
  };
}

/** Rôle session locale (offline) — null si pas de session. */
function sessionRole() {
  const s = readLocalSession();
  const r = s.utilisateur && s.utilisateur.role;
  return roles.isRole(r) ? r : null;
}

/** Refuse une écriture locale si le rôle n’a pas le droit (même hors ligne). */
function assertLocalWrite(canFn) {
  const role = sessionRole();
  if (!role || !canFn(role)) {
    throw new Error(roles.DROIT_INSUFFISANT);
  }
  return role;
}

ipcMain.handle("auth:login", async (_e, { login, password }) => {
  const cfg = loadConfig();
  const base = String(cfg.apiUrl || "").replace(/\/$/, "");
  let res;
  try {
    res = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-Dinac-Livres": "1",
      },
      body: JSON.stringify({ login, password, client: "desktop", livres: true }),
    });
  } catch (e) {
    return {
      ok: false,
      offline: true,
      erreur:
        "Internet requis pour valider le compte (vérification base en ligne).",
      detail: e instanceof Error ? e.message : "network",
    };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { ok: false, erreur: data.erreur || `HTTP ${res.status}` };
  }
  if (!data.token) {
    return {
      ok: false,
      erreur:
        "API sans jeton desktop — déployer les endpoints sync / login client=desktop.",
    };
  }
  saveToken(data.token);
  writeJson(userDataPaths().meta, {
    ...readJson(userDataPaths().meta, {}),
    user: data.utilisateur,
    expire_le: data.expire_le,
    logged_in_at: new Date().toISOString(),
    poste_id: getPosteId(),
  });
  try {
    const me = await apiFetch("/api/auth/me");
    if (me.ok) store.enregistrerRestrictionProjets(me.data || {});
  } catch {
    /* hors ligne : la restriction du dernier pull reste en place */
  }
  return {
    ok: true,
    utilisateur: data.utilisateur,
    expire_le: data.expire_le,
    mode: "session_locale",
  };
});

ipcMain.handle("auth:loginGoogle", async () => {
  const cfg = loadConfig();
  const base = String(cfg.apiUrl || "").replace(/\/$/, "");
  const url = `${base}/api/auth/google/start?client=desktop&livres=1`;
  try {
    await shell.openExternal(url);
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      erreur:
        e instanceof Error
          ? e.message
          : "Impossible d’ouvrir le navigateur pour Google.",
    };
  }
});

ipcMain.handle("auth:changerLivre", async (_e, livre) => {
  const res = await apiFetch("/api/auth/livre", {
    method: "POST",
    body: JSON.stringify({ livre }),
  });
  if (!res.ok || !res.data?.utilisateur) {
    return {
      ok: false,
      erreur: res.data?.erreur || `HTTP ${res.status}`,
    };
  }
  const meta = readJson(userDataPaths().meta, {});
  writeJson(userDataPaths().meta, {
    ...meta,
    user: res.data.utilisateur,
  });
  return { ok: true, utilisateur: res.data.utilisateur };
});

ipcMain.handle("auth:logout", async () => {
  try {
    await apiFetch("/api/auth/logout", { method: "POST" });
  } catch {
    /* offline logout = clear local only */
  }
  clearToken();
  const meta = readJson(userDataPaths().meta, {});
  delete meta.user;
  delete meta.expire_le;
  delete meta.logged_in_at;
  writeJson(userDataPaths().meta, meta);
  return { ok: true };
});

ipcMain.handle("auth:session", () => readLocalSession());

ipcMain.handle("net:online", async () => {
  const cfg = loadConfig();
  try {
    const base = String(cfg.apiUrl || "").replace(/\/$/, "");
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${base}/api/sync/status`, {
      headers: {
        Authorization: `Bearer ${loadToken() || "none"}`,
        Accept: "application/json",
        "X-Dinac-Livres": "1",
      },
      signal: controller.signal,
    });
    clearTimeout(t);
    // 401 = serveur joignable mais pas auth ; 200 = ok
    return {
      online: res.status === 200 || res.status === 401,
      status: res.status,
      nas: nasReachable(cfg.nasPath),
    };
  } catch (e) {
    return {
      online: false,
      error: e instanceof Error ? e.message : "offline",
      nas: nasReachable(loadConfig().nasPath),
    };
  }
});

ipcMain.handle("sync:pull", async () => {
  const meta = readJson(userDataPaths().meta, {});
  // T2 : pull complet pour parité offline
  const res = await apiFetch(`/api/sync/pull?entity=all`);
  if (!res.ok) {
    return { ok: false, status: res.status, erreur: res.data?.erreur || "pull" };
  }
  if (res.data.bundle) {
    store.applyBundle(res.data.bundle, res.data.serveur_heure);
  } else if (res.data.entity === "comptes" && Array.isArray(res.data.records)) {
    // rétrocompat live T1
    saveSnapshot(res.data.records, res.data.serveur_heure);
  }
  writeJson(userDataPaths().meta, {
    ...meta,
    ...readJson(userDataPaths().meta, {}),
    serveur_heure: res.data.serveur_heure,
    last_pull_at: new Date().toISOString(),
    sync_version: res.data.bundle ? 2 : 1,
  });
  const comptes = store.loadEntity("comptes");
  return {
    ok: true,
    count: comptes.length,
    received: comptes.length,
    serveur_heure: res.data.serveur_heure,
    records: comptes,
    full: Boolean(res.data.bundle),
  };
});

ipcMain.handle("sync:push", async () => {
  const ops = store.readOutbox();
  if (!ops.length) return { ok: true, applied: [], pending: 0 };
  const res = await apiFetch("/api/sync/push", {
    method: "POST",
    body: JSON.stringify({ ops }),
  });
  if (!res.ok && res.status !== 409) {
    return {
      ok: false,
      status: res.status,
      erreur: res.data?.erreur || "push",
      data: res.data,
    };
  }
  const done = new Set(
    [...(res.data.applied || []), ...(res.data.conflicts || [])]
      .filter((x) => x.status === "applied" || x.status === "duplicate")
      .map((x) => x.client_op_id)
  );
  const keep = ops.filter((o) => !done.has(o.client_op_id));
  const conflictIds = new Set(
    (res.data.conflicts || []).map((c) => c.client_op_id)
  );
  const next = keep.filter((o) => !conflictIds.has(o.client_op_id));
  store.writeOutbox(next);
  writeJson(userDataPaths().meta, {
    ...readJson(userDataPaths().meta, {}),
    last_push_at: new Date().toISOString(),
    last_conflicts: res.data.conflicts || [],
  });
  return {
    ok: true,
    status: res.status,
    applied: res.data.applied || [],
    conflicts: res.data.conflicts || [],
    rejected: res.data.rejected || [],
    pending: next.length,
  };
});

ipcMain.handle("comptes:list", () => {
  const records = store.loadEntity("comptes");
  const meta = readJson(userDataPaths().meta, {});
  return {
    records,
    serveur_heure: meta.serveur_heure || null,
    pending: store.readOutbox().length,
  };
});

ipcMain.handle("comptes:createLocal", (_e, payload) => {
  assertLocalWrite(roles.canWriteComptes);
  const id = randomUUID();
  const now = new Date().toISOString();
  const numero = String(payload.numero || "").trim();
  const libelle = String(payload.libelle || "").trim();
  const classe = Number(payload.classe);
  const type_compte = String(payload.type_compte || "").trim();
  const sens_solde = String(payload.sens_solde || "").trim();
  const deviseRaw = String(payload.devise || "CDF").trim().toUpperCase();
  const devise = deviseRaw === "USD" ? "USD" : "CDF";
  if (!numero || !libelle || !classe || !type_compte || !sens_solde) {
    throw new Error("Champs incomplets pour le nouveau compte.");
  }
  const arbre = planLock.validerCompteArbreOfficiel({ numero, classe });
  if (!arbre.ok) throw new Error(arbre.erreur);
  const existing = store.loadEntity("comptes");
  if (
    existing.some(
      (c) => String(c.numero || "").trim().toLowerCase() === numero.toLowerCase()
    )
  ) {
    throw new Error("Numéro de compte déjà utilisé.");
  }
  const record = {
    id,
    numero,
    libelle,
    classe,
    type_compte,
    sens_solde,
    devise,
    actif: true,
    referentiel: "SYCEBNL",
    autorise_saisie: true,
    cree_le: now,
    modifie_le: now,
  };
  const records = [...store.loadEntity("comptes"), record].sort((a, b) =>
    String(a.numero).localeCompare(String(b.numero))
  );
  store.saveEntity("comptes", records);
  const ops = store.appendOutbox({
    client_op_id: randomUUID(),
    entity: "comptes",
    action: "create",
    payload: record,
    base_modifie_le: null,
    created_at: now,
  });
  return { record, pending: ops.length };
});

function compteHasMouvements(compteId) {
  const ecritures = store.loadEntity("ecritures") || [];
  for (const e of ecritures) {
    for (const l of e.lignes || []) {
      const id = l.compte_id || l.compteId;
      if (id && String(id) === String(compteId)) return true;
    }
  }
  return false;
}

ipcMain.handle("comptes:updateLocal", (_e, payload) => {
  assertLocalWrite(roles.canWriteComptes);
  const id = String(payload?.id || "").trim();
  const libelle = String(payload?.libelle || "").trim();
  if (!id || !libelle) throw new Error("id et libellé requis.");
  const now = new Date().toISOString();
  let found = null;
  const records = store.loadEntity("comptes").map((c) => {
    if (c.id !== id) return c;
    found = {
      ...c,
      libelle,
      actif: payload.actif === false ? false : c.actif !== false,
      modifie_le: now,
    };
    return found;
  });
  if (!found) throw new Error("Compte introuvable.");
  store.saveEntity("comptes", records);
  const ops = store.appendOutbox({
    client_op_id: randomUUID(),
    entity: "comptes",
    action: "update",
    payload: found,
    base_modifie_le: found.modifie_le || null,
    created_at: now,
  });
  return { record: found, pending: ops.length };
});

ipcMain.handle("comptes:deleteLocal", (_e, payload) => {
  assertLocalWrite(roles.canWriteComptes);
  const id = String(payload?.id || "").trim();
  if (!id) throw new Error("id requis.");
  const now = new Date().toISOString();
  const records = [...store.loadEntity("comptes")];
  const idx = records.findIndex((c) => c.id === id);
  if (idx < 0) throw new Error("Compte introuvable.");
  const current = records[idx];
  const hasMvt = compteHasMouvements(id);
  if (hasMvt) {
    const updated = { ...current, actif: false, modifie_le: now };
    records[idx] = updated;
    store.saveEntity("comptes", records);
    const ops = store.appendOutbox({
      client_op_id: randomUUID(),
      entity: "comptes",
      action: "deactivate",
      payload: updated,
      base_modifie_le: current.modifie_le || null,
      created_at: now,
    });
    return {
      mode: "deactivate",
      record: updated,
      pending: ops.length,
      message: "Compte désactivé (mouvements existants).",
    };
  }
  records.splice(idx, 1);
  store.saveEntity("comptes", records);
  const ops = store.appendOutbox({
    client_op_id: randomUUID(),
    entity: "comptes",
    action: "delete",
    payload: { id, numero: current.numero },
    base_modifie_le: current.modifie_le || null,
    created_at: now,
  });
  return {
    mode: "delete",
    record: current,
    pending: ops.length,
    message: "Compte supprimé.",
  };
});

ipcMain.handle("outbox:list", () => store.readOutbox());

ipcMain.handle("modules:snapshot", () => {
  const meta = readJson(userDataPaths().meta, {});
  return {
    pending: store.readOutbox().length,
    serveur_heure: meta.serveur_heure || null,
    referentiel: meta.referentiel || "SYCEBNL",
    comptes: store.loadEntity("comptes"),
    journaux: store.loadEntity("journaux"),
    exercices: store.loadEntity("exercices"),
    ecritures: store.loadEntity("ecritures"),
    tiers: store.loadEntity("tiers"),
    banque: store.loadEntity("banque"),
    audit: store.loadEntity("audit"),
    profil: store.loadEntity("profil"),
    axes: store.loadEntity("axes"),
    projet_bailleurs: (() => {
      const meta = readJson(userDataPaths().meta, {});
      return meta.projet_bailleurs_connus === true
        ? store.loadEntity("projetBailleurs")
        : null;
    })(),
    taux: store.loadEntity("taux"),
    budget: store.loadEntity("budget"),
    rhAgents: store.loadEntity("rhAgents"),
    balance: store.computeBalance(),
    etats: store.computeEtats(),
    mouvementsBanque: store.mouvementsBanqueLocaux(),
  };
});

/** Proxy API authentifié (Bearer) — écrans alignés web (taux, budget, RH). */
ipcMain.handle("api:request", async (_e, payload) => {
  const method = String(payload?.method || "GET").toUpperCase();
  const pathname = String(payload?.path || "");
  if (!pathname.startsWith("/api/")) {
    return { ok: false, status: 400, erreur: "Chemin API invalide." };
  }
  const opts = { method };
  if (payload?.body != null && method !== "GET" && method !== "HEAD") {
    opts.body = JSON.stringify(payload.body);
  }
  const res = await apiFetch(pathname, opts);
  return {
    ok: res.ok,
    status: res.status,
    data: res.data,
    erreur: res.ok ? undefined : res.data?.erreur || `HTTP ${res.status}`,
  };
});

ipcMain.handle("cache:saveTaux", (_e, data) => {
  store.saveEntity("taux", data || {});
  return { ok: true };
});

ipcMain.handle("cache:saveBudget", (_e, data) => {
  store.saveEntity("budget", data || { lignes: [] });
  return { ok: true };
});

ipcMain.handle("cache:saveRhAgents", (_e, records) => {
  store.saveEntity("rhAgents", Array.isArray(records) ? records : []);
  return { ok: true };
});

ipcMain.handle("modules:setRelevePointe", (_e, payload) => {
  try {
    assertLocalWrite(roles.canWriteBanque);
    return {
      ok: true,
      ...store.setRelevePointe(payload?.id, payload?.pointe),
    };
  } catch (e) {
    return {
      ok: false,
      erreur: e instanceof Error ? e.message : "Pointage relevé impossible",
    };
  }
});

ipcMain.handle("modules:setLignePointe", (_e, payload) => {
  try {
    assertLocalWrite(roles.canWriteBanque);
    return {
      ok: true,
      ...store.setLignePointe(payload?.ligneId, payload?.pointe),
    };
  } catch (e) {
    return {
      ok: false,
      erreur: e instanceof Error ? e.message : "Pointage ligne impossible",
    };
  }
});

ipcMain.handle("modules:grandLivre", (_e, payload) => {
  const compteId =
    payload && typeof payload === "object" ? payload.compteId || null : payload || null;
  const filtres = payload && typeof payload === "object" ? payload.filtres || null : null;
  return store.computeGrandLivre(compteId, filtres);
});

ipcMain.handle("modules:consultationAxes", (_e, filtres) => ({
  balance: store.computeBalance(filtres || null),
  etats: store.computeEtats(filtres || null),
}));

ipcMain.handle("modules:createEcriture", (_e, payload) => {
  const meta = readJson(userDataPaths().meta, {});
  const userId = meta.user?.id || null;
  try {
    assertLocalWrite(roles.canSaisirEcritures);
    const created = store.createEcritureLocal(payload, userId);
    // Miroir NAS optionnel — ne doit jamais bloquer si NAS KO
    try {
      const cfg = loadConfig();
      const localPath = created.record && created.record.piece_jointe_chemin;
      if (localPath && cfg.nasPath && nasReachable(cfg.nasPath).ok) {
        const m = nasMirrorPaths(cfg.nasPath);
        if (m) {
          const destDir = path.join(
            m.base,
            "pieces",
            String(created.record.id)
          );
          fs.mkdirSync(destDir, { recursive: true });
          fs.copyFileSync(
            localPath,
            path.join(destDir, path.basename(localPath))
          );
        }
      }
    } catch {
      /* NAS hors ligne : PJ reste uniquement en local */
    }
    return { ok: true, ...created };
  } catch (e) {
    return {
      ok: false,
      erreur: e instanceof Error ? e.message : "Erreur écriture",
    };
  }
});

ipcMain.handle("modules:openPieceJointe", (_e, chemin) => {
  const resolved = store.resolvePieceJointePath(chemin);
  if (!resolved) {
    return { ok: false, erreur: "Fichier pièce introuvable en local." };
  }
  return shell.openPath(resolved).then((err) =>
    err ? { ok: false, erreur: err } : { ok: true }
  );
});

ipcMain.handle("modules:createTiers", (_e, payload) => {
  try {
    assertLocalWrite(roles.canWriteMetier);
    return { ok: true, ...store.createTiersLocal(payload) };
  } catch (e) {
    return {
      ok: false,
      erreur: e instanceof Error ? e.message : "Erreur tiers",
    };
  }
});

ipcMain.handle("modules:exportCsv", (_e, type, filtres) => {
  try {
    const csv = store.exportCsv(type || "balance", filtres || null);
    return { ok: true, csv, type };
  } catch (e) {
    return {
      ok: false,
      erreur: e instanceof Error ? e.message : "Erreur export",
    };
  }
});

ipcMain.handle("nas:probe", (_e, nasPath) => {
  const pathToUse = nasPath != null ? nasPath : loadConfig().nasPath;
  return nasReachable(pathToUse);
});

function buildDayPack(jour) {
  const day = jour || localDateISO();
  const session = readLocalSession();
  const ops = store.readOutbox().filter((op) => opOnJour(op, day));
  const comptes = store.loadEntity("comptes");
  const compteIds = new Set();
  for (const op of ops) {
    if (op.entity === "comptes" || op.entity === "compte") {
      const id = op.payload && op.payload.id;
      if (id) compteIds.add(id);
    }
  }
  const comptesLies = comptes.filter((r) => compteIds.has(r.id));
  return {
    format: DAY_PACK_FORMAT,
    version: DAY_PACK_VERSION,
    referentiel: "SYCEBNL",
    jour: day,
    exporte_le: new Date().toISOString(),
    exporteur: session.utilisateur || null,
    poste_id: getPosteId(),
    ops,
    comptes_lies: comptesLies,
    snapshot: {
      profil: store.loadEntity("profil"),
      axes: store.loadEntity("axes"),
      journaux: store.loadEntity("journaux"),
      ecritures: store.loadEntity("ecritures"),
    },
    resume: {
      comptes: ops.filter((o) => o.entity === "comptes" || o.entity === "compte")
        .length,
      ecritures: ops.filter((o) => o.entity === "ecritures").length,
      tiers: ops.filter((o) => o.entity === "tiers").length,
      total_ops: ops.length,
      axes: (store.loadEntity("axes") || []).length,
    },
  };
}

function dayPackToHtml(pack) {
  const rows = (pack.ops || [])
    .map(
      (op) =>
        `<tr><td>${op.created_at || ""}</td><td>${op.entity}</td><td>${op.action}</td><td><code>${op.client_op_id}</code></td><td><pre>${JSON.stringify(op.payload || {}, null, 0)}</pre></td></tr>`
    )
    .join("");
  const who = pack.exporteur
    ? `${pack.exporteur.nomComplet || ""} (${pack.exporteur.login || ""})`
    : "—";
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"/><title>DINAC — données du ${pack.jour}</title>
<style>body{font-family:Segoe UI,sans-serif;margin:24px;color:#122}h1{font-size:1.3rem}table{border-collapse:collapse;width:100%;font-size:12px}th,td{border:1px solid #ccc;padding:6px;vertical-align:top}pre{white-space:pre-wrap;margin:0;font-size:11px}.hint{color:#555;margin-top:1rem}</style></head><body>
<h1>DINAC Comptable — export du jour ${pack.jour}</h1>
<p>Exporté le ${pack.exporte_le} · Par ${who} · Poste ${pack.poste_id}</p>
<p>Résumé : ${pack.resume.total_ops} opération(s) · comptes ${pack.resume.comptes} · écritures ${pack.resume.ecritures}</p>
<table><thead><tr><th>Heure</th><th>Entité</th><th>Action</th><th>Op ID</th><th>Données</th></tr></thead><tbody>${rows || "<tr><td colspan=5>Aucune opération ce jour (file vide).</td></tr>"}</tbody></table>
<p class="hint">Fichier machine compagnon : .dinac.json · Pour PDF : Imprimer cette page (Ctrl+P) → Enregistrer au format PDF.</p>
</body></html>`;
}

function applyComptePayloadLocal(op) {
  const action = String(op.action || "").toLowerCase();
  const p = op.payload || {};
  let records = [...store.loadEntity("comptes")];
  if (action === "create") {
    if (!records.some((r) => r.id === p.id)) {
      records.push({
        id: p.id,
        numero: p.numero,
        libelle: p.libelle,
        classe: p.classe,
        type_compte: p.type_compte,
        sens_solde: p.sens_solde,
        actif: p.actif !== false,
        cree_le: p.cree_le || op.created_at,
        modifie_le: p.modifie_le || op.created_at,
      });
    }
  } else if (action === "delete") {
    records = records.filter((r) => r.id !== p.id);
  } else if (action === "update" || action === "deactivate") {
    records = records.map((r) => {
      if (r.id !== p.id) return r;
      return {
        ...r,
        libelle: p.libelle != null ? p.libelle : r.libelle,
        actif: action === "deactivate" ? false : Boolean(p.actif ?? r.actif),
        modifie_le: new Date().toISOString(),
      };
    });
  }
  records.sort((a, b) => String(a.numero).localeCompare(String(b.numero)));
  store.saveEntity("comptes", records);
}

ipcMain.handle("day:export", async (_e, { jour } = {}) => {
  const pack = buildDayPack(jour);
  const win = BrowserWindow.getFocusedWindow();
  const defaultName = `DINAC-jour-${pack.jour}-${getPosteId().slice(0, 8)}`;
  const save = await dialog.showSaveDialog(win || undefined, {
    title: "Exporter les données du jour",
    defaultPath: path.join(app.getPath("documents"), `${defaultName}.dinac.json`),
    filters: [{ name: "Paquet DINAC", extensions: ["dinac.json", "json"] }],
  });
  if (save.canceled || !save.filePath) {
    return { ok: false, annule: true };
  }
  let jsonPath = save.filePath;
  if (!jsonPath.endsWith(".json")) jsonPath += ".dinac.json";
  const htmlPath = jsonPath.replace(/\.dinac\.json$/i, ".html").replace(/\.json$/i, ".html");
  fs.writeFileSync(jsonPath, JSON.stringify(pack, null, 2), "utf8");
  fs.writeFileSync(htmlPath, dayPackToHtml(pack), "utf8");
  return {
    ok: true,
    jour: pack.jour,
    ops: pack.ops.length,
    jsonPath,
    htmlPath,
    hint: "Ouvrir le HTML et Imprimer → PDF si besoin d’un envoi lisible.",
  };
});

ipcMain.handle("day:import", async () => {
  try {
    const role = assertLocalWrite(
      (r) =>
        roles.canSaisirEcritures(r) ||
        roles.canWriteComptes(r) ||
        roles.canWriteMetier(r)
    );
    void role;
  } catch (e) {
    return {
      ok: false,
      erreur: e instanceof Error ? e.message : roles.DROIT_INSUFFISANT,
    };
  }
  const win = BrowserWindow.getFocusedWindow();
  const open = await dialog.showOpenDialog(win || undefined, {
    title: "Importer un paquet jour DINAC",
    filters: [{ name: "Paquet DINAC", extensions: ["dinac.json", "json"] }],
    properties: ["openFile"],
  });
  if (open.canceled || !open.filePaths[0]) {
    return { ok: false, annule: true };
  }
  let pack;
  try {
    pack = JSON.parse(fs.readFileSync(open.filePaths[0], "utf8"));
  } catch (e) {
    return {
      ok: false,
      erreur: e instanceof Error ? e.message : "JSON invalide",
    };
  }
  const ver = Number(pack.version);
  if (pack.format !== DAY_PACK_FORMAT || (ver !== 1 && ver !== 2)) {
    return {
      ok: false,
      erreur: "Format non reconnu (dinac-day-pack v1/v2 attendu).",
    };
  }
  const existing = store.readOutbox();
  const seen = new Set(existing.map((o) => o.client_op_id));
  let added = 0;
  const next = [...existing];
  for (const op of pack.ops || []) {
    if (!op.client_op_id || seen.has(op.client_op_id)) continue;
    next.push(op);
    seen.add(op.client_op_id);
    added += 1;
    if (op.entity === "comptes" || op.entity === "compte") {
      applyComptePayloadLocal(op);
    }
  }
  store.writeOutbox(next);
  writeJson(userDataPaths().meta, {
    ...readJson(userDataPaths().meta, {}),
    last_peer_import: {
      at: new Date().toISOString(),
      from: pack.exporteur || null,
      jour: pack.jour,
      added,
      file: open.filePaths[0],
    },
  });
  return {
    ok: true,
    jour: pack.jour,
    added,
    pending: next.length,
    exporteur: pack.exporteur || null,
  };
});

void net;
