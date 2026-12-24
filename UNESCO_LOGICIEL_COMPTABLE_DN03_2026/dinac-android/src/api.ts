import { Network } from "@capacitor/network";
import {
  applyBundle,
  enregistrerRestrictionProjets,
  getConfig,
  getOutbox,
  getSession,
  saveSession,
  setOutbox,
  type User,
} from "./store";

export async function request(path: string, init: RequestInit = {}) {
  return apiFetch(path, init);
}

export async function isOnline(): Promise<boolean> {
  let reseau = navigator.onLine;
  try {
    const st = await Network.getStatus();
    reseau = Boolean(st.connected);
  } catch {
    reseau = navigator.onLine;
  }
  if (!reseau) return false;
  try {
    const cfg = await getConfig();
    const base = String(cfg.apiUrl || "").replace(/\/$/, "");
    if (!base) return false;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(`${base}/api/version`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

export async function sessionLive(): Promise<boolean> {
  if (!(await isOnline())) return false;
  const session = await getSession();
  if (!session.token) return false;
  try {
    const res = await apiFetch("/api/auth/me");
    return res.ok;
  } catch {
    return false;
  }
}

async function apiFetch(path: string, init: RequestInit = {}) {
  const cfg = await getConfig();
  const base = String(cfg.apiUrl || "").replace(/\/$/, "");
  const session = await getSession();
  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-Dinac-Livres": "1",
    ...(init.headers as Record<string, string>),
  };
  if (session.token) headers.Authorization = `Bearer ${session.token}`;
  if (init.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  const res = await fetch(`${base}${path}`, { ...init, headers });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { ok: res.ok, status: res.status, data };
}

export async function login(
  login: string,
  password: string
): Promise<{
  ok: boolean;
  utilisateur?: User;
  token?: string;
  expire_le?: string;
  erreur?: string;
}> {
  const cfg = await getConfig();
  const base = String(cfg.apiUrl || "").replace(/\/$/, "");
  let res: Response;
  try {
    res = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-Dinac-Livres": "1",
      },
      body: JSON.stringify({ login, password, client: "android", livres: true }),
    });
  } catch {
    return {
      ok: false,
      erreur: `Réseau : impossible de joindre ${base}. Vérifiez Internet / URL API.`,
    };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { ok: false, erreur: data.erreur || data.message || "Connexion refusée" };
  }
  if (!data.token) {
    return {
      ok: false,
      erreur:
        "Le serveur n’a pas renvoyé de jeton (client android). Mettez à jour l’API web DINAC.",
    };
  }
  return {
    ok: true,
    utilisateur: data.utilisateur,
    token: data.token,
    expire_le: data.expire_le,
  };
}

/** Valide un Bearer (handoff web → app) et renvoie l’utilisateur. */
export async function fetchMe(
  token: string
): Promise<{ ok: boolean; utilisateur?: User; erreur?: string }> {
  const cfg = await getConfig();
  const base = String(cfg.apiUrl || "").replace(/\/$/, "");
  try {
    const res = await fetch(`${base}/api/auth/me`, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        "X-Dinac-Livres": "1",
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.utilisateur) {
      return { ok: false, erreur: data.erreur || "Jeton invalide ou expiré" };
    }
    await enregistrerRestrictionProjets({
      projets_restreints: data.projets_restreints === true,
      projets_autorises: data.projets_autorises ?? null,
    });
    return { ok: true, utilisateur: data.utilisateur };
  } catch {
    return { ok: false, erreur: `Réseau : impossible de joindre ${base}` };
  }
}

export async function pullAll() {
  const res = await apiFetch("/api/sync/pull?entity=all");
  if (!res.ok) {
    return { ok: false, erreur: res.data?.erreur || `Pull HTTP ${res.status}` };
  }
  const bundle = res.data?.bundle || res.data || {};
  await applyBundle(bundle);
  return { ok: true };
}

export async function pushOutbox() {
  const ops = await getOutbox();
  if (!ops.length) return { ok: true, conflicts: [] as any[] };
  const res = await apiFetch("/api/sync/push", {
    method: "POST",
    body: JSON.stringify({ ops, client: "android" }),
  });
  if (!res.ok) {
    return { ok: false, erreur: res.data?.erreur || `Push HTTP ${res.status}` };
  }
  const applied = res.data?.applied || ops.length;
  const remaining = ops.slice(applied);
  await setOutbox(remaining);
  return { ok: true, conflicts: res.data?.conflicts || [] };
}

export async function changerLivre(
  livre: "exercice" | "reel"
): Promise<{ ok: boolean; utilisateur?: User; erreur?: string }> {
  const res = await apiFetch("/api/auth/livre", {
    method: "POST",
    body: JSON.stringify({ livre }),
  });
  if (!res.ok || !res.data?.utilisateur) {
    return {
      ok: false,
      erreur: res.data?.erreur || `Livre HTTP ${res.status}`,
    };
  }
  const session = await getSession();
  if (session.token) {
    await saveSession({
      token: session.token,
      utilisateur: res.data.utilisateur,
      expire_le: session.expire_le,
    });
  }
  return { ok: true, utilisateur: res.data.utilisateur };
}

export async function fullSync() {
  const online = await isOnline();
  if (!online) return { ok: false, offline: true, erreur: "Hors ligne" };
  const pushed = await pushOutbox();
  if (!pushed.ok) return pushed;
  const pulled = await pullAll();
  if (!pulled.ok) return pulled;
  return { ok: true, conflicts: pushed.conflicts || [] };
}
