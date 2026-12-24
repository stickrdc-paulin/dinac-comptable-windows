export type DinacUser = {
  id: string;
  login: string;
  nomComplet: string;
  role: string;
  livre?: "exercice" | "reel";
  peutChoisirLivre?: boolean;
};

export type Compte = {
  id: string;
  numero: string;
  libelle: string;
  classe: number;
  type_compte: string;
  sens_solde: string;
  actif: boolean;
  referentiel?: string;
  autorise_saisie?: boolean;
  compte_systeme?: boolean;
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
  ) => Promise<{
    ok: boolean;
    utilisateur?: DinacUser;
    erreur?: string;
    offline?: boolean;
  }>;
  loginGoogle?: () => Promise<{ ok: boolean; erreur?: string }>;
  logout: () => Promise<{ ok: boolean }>;
  changerLivre?: (
    livre: "exercice" | "reel"
  ) => Promise<{ ok: boolean; utilisateur?: DinacUser; erreur?: string }>;
  session: () => Promise<{
    ok: boolean;
    reason?: string;
    tokenPresent: boolean;
    utilisateur: DinacUser | null;
    expire_le?: string | null;
  }>;
  onDeepLink?: (
    cb: (data: {
      status?: string;
      token?: string;
      expire_le?: string;
      email?: string;
      message?: string;
      url?: string;
    }) => void
  ) => () => void;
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
    full?: boolean;
  }>;
  push: () => Promise<{
    ok: boolean;
    pending?: number;
    conflicts?: unknown[];
    rejected?: { message?: string; client_op_id?: string }[];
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
  updateCompteLocal: (payload: {
    id: string;
    libelle: string;
    actif?: boolean;
  }) => Promise<{ record: Compte; pending: number }>;
  deleteCompteLocal: (payload: {
    id: string;
  }) => Promise<{
    mode: "delete" | "deactivate";
    record: Compte;
    pending: number;
    message?: string;
  }>;
  listOutbox: () => Promise<unknown[]>;
  probeNas: (nasPath?: string) => Promise<{ ok: boolean; reason?: string }>;
  exportDay: (jour?: string) => Promise<{
    ok: boolean;
    annule?: boolean;
    jour?: string;
    ops?: number;
    jsonPath?: string;
    htmlPath?: string;
    erreur?: string;
  }>;
  importDay: () => Promise<{
    ok: boolean;
    annule?: boolean;
    jour?: string;
    added?: number;
    pending?: number;
    erreur?: string;
  }>;
  snapshot: () => Promise<{
    pending: number;
    serveur_heure: string | null;
    referentiel?: string;
    comptes: Compte[];
    journaux: unknown[];
    exercices: unknown[];
    ecritures: unknown[];
    tiers: unknown[];
    banque: { comptes_bancaires: unknown[]; releves: unknown[] };
    audit: unknown[];
    profil?: {
      referentiel?: string;
      type_entite?: string;
      regime?: string;
      libelle?: string;
      code_projet?: string;
    } | null;
    axes?: { id: string; code: string; libelle: string; type_axe: string; actif?: boolean }[];
    projet_bailleurs?: { axe_projet_id: string; axe_bailleur_id: string }[] | null;
    balance: unknown[];
    taux?: {
      date?: string | null;
      tauxAchatUsd?: number | null;
      tauxVenteUsd?: number | null;
      historique?: unknown[];
    };
    budget?: { exercice?: unknown; lignes?: unknown[]; parts?: unknown[] };
    rhAgents?: unknown[];
    etats: {
      charges: number;
      produits: number;
      resultat: number;
      actifs: number;
      passifs: number;
      emploisRessources?: unknown;
      compteExploitation?: unknown;
      recoTresorerie?: unknown;
      executionBudgetaire?: unknown;
      bilan?: unknown;
      annexes?: unknown;
      cdrN1?: unknown;
    };
  }>;
  grandLivre: (
    compteId: string | null,
    filtres?: { projet?: string; fonds?: string; bailleur?: string } | null
  ) => Promise<
    {
      date: string;
      journal: string;
      libelle: string;
      debit: number;
      credit: number;
      cumul: number;
      devise: string;
    }[]
  >;
  consultationAxes: (filtres?: {
    projet?: string;
    fonds?: string;
    bailleur?: string;
  } | null) => Promise<{
    balance: unknown[];
    etats: {
      charges: number;
      produits: number;
      resultat: number;
      actifs: number;
      passifs: number;
      emploisRessources?: unknown;
      compteExploitation?: unknown;
      recoTresorerie?: unknown;
      executionBudgetaire?: unknown;
      bilan?: unknown;
      annexes?: unknown;
      cdrN1?: unknown;
    };
  }>;
  createEcriture: (payload: Record<string, unknown>) => Promise<{
    ok: boolean;
    erreur?: string;
    record?: unknown;
    pending?: number;
  }>;
  createTiers: (payload: Record<string, unknown>) => Promise<{
    ok: boolean;
    erreur?: string;
    record?: unknown;
    pending?: number;
  }>;
  setRelevePointe: (payload: {
    id: string;
    pointe: boolean;
  }) => Promise<{ ok: boolean; erreur?: string; pending?: number }>;
  setLignePointe: (payload: {
    ligneId: string;
    pointe: boolean;
  }) => Promise<{ ok: boolean; erreur?: string; pending?: number }>;
  openPieceJointe: (
    chemin: string
  ) => Promise<{ ok: boolean; erreur?: string }>;
  exportCsv: (
    type: string,
    filtres?: { projet?: string; fonds?: string; bailleur?: string } | null
  ) => Promise<{ ok: boolean; csv?: string; erreur?: string }>;
  apiRequest?: (payload: {
    method?: string;
    path: string;
    body?: unknown;
  }) => Promise<{
    ok: boolean;
    status?: number;
    data?: Record<string, unknown> & {
      agents?: unknown[];
      lignes?: unknown[];
      erreur?: string;
      message?: string;
      crees?: number;
      created?: number;
      valeur_num?: number | string;
      smig?: number | string;
      valeur?: number | string;
    };
    erreur?: string;
  }>;
  saveTauxCache?: (data: unknown) => Promise<{ ok: boolean }>;
  saveBudgetCache?: (data: unknown) => Promise<{ ok: boolean }>;
  saveRhAgentsCache?: (records: unknown[]) => Promise<{ ok: boolean }>;
  getVersion?: () => Promise<{ version: string; packaged: boolean }>;
  checkUpdate?: () => Promise<{
    ok: boolean;
    version?: string;
    latest?: string | null;
    pending?: string | null;
    updateAvailable?: boolean;
    feed?: string;
    erreur?: string;
    raison?: string;
  }>;
  installUpdate?: () => Promise<{ ok: boolean; erreur?: string; raison?: string }>;
  cleanupUpdates?: () => Promise<{ ok: boolean; removed?: number; erreur?: string }>;
  onUpdateAvailable?: (
    cb: (data: { version: string | null; current?: string }) => void
  ) => () => void;
  onUpdateDownloaded?: (
    cb: (data: { version: string | null }) => void
  ) => () => void;
  onUpdateStatus?: (
    cb: (data: { state: string; version?: string; erreur?: string }) => void
  ) => () => void;
  onMenuExportDay?: (cb: () => void) => () => void;
  onMenuImportDay?: (cb: () => void) => () => void;
  onMenuCheckUpdate?: (cb: () => void) => () => void;
  onMenuOpenModule?: (cb: (moduleId: string) => void) => () => void;
};

declare global {
  interface Window {
    dinac: DinacApi;
  }
}

export {};
