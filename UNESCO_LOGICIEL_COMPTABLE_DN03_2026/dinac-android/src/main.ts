import "./styles.css";
import { App as CapApp } from "@capacitor/app";
import { Share } from "@capacitor/share";
import * as api from "./api";
import * as store from "./store";
import type { Snapshot, User } from "./store";
import * as update from "./update";

const MODULES = [
  { id: "accueil", label: "Accueil" },
  { id: "plan", label: "Plan comptable" },
  { id: "ecritures", label: "Écritures" },
  { id: "balance", label: "Balance" },
  { id: "tiers", label: "Tiers" },
  { id: "export", label: "Export jour" },
] as const;

type ModuleId = (typeof MODULES)[number]["id"];

const appEl = document.getElementById("app")!;
let user: User | null = null;
let online = false;
let pending = 0;
let message = "";
let error = "";
let moduleId: ModuleId = "accueil";
let snap: Snapshot | null = null;
let expireLe: string | null = null;
let syncTimer: number | undefined;

function esc(s: string) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function money(n: number) {
  return Number(n || 0).toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

async function refreshSnap() {
  snap = await store.snapshot();
  pending = snap.pending || 0;
}

async function refreshOnline() {
  const prev = online;
  online = await api.isOnline();
  if (user && !prev && online) {
    message = "Connexion rétablie — synchronisation…";
    render();
    await doSync();
  }
}

async function doSync() {
  error = "";
  online = await api.isOnline();
  if (!online) {
    message = "Hors ligne — modules locaux disponibles.";
    await refreshSnap();
    render();
    return;
  }
  const res = await api.fullSync();
  await refreshSnap();
  if (!res.ok) {
    error = (res as any).erreur || "Échec sync";
  } else {
    message = `Sync OK — ${snap?.comptes?.length || 0} comptes · ${snap?.ecritures?.length || 0} écritures · file ${pending}`;
    if ((res as any).conflicts?.length) {
      message += ` · ${(res as any).conflicts.length} conflit(s)`;
    }
  }
  render();
}

function startSyncLoop(sec: number) {
  if (syncTimer) window.clearInterval(syncTimer);
  syncTimer = window.setInterval(() => {
    if (!user) return;
    void (async () => {
      const prev = online;
      await refreshOnline();
      if (online && prev) await doSync();
    })();
  }, Math.max(10, sec || 20) * 1000);
}

function exerciceLabel() {
  const list = snap?.exercices || [];
  const ex = list.find((e: any) => !e.cloture) || list[0];
  if (!ex) return "Aucun exercice ouvert";
  return `Exercice ${esc(ex.code || ex.libelle || "—")} · ouvert`;
}

function moduleBody(): string {
  const s = snap;
  if (!s) return `<p class="hint">Synchronisez une fois en ligne pour charger les données.</p>`;

  if (moduleId === "accueil") {
    return `<h2>Tableau de bord</h2>
      <p class="hint">Même schéma que Windows : login Internet → travail offline → sync auto.</p>
      <table><tbody>
        <tr><td>Comptes</td><td class="num">${s.comptes.length}</td></tr>
        <tr><td>Écritures</td><td class="num">${s.ecritures.length}</td></tr>
        <tr><td>Tiers</td><td class="num">${s.tiers.length}</td></tr>
        <tr><td>File sync</td><td class="num">${pending}</td></tr>
      </tbody></table>`;
  }

  if (moduleId === "plan") {
    return `<h2>Plan comptable</h2>
      <table><thead><tr><th>N°</th><th>Libellé</th></tr></thead>
      <tbody>${s.comptes
        .slice(0, 80)
        .map(
          (c: any) =>
            `<tr><td class="num">${esc(c.numero)}</td><td>${esc(c.libelle)}</td></tr>`
        )
        .join("")}</tbody></table>`;
  }

  if (moduleId === "ecritures") {
    return `<h2>Écritures (cache)</h2>
      <p class="hint">Consultation offline. Saisie complète = desktop / web pour la tranche actuelle.</p>
      <table><thead><tr><th>Date</th><th>Libellé</th><th>Jnl</th></tr></thead>
      <tbody>${s.ecritures
        .slice(0, 60)
        .map(
          (e: any) =>
            `<tr><td>${esc(e.date_ecriture || e.date || "")}</td><td>${esc(e.libelle || "")}</td><td>${esc(e.journal_code || e.journal || "")}</td></tr>`
        )
        .join("") || "<tr><td colspan=3>Aucune écriture en cache.</td></tr>"}</tbody></table>`;
  }

  if (moduleId === "balance") {
    const map = new Map<string, { libelle: string; d: number; c: number }>();
    for (const e of s.ecritures) {
      for (const l of e.lignes || []) {
        const id = l.compte_id || l.compteId || "";
        const compte = s.comptes.find((c: any) => c.id === id);
        const key = compte?.numero || id || "?";
        const row = map.get(key) || { libelle: compte?.libelle || "", d: 0, c: 0 };
        row.d += Number(l.debit || 0);
        row.c += Number(l.credit || 0);
        map.set(key, row);
      }
    }
    const rows = [...map.entries()].slice(0, 80);
    return `<h2>Balance (local)</h2>
      <table><thead><tr><th>Compte</th><th>D</th><th>C</th></tr></thead>
      <tbody>${rows
        .map(
          ([num, r]) =>
            `<tr><td>${esc(num)} ${esc(r.libelle)}</td><td class="num">${money(r.d)}</td><td class="num">${money(r.c)}</td></tr>`
        )
        .join("") || "<tr><td colspan=3>Pas de mouvements.</td></tr>"}</tbody></table>`;
  }

  if (moduleId === "tiers") {
    return `<h2>Auxiliaire (tiers)</h2>
      <table><thead><tr><th>Code</th><th>Nom</th></tr></thead>
      <tbody>${s.tiers
        .map((t: any) => `<tr><td>${esc(t.code)}</td><td>${esc(t.nom)}</td></tr>`)
        .join("") || "<tr><td colspan=2>Aucun tiers.</td></tr>"}</tbody></table>`;
  }

  return `<h2>Export / import jour</h2>
    <p>Pack peer <code>dinac-day-pack</code> (même format que Windows) pour échanger hors sync cloud.</p>
    <div class="actions">
      <button type="button" id="btn-day">Exporter le jour</button>
    </div>
    <p class="hint">Fichier JSON dans Documents, partageable (WhatsApp, Drive…).</p>`;
}

const DEMO_ACCOUNTS = [
  { login: "admin", password: "DinacProdTmp2026!", label: "Ordonnateur" },
  { login: "validateur", password: "DinacValid2026!", label: "Validateur" },
  { login: "saisie1", password: "DinacSaisie2026!", label: "Préparateur" },
  { login: "tresorerie", password: "DinacTreso2026!", label: "Vérificateur" },
  { login: "lecture", password: "DinacLecture2026!", label: "Lecteur" },
] as const;

function renderLogin() {
  appEl.innerHTML = `<div class="login-wrap"><form class="login-card" id="login-form">
    <h1>DINAC Comptable</h1>
    <p>Android · validation <strong>en ligne</strong> puis session offline (comme Windows).</p>
    ${error ? `<div class="err">${esc(error)}</div>` : ""}
    ${message && !user ? `<div class="okmsg">${esc(message)}</div>` : ""}
    <label>Identifiant</label><input id="login" required autocomplete="username" />
    <label>Mot de passe</label><input id="password" type="password" required autocomplete="current-password" />
    <button type="submit">Connexion (Internet requis)</button>
    <div class="demo-accounts">
      <p class="demo-accounts-title">Comptes démo</p>
      <p class="hint">Cliquez pour préremplir (version d’exposition).</p>
      <div class="demo-accounts-list">
        ${DEMO_ACCOUNTS.map(
          (a) =>
            `<button type="button" class="demo-account-btn" data-login="${esc(a.login)}" data-pass="${esc(a.password)}">
              <strong>${esc(a.login)}</strong>
              <span>${esc(a.password)}</span>
              <em>${esc(a.label)}</em>
            </button>`
        ).join("")}
      </div>
    </div>
    <div style="margin-top:1rem;padding-top:.85rem;border-top:1px solid var(--line)">
      <label>URL API</label><input id="apiUrl" />
    </div>
  </form></div>`;
  void store.getConfig().then((c) => {
    (document.getElementById("apiUrl") as HTMLInputElement).value = c.apiUrl;
  });
  document.querySelectorAll(".demo-account-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const el = btn as HTMLElement;
      (document.getElementById("login") as HTMLInputElement).value =
        el.getAttribute("data-login") || "";
      (document.getElementById("password") as HTMLInputElement).value =
        el.getAttribute("data-pass") || "";
    });
  });
  document.getElementById("login-form")!.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    error = "";
    message = "";
    if (!(await api.isOnline())) {
      error = "Internet requis pour valider le compte.";
      renderLogin();
      return;
    }
    await store.setConfig({
      apiUrl: (document.getElementById("apiUrl") as HTMLInputElement).value,
    });
    const res = await api.login(
      (document.getElementById("login") as HTMLInputElement).value,
      (document.getElementById("password") as HTMLInputElement).value
    );
    if (!res.ok || !res.utilisateur || !res.token) {
      error = res.erreur || "Connexion refusée";
      renderLogin();
      return;
    }
    await store.saveSession({
      token: res.token,
      utilisateur: res.utilisateur,
      expire_le: res.expire_le,
    });
    user = res.utilisateur;
    expireLe = res.expire_le || null;
    await doSync();
    startSyncLoop((await store.getConfig()).syncIntervalSec);
  });
}

