import { Preferences } from "@capacitor/preferences";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";

export type User = {
  id: string;
  login: string;
  nomComplet: string;
  role: string;
};

export type Config = {
  apiUrl: string;
  syncIntervalSec: number;
};

export type Snapshot = {
  comptes: any[];
  journaux: any[];
  exercices: any[];
  ecritures: any[];
  tiers: any[];
  banque: { comptes_bancaires: any[]; releves: any[] };
  audit: any[];
  profil: any | null;
  axes: any[];
  pending: number;
  referentiel?: string;
};

const DEFAULT_CONFIG: Config = {
  apiUrl: "https://dinac.stickrdc.cd",
  syncIntervalSec: 20,
};

const KEYS = {
  config: "dinac.config",
  token: "dinac.token",
  user: "dinac.user",
  expire: "dinac.expire_le",
  outbox: "dinac.outbox",
  snap: "dinac.snap.",
};

async function getJson<T>(key: string, fallback: T): Promise<T> {
  const { value } = await Preferences.get({ key });
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

async function setJson(key: string, data: unknown) {
  await Preferences.set({ key, value: JSON.stringify(data) });
}

export async function getConfig(): Promise<Config> {
  return getJson(KEYS.config, DEFAULT_CONFIG);
}

export async function setConfig(partial: Partial<Config>) {
  const cur = await getConfig();
  await setJson(KEYS.config, { ...cur, ...partial });
}

export async function saveSession(opts: {
  token: string;
  utilisateur: User;
  expire_le?: string | null;
}) {
  await Preferences.set({ key: KEYS.token, value: opts.token });
  await setJson(KEYS.user, opts.utilisateur);
  if (opts.expire_le) {
    await Preferences.set({ key: KEYS.expire, value: opts.expire_le });
  }
}

export async function clearSession() {
  await Preferences.remove({ key: KEYS.token });
  await Preferences.remove({ key: KEYS.user });
  await Preferences.remove({ key: KEYS.expire });
}

export async function getSession(): Promise<{
  ok: boolean;
  utilisateur?: User;
  token?: string;
  expire_le?: string | null;
  reason?: string;
}> {
  const { value: token } = await Preferences.get({ key: KEYS.token });
  const utilisateur = await getJson<User | null>(KEYS.user, null);
  const { value: expire_le } = await Preferences.get({ key: KEYS.expire });
  if (!token || !utilisateur) return { ok: false };
  if (expire_le && new Date(expire_le).getTime() < Date.now()) {
    await clearSession();
    return { ok: false, reason: "expired" };
  }
  return { ok: true, token, utilisateur, expire_le };
}

async function loadEntity(name: string, fallback: any) {
  return getJson(KEYS.snap + name, fallback);
}

async function saveEntity(name: string, records: any) {
  await setJson(KEYS.snap + name, records);
}

export async function applyBundle(bundle: Record<string, any>) {
  if (bundle.comptes) await saveEntity("comptes", bundle.comptes);
  if (bundle.journaux) await saveEntity("journaux", bundle.journaux);
  if (bundle.exercices) await saveEntity("exercices", bundle.exercices);
  if (bundle.ecritures) await saveEntity("ecritures", bundle.ecritures);
  if (bundle.tiers) await saveEntity("tiers", bundle.tiers);
  if (bundle.banque) await saveEntity("banque", bundle.banque);
  if (bundle.audit) await saveEntity("audit", bundle.audit);
  if (bundle.profil !== undefined) await saveEntity("profil", bundle.profil);
  if (bundle.axes) await saveEntity("axes", bundle.axes);
}

export async function snapshot(): Promise<Snapshot> {
  const outbox = await getOutbox();
  return {
    comptes: await loadEntity("comptes", []),
    journaux: await loadEntity("journaux", []),
    exercices: await loadEntity("exercices", []),
    ecritures: await loadEntity("ecritures", []),
    tiers: await loadEntity("tiers", []),
    banque: await loadEntity("banque", { comptes_bancaires: [], releves: [] }),
    audit: await loadEntity("audit", []),
    profil: await loadEntity("profil", null),
    axes: await loadEntity("axes", []),
    referentiel: "SYCEBNL",
    pending: outbox.length,
  };
}

export async function getOutbox(): Promise<any[]> {
  return getJson(KEYS.outbox, []);
}

export async function setOutbox(ops: any[]) {
  await setJson(KEYS.outbox, ops);
}

export async function enqueue(op: any) {
  const ops = await getOutbox();
  ops.push({ ...op, id: op.id || crypto.randomUUID(), ts: new Date().toISOString() });
  await setOutbox(ops);
}

export async function exportDayPack(): Promise<{
  ok: boolean;
  path?: string;
  erreur?: string;
  jour?: string;
  ops?: number;
}> {
  try {
    const jour = new Date().toISOString().slice(0, 10);
    const snap = await snapshot();
    const outbox = await getOutbox();
    const pack = {
      format: "dinac-day-pack",
      version: 1,
      plateforme: "android",
      jour,
      exporte_le: new Date().toISOString(),
      snapshot: {
        comptes: snap.comptes,
        journaux: snap.journaux,
        exercices: snap.exercices,
        ecritures: snap.ecritures,
        tiers: snap.tiers,
      },
      outbox,
    };
    const name = `dinac-day-pack-${jour}.json`;
    await Filesystem.writeFile({
      path: name,
      data: JSON.stringify(pack, null, 2),
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
    });
    const uri = await Filesystem.getUri({
      path: name,
      directory: Directory.Documents,
    });
    return { ok: true, path: uri.uri, jour, ops: outbox.length };
  } catch (e: any) {
    return { ok: false, erreur: e?.message || String(e) };
  }
}
