const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("dinac", {
  getConfig: () => ipcRenderer.invoke("config:get"),
  setConfig: (partial) => ipcRenderer.invoke("config:set", partial),
  login: (login, password) =>
    ipcRenderer.invoke("auth:login", { login, password }),
  logout: () => ipcRenderer.invoke("auth:logout"),
  session: () => ipcRenderer.invoke("auth:session"),
  online: () => ipcRenderer.invoke("net:online"),
  pull: () => ipcRenderer.invoke("sync:pull"),
  push: () => ipcRenderer.invoke("sync:push"),
  listComptes: () => ipcRenderer.invoke("comptes:list"),
  createCompteLocal: (payload) =>
    ipcRenderer.invoke("comptes:createLocal", payload),
  listOutbox: () => ipcRenderer.invoke("outbox:list"),
  probeNas: (nasPath) => ipcRenderer.invoke("nas:probe", nasPath),
  exportDay: (jour) => ipcRenderer.invoke("day:export", { jour }),
  importDay: () => ipcRenderer.invoke("day:import"),
});
