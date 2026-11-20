type Compte = {
  id: string;
  numero: string;
  libelle: string;
  classe: number;
  type_compte: string;
  sens_solde: string;
  actif: boolean;
};

type User = {
  id: string;
  login: string;
  nomComplet: string;
  role: string;
};

const appEl = document.getElementById("app")!;

let user: User | null = null;
let online = false;
let wasOnline = false;
let nasOk = false;
let pending = 0;
let comptes: Compte[] = [];
let message = "";
let error = "";
let syncTimer: number | undefined;
let expireLe: string | null = null;

function esc(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function refreshConnectivity() {
  const prev = online;
  const st = await window.dinac.online();
  online = Boolean(st.online);
  nasOk = Boolean(st.nas?.ok);
  // R3 — sync auto dès que la connexion revient
  if (user && !prev && online && wasOnline !== false) {
    /* first boot handled separately */
  }
  if (user && !prev && online) {
    message = "Connexion rétablie — synchronisation automatique…";
    render();
    await doSync(true, false);
  }
  wasOnline = online;
}

async function refreshComptes() {
  const data = await window.dinac.listComptes();
  comptes = data.records || [];
  pending = data.pending || 0;
}

async function doSync(full = true, rerender = true) {
  error = "";
  if (rerender) message = "";
  const st = await window.dinac.online();
  online = Boolean(st.online);
  nasOk = Boolean(st.nas?.ok);
  if (!online) {
    message = "Hors ligne — travail local OK · file / NAS · export jour disponible.";
    if (rerender) render();
    return;
  }
  if (full) {
    const pushed = await window.dinac.push();
    if (!pushed.ok) {
      error = pushed.erreur || "Échec push";
      if (rerender) render();
      return;
    }
    if (pushed.conflicts && pushed.conflicts.length) {
      message = `${pushed.conflicts.length} conflit(s) — à traiter.`;
    }
  }
  const pulled = await window.dinac.pull();
  if (!pulled.ok) {
    error = pulled.erreur || "Échec pull";
    if (rerender) render();
    return;
  }
  await refreshComptes();
  if (!message) {
    message = `Sync OK — ${pulled.received ?? 0} reçu(s), ${comptes.length} compte(s), file ${pending}.`;
  }
  wasOnline = true;
  if (rerender) render();
}

function startSyncLoop(sec: number) {
  if (syncTimer) window.clearInterval(syncTimer);
  const ms = Math.max(8, sec || 20) * 1000;
  syncTimer = window.setInterval(() => {
    if (!user) return;
    void (async () => {
      const prev = online;
      await refreshConnectivity();
      // refreshConnectivity already syncs on edge; periodic sync if already online
      if (online && prev) await doSync(true);
    })();
  }, ms);
}

function renderStatusChips() {
  const netClass = online ? "ok" : "warn";
  const nasClass = nasOk ? "ok" : "bad";
  return `
    <div class="status-row">
      <span class="chip ${netClass}"><span class="dot"></span>${online ? "En ligne" : "Hors ligne"}</span>
      <span class="chip ${nasClass}"><span class="dot"></span>NAS ${nasOk ? "OK" : "KO"}</span>
      <span class="chip"><span class="dot"></span>File ${pending}</span>
      ${user ? `<span class="chip">Session locale · ${esc(user.nomComplet)}</span>` : ""}
    </div>
  `;
}

function renderLogin() {
  appEl.innerHTML = `
    <div class="login-wrap">
      <form class="login-card" id="login-form">
        <h1>DINAC Comptable</h1>
        <p>Validation du compte <strong>uniquement en ligne</strong> (base cloud). Ensuite : session locale et travail offline.</p>
        ${error ? `<div class="err">${esc(error)}</div>` : ""}
        ${message ? `<div class="okmsg">${esc(message)}</div>` : ""}
        <label for="login">Identifiant</label>
        <input id="login" name="login" autocomplete="username" required />
        <label for="password">Mot de passe</label>
        <input id="password" name="password" type="password" autocomplete="current-password" required />
        <button type="submit" id="btn-login">Connexion (Internet requis)</button>
        <div class="config-box">
          <label for="apiUrl">URL API</label>
          <input id="apiUrl" name="apiUrl" />
          <label for="nasPath">Chemin partage réseau / NAS</label>
          <input id="nasPath" name="nasPath" placeholder="\\\\serveur\\DINAC ou D:\\DINAC-sync" />
          <p class="hint">Sans Internet : si une session locale valide existe déjà, l’app s’ouvre seule au démarrage.</p>
        </div>
      </form>
    </div>
  `;

  void window.dinac.getConfig().then((cfg) => {
    (document.getElementById("apiUrl") as HTMLInputElement).value = cfg.apiUrl;
    (document.getElementById("nasPath") as HTMLInputElement).value =
      cfg.nasPath || "";
  });

  document.getElementById("login-form")!.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    error = "";
    message = "";
    const st = await window.dinac.online();
    if (!st.online) {
      error =
        "Internet requis pour valider le compte (vérification base en ligne).";
      renderLogin();
      return;
    }
    const login = (document.getElementById("login") as HTMLInputElement).value;
    const password = (document.getElementById("password") as HTMLInputElement)
      .value;
    const apiUrl = (document.getElementById("apiUrl") as HTMLInputElement).value;
    const nasPath = (document.getElementById("nasPath") as HTMLInputElement)
      .value;
    await window.dinac.setConfig({ apiUrl, nasPath });
    const res = await window.dinac.login(login, password);
    if (!res.ok || !res.utilisateur) {
      error =
        res.erreur ||
        (res.offline
          ? "Internet requis pour valider le compte."
          : "Connexion refusée");
      renderLogin();
      return;
    }
    user = res.utilisateur;
    await refreshConnectivity();
    await doSync(true);
    const cfg = await window.dinac.getConfig();
    startSyncLoop(cfg.syncIntervalSec);
    render();
  });
}

