import { Preferences } from "@capacitor/preferences";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { validateEcritureSycebnl, roundMoney } from "./sycebnl";
import {
  controlerFondsProjetPourSaisie,
  messageFondsProjetInsuffisants,
  getSoldesFondsParProjetsLocal,
} from "./projet-fonds";
import {
  filtrerAxesLocaux,
  filtrerEcrituresLocales,
  type RestrictionProjets,
} from "./droits-projets-local";
import { exerciceCourantDepuisListe } from "./cycle-projet";
import {
  assurerRemplacementsLocaux,
  compteAutoriseChangeSycebnl,
  compteResultatChangeFinancier,
  remapperLignesNouvelleSaisie,
} from "./plan-lock";

export type User = {
  id: string;
  login: string;
  nomComplet: string;
  role: string;
  livre?: "exercice" | "reel";
  peutChoisirLivre?: boolean;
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
  projet_bailleurs: { axe_projet_id: string; axe_bailleur_id: string }[] | null;
  pending: number;
  referentiel?: string;
};

function apiUrlParDefaut(): string {
  try {
    const host = String(globalThis.location?.hostname || "").toLowerCase();
    const port = String(globalThis.location?.port || "");
    const localHost = host === "127.0.0.1" || host === "localhost" || host === "::1";
    if (localHost && port === "5180") {
      return "http://127.0.0.1:3000";
    }
  } catch {
    /* hors navigateur */
  }
  return "https://dinac.stickrdc.cd";
}