function renderApp() {
  appEl.innerHTML = `<div class="shell">
    <header class="topbar">
      <strong>DINAC Comptable</strong>
      <small>${online ? "Sync cloud" : "Offline · cache local"} · ${esc(user?.nomComplet || "")}</small>
      <div class="chips">
        <span class="chip ${online ? "ok" : "warn"}"><span class="dot"></span>${online ? "En ligne" : "Hors ligne"}</span>
        <span class="chip"><span class="dot"></span>File ${pending}</span>
      </div>
    </header>
    <main class="main">
      <div class="exercice-chip">${exerciceLabel()}</div>
      <div class="actions">
        <button type="button" id="btn-sync">Synchroniser</button>
        <button type="button" class="secondary" id="btn-logout">Déconnexion</button>
      </div>
      ${error ? `<div class="err">${esc(error)}</div>` : ""}
      ${message ? `<div class="okmsg">${esc(message)}</div>` : ""}
      ${expireLe ? `<p class="hint">Session locale jusqu’au ${esc(new Date(expireLe).toLocaleString("fr-FR"))}</p>` : ""}
      <div class="nav-grid" style="margin-bottom:.65rem">
        ${MODULES.map(
          (m) =>
            `<button type="button" class="nav-mod${moduleId === m.id ? " active" : ""}" data-mod="${m.id}">${esc(m.label)}</button>`
        ).join("")}
      </div>
      <div class="panel">${moduleBody()}</div>
    </main>
  </div>`;

  document.querySelectorAll(".nav-mod").forEach((b) => {
    b.addEventListener("click", () => {
      moduleId = (b as HTMLElement).getAttribute("data-mod") as ModuleId;
      error = "";
      message = "";
      render();
    });
  });
  document.getElementById("btn-sync")!.addEventListener("click", () => void doSync());
  document.getElementById("btn-logout")!.addEventListener("click", async () => {
    await store.clearSession();
    user = null;
    snap = null;
    if (syncTimer) window.clearInterval(syncTimer);
    renderLogin();
  });
  const day = document.getElementById("btn-day");
  if (day) {
    day.addEventListener("click", async () => {
      const res = await store.exportDayPack();
      if (!res.ok) {
        error = res.erreur || "Export KO";
        render();
        return;
      }
      message = `Export ${res.jour} — ${res.ops} ops`;
      try {
        await Share.share({
          title: `DINAC pack ${res.jour}`,
          text: `Pack jour DINAC ${res.jour}`,
          url: res.path,
          dialogTitle: "Partager le pack jour",
        });
      } catch {
        /* partage optionnel */
      }
      render();
    });
  }
}

