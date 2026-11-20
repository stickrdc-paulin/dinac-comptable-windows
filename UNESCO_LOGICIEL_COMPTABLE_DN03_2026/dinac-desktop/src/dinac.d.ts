export type DinacUser = {
  id: string;
  login: string;
  nomComplet: string;
  role: string;
};

export type Compte = {
  id: string;
  numero: string;
  libelle: string;
  classe: number;
  type_compte: string;
  sens_solde: string;
  actif: boolean;
  cree_le?: string;
  modifie_le?: string;
};

export type DinacApi = {
  getConfig: () => Promise<{
    apiUrl: string;
    nasPath: string;
    syncIntervalSec: number;
  }>;
  setConfig: (partial: Record<string, unknown>) => Promise<{
    apiUrl: string;
    nasPath: string;
    syncIntervalSec: number;
  }>;
  login: (
    login: string,
    password: string
  ) => Promise<{ ok: boolean; utilisateur?: DinacUser; erreur?: string }>;
  logout: () => Promise<{ ok: boolean }>;
  session: () => Promise<{
    tokenPresent: boolean;
    utilisateur: DinacUser | null;
  }>;
  online: () => Promise<{
    online: boolean;
    status?: number;
    nas: { ok: boolean; reason?: string };
    error?: string;
  }>;
  pull: () => Promise<{
    ok: boolean;
    records?: Compte[];
    count?: number;
    received?: number;
    erreur?: string;
  }>;
  push: () => Promise<{
    ok: boolean;
    pending?: number;
    conflicts?: unknown[];
    erreur?: string;
  }>;
  listComptes: () => Promise<{
    records: Compte[];
    pending: number;
    serveur_heure: string | null;
  }>;
  createCompteLocal: (payload: {
    numero: string;
    libelle: string;
    classe: number;
    type_compte: string;
    sens_solde: string;
  }) => Promise<{ record: Compte; pending: number }>;
  listOutbox: () => Promise<unknown[]>;
  probeNas: (nasPath?: string) => Promise<{ ok: boolean; reason?: string }>;
};

declare global {
  interface Window {
    dinac: DinacApi;
  }
}

export {};
