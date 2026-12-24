const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("dinac", {
  getConfig: () => ipcRenderer.invoke("config:get"),
  setConfig: (partial) => ipcRenderer.invoke("config:set", partial),
  login: (login, password) =>
    ipcRenderer.invoke("auth:login", { login, password }),
  loginGoogle: () => ipcRenderer.invoke("auth:loginGoogle"),
  logout: () => ipcRenderer.invoke("auth:logout"),
  changerLivre: (livre) => ipcRenderer.invoke("auth:changerLivre", livre),
  session: () => ipcRenderer.invoke("auth:session"),
  onDeepLink: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on("auth:deep-link", handler);
    return () => ipcRenderer.removeListener("auth:deep-link", handler);
  },
  online: () => ipcRenderer.invoke("net:online"),
  pull: () => ipcRenderer.invoke("sync:pull"),
  push: () => ipcRenderer.invoke("sync:push"),
  listComptes: () => ipcRenderer.invoke("comptes:list"),
  createCompteLocal: (payload) =>
    ipcRenderer.invoke("comptes:createLocal", payload),
  updateCompteLocal: (payload) =>
    ipcRenderer.invoke("comptes:updateLocal", payload),
  deleteCompteLocal: (payload) =>
    ipcRenderer.invoke("comptes:deleteLocal", payload),
  listOutbox: () => ipcRenderer.invoke("outbox:list"),
  probeNas: (nasPath) => ipcRenderer.invoke("nas:probe", nasPath),
  exportDay: (jour) => ipcRenderer.invoke("day:export", { jour }),
  importDay: () => ipcRenderer.invoke("day:import"),
  snapshot: () => ipcRenderer.invoke("modules:snapshot"),
  grandLivre: (compteId, filtres) =>
    ipcRenderer.invoke("modules:grandLivre", { compteId, filtres }),
  consultationAxes: (filtres) =>
    ipcRenderer.invoke("modules:consultationAxes", filtres),
  createEcriture: (payload) =>
    ipcRenderer.invoke("modules:createEcriture", payload),
  createTiers: (payload) => ipcRenderer.invoke("modules:createTiers", payload),
  setRelevePointe: (payload) =>
    ipcRenderer.invoke("modules:setRelevePointe", payload),
  setLignePointe: (payload) =>
    ipcRenderer.invoke("modules:setLignePointe", payload),
  openPieceJointe: (chemin) =>
    ipcRenderer.invoke("modules:openPieceJointe", chemin),
  exportCsv: (type, filtres) =>
    ipcRenderer.invoke("modules:exportCsv", type, filtres),
  apiRequest: (payload) => ipcRenderer.invoke("api:request", payload),
  saveTauxCache: (data) => ipcRenderer.invoke("cache:saveTaux", data),
  saveBudgetCache: (data) => ipcRenderer.invoke("cache:saveBudget", data),
  saveRhAgentsCache: (records) =>
    ipcRenderer.invoke("cache:saveRhAgents", records),
  getVersion: () => ipcRenderer.invoke("app:version"),
  checkUpdate: () => ipcRenderer.invoke("updater:check"),
  installUpdate: () => ipcRenderer.invoke("updater:install"),
  cleanupUpdates: () => ipcRenderer.invoke("updater:cleanup"),
  onUpdateAvailable: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on("updater:available", handler);
    return () => ipcRenderer.removeListener("updater:available", handler);
  },
  onUpdateDownloaded: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on("updater:downloaded", handler);
    return () => ipcRenderer.removeListener("updater:downloaded", handler);
  },
  onUpdateStatus: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on("updater:status", handler);
    return () => ipcRenderer.removeListener("updater:status", handler);
  },
  onMenuExportDay: (cb) => {
    const handler = () => cb();
    ipcRenderer.on("menu:export-day", handler);
    return () => ipcRenderer.removeListener("menu:export-day", handler);
  },
  onMenuImportDay: (cb) => {
    const handler = () => cb();
    ipcRenderer.on("menu:import-day", handler);
    return () => ipcRenderer.removeListener("menu:import-day", handler);
  },
  onMenuCheckUpdate: (cb) => {
    const handler = () => cb();
    ipcRenderer.on("menu:check-update", handler);
    return () => ipcRenderer.removeListener("menu:check-update", handler);
  },
  onMenuOpenModule: (cb) => {
    const handler = (_e, moduleId) => cb(moduleId);
    ipcRenderer.on("menu:open-module", handler);
    return () => ipcRenderer.removeListener("menu:open-module", handler);
  },
});