function render() {
  if (!user) renderLogin();
  else renderApp();
}

function parseHandoffUrl(raw: string | undefined | null): {
  token?: string;
  expire_le?: string;
} {
  if (!raw) return {};
  try {
    const u = new URL(raw);
    return {
      token: u.searchParams.get("token") || undefined,
      expire_le: u.searchParams.get("expire_le") || undefined,
    };
  } catch {
    // dinac://open?token=… parfois mal parsé : fallback manuel
    const m = /[?&]token=([^&]+)/.exec(raw);
    const e = /[?&]expire_le=([^&]+)/.exec(raw);
    return {
      token: m ? decodeURIComponent(m[1]) : undefined,
      expire_le: e ? decodeURIComponent(e[1]) : undefined,
    };
  }
}

async function applyHandoffToken(token: string, expire?: string) {
  error = "";
  message = "Reprise de la session navigateur…";
  renderLogin();
  online = await api.isOnline();
  if (!online) {
    error = "Internet requis pour reprendre la session web.";
    renderLogin();
    return;
  }
  const me = await api.fetchMe(token);
  if (!me.ok || !me.utilisateur) {
    error = me.erreur || "Handoff refusé — reconnectez-vous dans l’app.";
    renderLogin();
    return;
  }
  await store.saveSession({
    token,
    utilisateur: me.utilisateur,
    expire_le: expire,
  });
  user = me.utilisateur;
  expireLe = expire || null;
  message = "Session reprise depuis le navigateur.";
  await doSync();
  startSyncLoop((await store.getConfig()).syncIntervalSec);
}