function renderApp() {
  appEl.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <div class="brand">
          <strong>DINAC Comptable</strong>
          <span>${online ? "Sync cloud active" : "Mode offline · sync auto au retour"}</span>
        </div>
        ${renderStatusChips()}
      </header>
      <main class="main">
        <div class="panel">
          <div class="actions">
            <button type="button" id="btn-sync">Synchroniser</button>
            <button type="button" class="secondary" id="btn-export">Exporter le jour</button>
            <button type="button" class="secondary" id="btn-import">Importer un paquet</button>
            <button type="button" class="secondary" id="btn-refresh">Rafraîchir local</button>
            <button type="button" class="secondary" id="btn-config">Config NAS / API</button>
            <button type="button" class="secondary" id="btn-logout">Déconnexion</button>
          </div>
          ${error ? `<div class="err">${esc(error)}</div>` : ""}
          ${message ? `<div class="okmsg">${esc(message)}</div>` : ""}
          ${
            expireLe
              ? `<p class="hint">Session locale jusqu’au ${esc(new Date(expireLe).toLocaleString("fr-FR"))}.</p>`
              : ""
          }

          <h2 style="margin:0.4rem 0 0.75rem;font-size:1.05rem;">Plan comptable (local)</h2>
          <form id="create-form" class="grid-2" style="margin-bottom:1rem;">
            <div>
              <label for="numero">N° compte</label>
              <input id="numero" required placeholder="401000" />
            </div>
            <div>
              <label for="libelle">Libellé</label>
              <input id="libelle" required placeholder="Fournisseurs" />
            </div>
            <div>
              <label for="classe">Classe</label>
              <input id="classe" type="number" min="1" max="8" value="4" required />
            </div>
            <div>
              <label for="type_compte">Type</label>
              <select id="type_compte">
                <option value="actif">actif</option>
                <option value="passif" selected>passif</option>
                <option value="charge">charge</option>
                <option value="produit">produit</option>
                <option value="hors_bilan">hors_bilan</option>
              </select>
            </div>
            <div>
              <label for="sens_solde">Sens solde</label>
              <select id="sens_solde">
                <option value="debiteur">débiteur</option>
                <option value="crediteur" selected>créditeur</option>
              </select>
            </div>
            <div style="display:flex;align-items:flex-end;">
              <button type="submit">Ajouter (file sync)</button>
            </div>
          </form>

          <table>
            <thead>
              <tr>
                <th>N°</th>
                <th>Libellé</th>
                <th>Classe</th>
                <th>Type</th>
                <th>Actif</th>
              </tr>
            </thead>
            <tbody>
              ${
                comptes.length
                  ? comptes
                      .map(
                        (c) => `<tr>
                    <td class="num">${esc(c.numero)}</td>
                    <td>${esc(c.libelle)}</td>
                    <td class="num">${c.classe}</td>
                    <td>${esc(c.type_compte)}</td>
                    <td>${c.actif ? "oui" : "non"}</td>
                  </tr>`
                      )
                      .join("")
                  : `<tr><td colspan="5">Aucun compte en cache — première sync online requise pour initialiser.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </main>
    </div>
  `;

  document
    .getElementById("btn-sync")!
    .addEventListener("click", () => void doSync(true));
  document.getElementById("btn-export")!.addEventListener("click", async () => {
    error = "";
    const res = await window.dinac.exportDay();
    if (res.annule) return;
    if (!res.ok) {
      error = res.erreur || "Export impossible";
      render();
      return;
    }
    message = `Export jour ${res.jour} — ${res.ops} op(s). JSON : ${res.jsonPath}. HTML (→ PDF) : ${res.htmlPath}`;
    render();
  });
  document.getElementById("btn-import")!.addEventListener("click", async () => {
    error = "";
    const res = await window.dinac.importDay();
    if (res.annule) return;
    if (!res.ok) {
      error = res.erreur || "Import impossible";
      render();
      return;
    }
    await refreshComptes();
    message = `Import jour ${res.jour} — ${res.added} op(s) ajoutée(s). File ${res.pending}. Complétez puis sync online.`;
    if (online) await doSync(true);
    else render();
  });
  document.getElementById("btn-refresh")!.addEventListener("click", async () => {
    await refreshComptes();
    await refreshConnectivity();
    message = "Cache local rechargé.";
    render();
  });
  document.getElementById("btn-logout")!.addEventListener("click", async () => {
    await window.dinac.logout();
    user = null;
    comptes = [];
    pending = 0;
    expireLe = null;
    if (syncTimer) window.clearInterval(syncTimer);
    renderLogin();
  });
  document.getElementById("btn-config")!.addEventListener("click", async () => {
    const cfg = await window.dinac.getConfig();
    const apiUrl = window.prompt("URL API", cfg.apiUrl);
    if (apiUrl == null) return;
    const nasPath = window.prompt("Chemin NAS / partage", cfg.nasPath || "");
    if (nasPath == null) return;
    await window.dinac.setConfig({ apiUrl, nasPath });
    const probe = await window.dinac.probeNas(nasPath);
    nasOk = probe.ok;
    message = probe.ok
      ? "Config enregistrée — NAS accessible."
      : `Config enregistrée — NAS: ${probe.reason || "inaccessible"}`;
    await refreshConnectivity();
    render();
  });

  document
    .getElementById("create-form")!
    .addEventListener("submit", async (ev) => {
      ev.preventDefault();
      error = "";
      const payload = {
        numero: (document.getElementById("numero") as HTMLInputElement).value,
        libelle: (document.getElementById("libelle") as HTMLInputElement).value,
        classe: Number(
          (document.getElementById("classe") as HTMLInputElement).value
        ),
        type_compte: (
          document.getElementById("type_compte") as HTMLSelectElement
        ).value,
        sens_solde: (document.getElementById("sens_solde") as HTMLSelectElement)
          .value,
      };
      const res = await window.dinac.createCompteLocal(payload);
      pending = res.pending;
      await refreshComptes();
      message = "Compte ajouté en local — en file d’attente sync.";
      if (online) await doSync(true);
      else render();
    });
}

function render() {
  if (!user) renderLogin();
  else renderApp();
}

async function boot() {
  const session = await window.dinac.session();
  if (session.ok && session.utilisateur) {
    // R2 — session locale : ouvrir même hors ligne
    user = session.utilisateur;
    expireLe = session.expire_le || null;
    await refreshConnectivity();
    await refreshComptes();
    const cfg = await window.dinac.getConfig();
    startSyncLoop(cfg.syncIntervalSec);
    if (online) await doSync(true);
    else {
      message =
        "Session locale active — mode offline. Sync automatique dès le retour Internet.";
      render();
    }
    return;
  }
  if (session.reason === "expired") {
    error =
      "Session locale expirée. Internet requis pour valider à nouveau le compte.";
  }
  renderLogin();
}

void boot();