const DEFAULT_CONFIG: Config = {
  apiUrl: apiUrlParDefaut(),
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
  const stored = await getJson<Config | null>(KEYS.config, null);
  if (stored?.apiUrl) return { ...DEFAULT_CONFIG, ...stored };
  return { ...DEFAULT_CONFIG, apiUrl: apiUrlParDefaut() };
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

export async function enregistrerRestrictionProjets(meta: RestrictionProjets) {
  await saveEntity("restriction-projets", {
    projets_restreints: meta.projets_restreints === true,
    projets_autorises: Array.isArray(meta.projets_autorises)
      ? meta.projets_autorises
      : meta.projets_restreints === true
        ? []
        : null,
  });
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
  if (Array.isArray(bundle.projet_bailleurs)) {
    await saveEntity("projet-bailleurs", bundle.projet_bailleurs);
    await saveEntity("projet-bailleurs-connus", true);
  }
  if (
    bundle.projets_restreints !== undefined ||
    bundle.projets_autorises !== undefined
  ) {
    await saveEntity("restriction-projets", {
      projets_restreints: bundle.projets_restreints === true,
      projets_autorises: Array.isArray(bundle.projets_autorises)
        ? bundle.projets_autorises
        : bundle.projets_restreints === true
          ? []
          : null,
    } satisfies RestrictionProjets);
  }
}

export async function snapshot(): Promise<Snapshot> {
  const outbox = await getOutbox();
  const restriction = (await loadEntity(
    "restriction-projets",
    null
  )) as RestrictionProjets | null;
  return {
    comptes: await loadEntity("comptes", []),
    journaux: await loadEntity("journaux", []),
    exercices: await loadEntity("exercices", []),
    ecritures: filtrerEcrituresLocales(
      await loadEntity("ecritures", []),
      restriction
    ),
    tiers: await loadEntity("tiers", []),
    banque: await loadEntity("banque", { comptes_bancaires: [], releves: [] }),
    audit: await loadEntity("audit", []),
    profil: await loadEntity("profil", null),
    axes: filtrerAxesLocaux(await loadEntity("axes", []), restriction),
    projet_bailleurs:
      (await loadEntity("projet-bailleurs-connus", false)) === true
        ? await loadEntity("projet-bailleurs", [])
        : null,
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

export function soldesFondsProjets(
  snapData: Snapshot,
  exerciceId?: string | null
) {
  const ex =
    exerciceId ||
    exerciceCourantDepuisListe(snapData.exercices)?.id ||
    null;
  return getSoldesFondsParProjetsLocal(snapData.ecritures, snapData.comptes, ex);
}

export async function createEcritureLocal(
  payload: Record<string, any>,
  userId: string | null
): Promise<{ ok: true; record: any; pending: number } | { ok: false; erreur: string }> {
  try {
    let lignes = Array.isArray(payload.lignes) ? payload.lignes : [];
    const journaux = await loadEntity("journaux", []);
    let comptes = await loadEntity("comptes", []);
    const conserverHistorique =
      payload.origine === "extourne" ||
      payload.reportsAnouveau ||
      payload.reevaluationDevises;
    if (!conserverHistorique) {
      comptes = assurerRemplacementsLocaux(comptes);
      await saveEntity("comptes", comptes);
      lignes = remapperLignesNouvelleSaisie(lignes, comptes);
      for (const l of lignes) {
        const id = l.compteId || l.compte_id;
        const compte = comptes.find((c: { id?: string }) => String(c.id) === String(id));
        if (!compte) continue;
        if (
          !payload.reevaluationDevises &&
          !payload.reportsAnouveau &&
          !payload.ecritureReglement &&
          compteResultatChangeFinancier(compte.numero)
        ) {
          return {
            ok: false,
            erreur:
              "676000 et 776000 sont réservés à la clôture des disponibilités et au règlement d’un emprunt ou d’un prêt.",
          };
        }
        if (payload.ecritureChange && !compteAutoriseChangeSycebnl(compte.numero)) {
          return {
            ok: false,
            erreur: "Pièce de change : seule la trésorerie de l’annexe SYCEBNL est autorisée.",
          };
        }
      }
    }
    const profil = await loadEntity("profil", null);
    const journalCode = String(payload.journalCode || "OD");
    const check = validateEcritureSycebnl({
      journalCode,
      lignes,
      comptes,
      journaux,
      piece: payload.piece,
      acceptPieceTexte: true,
      pieceJustifieeAbsence: payload.pieceJustifieeAbsence,
      motifAbsencePiece: payload.motifAbsencePiece,
      pieceJointeNom: payload.pieceJointeNom,
      axeProjetId: payload.axeProjetId,
      requireAxeProjet: profil?.type_entite === "projet_developpement",
    });
    if (!check.ok) {
      return { ok: false, erreur: check.message || check.code || "Écriture refusée" };
    }

    const journal = journaux.find((j: any) => j.code === journalCode);
    if (!journal) return { ok: false, erreur: "JOURNAL_INCONNU" };
    const exercices = await loadEntity("exercices", []);
    const exercice = exerciceCourantDepuisListe(exercices);
    if (!exercice) return { ok: false, erreur: "AUCUN_EXERCICE" };

    const ecritures = await loadEntity("ecritures", []);
    const projetCheck = controlerFondsProjetPourSaisie({
      lignes,
      comptes,
      ecritures,
      exerciceId: exercice.id,
      axeProjetId: payload.axeProjetId || null,
    });
    if (!projetCheck.ok) {
      return {
        ok: false,
        erreur: messageFondsProjetInsuffisants(projetCheck.detail),
      };
    }

    const same = ecritures.filter(
      (e: any) => e.journal_id === journal.id && e.exercice_id === exercice.id
    );
    const numero =
      same.reduce((m: number, e: any) => Math.max(m, Number(e.numero || 0)), 0) + 1;
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const record = {
      id,
      exercice_id: exercice.id,
      journal_id: journal.id,
      journal_code: journalCode,
      numero,
      date_ecriture: String(payload.dateEcriture || now.slice(0, 10)),
      piece: payload.piece || null,
      piece_justifiee_absence: !!payload.pieceJustifieeAbsence,
      motif_absence_piece: payload.motifAbsencePiece || null,
      piece_jointe_nom: payload.pieceJointeNom || null,
      axe_projet_id: payload.axeProjetId || null,
      axe_fonds_id: payload.axeFondsId || null,
      axe_bailleur_id: payload.axeBailleurId || null,
      libelle: String(payload.libelle || ""),
      validee: false,
      cree_par: userId,
      cree_le: now,
      lignes: lignes.map((l: any) => {
        const compteId = l.compteId || l.compte_id;
        const compte = comptes.find((c: any) => c.id === compteId);
        const deviseBrute = String(l.devise || compte?.devise || "CDF").toUpperCase();
        return {
        id: crypto.randomUUID(),
        ecriture_id: id,
        compte_id: compteId,
        libelle: l.libelle || payload.libelle,
        debit: roundMoney(l.debit || 0),
        credit: roundMoney(l.credit || 0),
        devise: deviseBrute === "USD" ? "USD" : "CDF",
        tiers_id: l.tiersId || l.tiers_id || null,
        axe_projet_id: payload.axeProjetId || null,
        axe_fonds_id: payload.axeFondsId || null,
        axe_bailleur_id: payload.axeBailleurId || null,
        lettrage: null,
        pointe: false,
        };
      }),
    };
    ecritures.push(record);
    await saveEntity("ecritures", ecritures);
    await enqueue({
      client_op_id: crypto.randomUUID(),
      entity: "ecritures",
      action: "create",
      payload: {
        journalCode,
        dateEcriture: record.date_ecriture,
        piece: record.piece,
        libelle: record.libelle,
        pieceJustifieeAbsence: record.piece_justifiee_absence,
        motifAbsencePiece: record.motif_absence_piece,
        pieceJointeNom: record.piece_jointe_nom,
        axeProjetId: record.axe_projet_id,
        axeFondsId: record.axe_fonds_id,
        axeBailleurId: record.axe_bailleur_id,
        lignes: record.lignes.map((l: any) => ({
          compteId: l.compte_id,
          libelle: l.libelle,
          debit: l.debit,
          credit: l.credit,
          tiersId: l.tiers_id || undefined,
        })),
      },
      created_at: now,
    });
    const outbox = await getOutbox();
    return { ok: true, record, pending: outbox.length };
  } catch (e: any) {
    return { ok: false, erreur: e?.message || String(e) };
  }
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
      version: 2,
      referentiel: "SYCEBNL",
      plateforme: "android",
      jour,
      exporte_le: new Date().toISOString(),
      snapshot: {
        comptes: snap.comptes,
        journaux: snap.journaux,
        exercices: snap.exercices,
        ecritures: snap.ecritures,
        tiers: snap.tiers,
        profil: snap.profil,
        axes: snap.axes,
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