function watchDeepLinks() {
  void CapApp.addListener("appUrlOpen", ({ url }) => {
    const { token, expire_le } = parseHandoffUrl(url);
    if (token) void applyHandoffToken(token, expire_le);
  });
}

function showUpdateDialog(info: update.UpdateInfo) {
  const existing = document.getElementById("update-dialog");
  if (existing) existing.remove();
  const wrap = document.createElement("div");
  wrap.id = "update-dialog";
  wrap.className = "update-backdrop";
  wrap.innerHTML = `<div class="update-dialog" role="dialog" aria-modal="true">
    <h2>Mise à jour disponible</h2>
    <p>Version <strong>${esc(info.latest)}</strong> disponible
      (installée : ${esc(info.current)}).</p>
    <p class="hint">Téléchargez le nouvel APK puis installez-le (autoriser les sources inconnues si demandé).</p>
    <div class="actions">
      <button type="button" id="upd-install">Télécharger / Installer</button>
      <button type="button" class="secondary" id="upd-later">Plus tard</button>
    </div>
  </div>`;
  document.body.appendChild(wrap);
  document.getElementById("upd-install")!.addEventListener("click", () => {
    update.openApkDownload(info.apkUrl);
    wrap.remove();
  });
  document.getElementById("upd-later")!.addEventListener("click", () => {
    void update.skipVersion(info.latest);
    wrap.remove();
  });
}

async function maybeCheckUpdate(force = false) {
  if (!(await api.isOnline())) return;
  const info = await update.checkForUpdate({ force });
  if (info) showUpdateDialog(info);
}

function startUpdateLoop() {
  // Au démarrage + toutes les 6 h
  void maybeCheckUpdate(true);
  window.setInterval(() => void maybeCheckUpdate(false), 6 * 60 * 60 * 1000);
}

async function boot() {
  watchDeepLinks();
  startUpdateLoop();

  // Deep link au froid (CTA web « Ouvrir » avec token)
  try {
    const launch = await CapApp.getLaunchUrl();
    const { token, expire_le } = parseHandoffUrl(launch?.url);
    if (token) {
      await applyHandoffToken(token, expire_le);
      return;
    }
  } catch {
    /* pas de launch URL */
  }

  const session = await store.getSession();
  online = await api.isOnline();
  if (session.ok && session.utilisateur) {
    user = session.utilisateur;
    expireLe = session.expire_le || null;
    await refreshSnap();
    startSyncLoop((await store.getConfig()).syncIntervalSec);
    if (online) await doSync();
    else {
      message = "Session locale — modules offline actifs.";
      render();
    }
    return;
  }
  if (session.reason === "expired") {
    error = "Session expirée — Internet requis pour valider à nouveau.";
  }
  renderLogin();
}

void boot();
