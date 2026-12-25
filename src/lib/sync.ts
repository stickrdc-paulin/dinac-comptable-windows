import { query } from "./db";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";
import type { SessionUser } from "./auth";
import {
  ecritureVisiblePourProjets,
  filtrerAxesProjet,
  idsProjetsRestriction,
} from "./droits-projets";
import {
  canEcrireDirectement,
  canSaisirEcritures,
  canWriteComptes,
  canWriteMetier,
} from "./roles";
import { createEcritureEquilibree } from "./accounting";
import { insererBrouillard } from "./saisie-assistee-db";
import { deviseNative, type LigneAssistee } from "./saisie-assistee";
import { CANAL_JOURNAL } from "./canal-journal";
import { prochainCodeTiers, refusTypeTiersEcriture } from "./tiers";
import { listProjetBailleurs } from "./projet-bailleurs";
import { refusEcritureLivreDemande } from "./livres";
import {
  compteOfficielExact,
  MESSAGE_COMPTE_OFFICIEL_DEFAUT,
  MESSAGE_COMPTE_OFFICIEL_VERROUILLE,
  validerCompteArbreOfficiel,
} from "./sycebnl-plan-lock";

export type SyncOp = {
  client_op_id: string;
  entity: string;
  action: string;
  payload: Record<string, unknown>;
  base_modifie_le?: string | null;
};

export type SyncOpResult = {
  client_op_id: string;
  status: "applied" | "duplicate" | "conflict" | "rejected";
  entite_id?: string;
  message?: string;
  serveur?: Record<string, unknown>;
};

export const SYNC_ENTITIES = [
  "comptes",
  "journaux",
  "exercices",
  "ecritures",
  "tiers",
  "banque",
  "audit",
  "profil",
  "axes",
] as const;

export type SyncEntity = (typeof SYNC_ENTITIES)[number];

function asString(v: unknown) {
  return String(v ?? "").trim();
}

function asEntity(v: string): SyncEntity | "all" | null {
  const e = v.toLowerCase();
  if (e === "all" || e === "*") return "all";
  if ((SYNC_ENTITIES as readonly string[]).includes(e)) return e as SyncEntity;
  if (e === "compte") return "comptes";
  if (e === "ecriture") return "ecritures";
  return null;
}

async function alreadyApplied(clientOpId: string) {
  const res = await query<{ entite_id: string | null }>(
    `SELECT entite_id FROM sync_ops WHERE client_op_id = $1`,
    [clientOpId]
  );
  return res.rows[0] ?? null;
}

async function recordOp(
  clientOpId: string,
  userId: string,
  entity: string,
  action: string,
  entiteId: string | null
) {
  await query(
    `INSERT INTO sync_ops (client_op_id, utilisateur_id, entite, action, entite_id)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (client_op_id) DO NOTHING`,
    [clientOpId, userId, entity, action, entiteId]
  );
}

export async function pullComptes(sinceIso: string | null) {
  const params: string[] = [];
  let sql = `SELECT id, numero, libelle, classe, type_compte, sens_solde, actif,
                     referentiel, autorise_saisie, compte_systeme,
                     cree_le, modifie_le
              FROM comptes`;
  if (sinceIso) {
    params.push(sinceIso);
    sql += ` WHERE modifie_le > $1::timestamptz`;
  }
  sql += ` ORDER BY numero ASC`;
  return (await query(sql, params)).rows;
}

export async function pullProfil() {
  const res = await query(
    `SELECT id, referentiel, type_entite, regime, libelle, code_projet,
            bailleur_defaut, devise, notes, modifie_le
     FROM organisation_profil
     ORDER BY modifie_le DESC
     LIMIT 1`
  );
  return res.rows[0] || null;
}

export async function pullAxes() {
  const rows = (
    await query<{
      id: string;
      code: string;
      libelle: string;
      type_axe: string;
      actif: boolean;
      cree_le: string;
    }>(
      `SELECT id, code, libelle, type_axe, actif, cree_le,
              date_ouverture::text, date_debut_preparation::text,
              date_debut_execution::text, date_fin::text,
              COALESCE(clos, FALSE) AS clos, date_cloture::text
       FROM axes_analytiques
       WHERE actif = TRUE
       ORDER BY type_axe, code`
    )
  ).rows;
  return filtrerAxesProjet(rows, await idsProjetsRestriction());
}

export async function pullProjetBailleurs() {
  return listProjetBailleurs();
}

export async function pullJournaux() {
  return (
    await query(
      `SELECT id, code, libelle, type_journal FROM journaux ORDER BY code`
    )
  ).rows;
}

export async function pullExercices() {
  return (
    await query(
      `SELECT id, code, libelle, date_debut::text, date_fin::text, cloture,
              COALESCE(journaux_clotures, FALSE) AS journaux_clotures
       FROM exercices_livre ORDER BY date_debut DESC`
    )
  ).rows;
}

export async function pullEcritures(sinceIso: string | null) {
  const params: string[] = [];
  let sql = `SELECT e.id, e.exercice_id, e.journal_id, j.code AS journal_code,
                    e.numero, e.date_ecriture::text, e.piece, e.libelle, e.validee,
                    COALESCE(e.ecriture_change, FALSE) AS ecriture_change,
                    e.piece_justifiee_absence, e.motif_absence_piece,
                    e.piece_jointe_nom, e.piece_jointe_chemin,
                    e.cree_par, e.cree_le
             FROM ecritures e
             JOIN journaux j ON j.id = e.journal_id`;
  if (sinceIso) {
    params.push(sinceIso);
    sql += ` WHERE e.cree_le > $1::timestamptz`;
  }
  sql += ` ORDER BY e.cree_le ASC`;
  const ecritures = (
    await query<{
      id: string;
      exercice_id: string;
      journal_id: string;
      journal_code: string;
      numero: number;
      date_ecriture: string;
      piece: string | null;
      libelle: string;
      validee: boolean;
      ecriture_change: boolean;
      piece_justifiee_absence: boolean;
      motif_absence_piece: string | null;
      piece_jointe_nom: string | null;
      piece_jointe_chemin: string | null;
      cree_par: string;
      cree_le: string;
    }>(sql, params)
  ).rows;
  if (!ecritures.length) return [];

  const ids = ecritures.map((e) => e.id);
  const lignes = (
    await query<{
      id: string;
      ecriture_id: string;
      compte_id: string;
      libelle: string | null;
      debit: number;
      credit: number;
      tiers_id: string | null;
      lettrage: string | null;
      pointe: boolean;
      devise: string;
      axe_projet_id: string | null;
      axe_fonds_id: string | null;
      axe_bailleur_id: string | null;
      budget_ligne_id: string | null;
      taux_cdf: number;
      numero: string;
      classe: number;
    }>(
      `SELECT l.id, l.ecriture_id, l.compte_id, l.libelle, l.debit::float8 AS debit,
              l.credit::float8 AS credit, l.tiers_id, l.lettrage, l.pointe,
              COALESCE(NULLIF(l.devise, ''), 'CDF') AS devise,
              COALESCE(NULLIF(l.taux_cdf, 0), 1)::float8 AS taux_cdf,
              l.axe_projet_id, l.axe_fonds_id, l.axe_bailleur_id, l.budget_ligne_id,
              c.numero, c.classe
       FROM lignes_ecriture l
       JOIN comptes c ON c.id = l.compte_id
       WHERE l.ecriture_id = ANY($1::uuid[])
       ORDER BY l.id`,
      [ids]
    )
  ).rows;

  const byE = new Map<string, (typeof lignes)[number][]>();
  for (const l of lignes) {
    const arr = byE.get(l.ecriture_id) || [];
    arr.push(l);
    byE.set(l.ecriture_id, arr);
  }
  const projetsAutorises = await idsProjetsRestriction();
  return ecritures
    .map((e) => ({
      ...e,
      lignes: byE.get(e.id) || [],
    }))
    .filter((e) => ecritureVisiblePourProjets(e.lignes, projetsAutorises));
}

export async function pullTiers() {
  return (
    await query(
      `SELECT id, code, nom, type_tiers, compte_id, telephone, email, actif
       FROM tiers ORDER BY code`
    )
  ).rows;
}

export async function pullBanque() {
  await ensureSycebnlSchema();
  const comptes = (
    await query(
      `SELECT id, code, libelle, compte_id, iban FROM comptes_bancaires ORDER BY code`
    )
  ).rows;
  const releves = (
    await query(
      `SELECT id, compte_bancaire_id, date_operation::text, libelle,
              montant::float8 AS montant, devise, pointe, ligne_ecriture_id, cree_le
       FROM releves_bancaires
       ORDER BY date_operation DESC
       LIMIT 2000`
    )
  ).rows;
  return { comptes_bancaires: comptes, releves };
}

export async function pullAudit(sinceIso: string | null) {
  const params: string[] = [];
  let sql = `SELECT id, utilisateur_id, action, entite, entite_id, detail, cree_le
             FROM journal_audit`;
  if (sinceIso) {
    params.push(sinceIso);
    sql += ` WHERE cree_le > $1::timestamptz`;
  }
  sql += ` ORDER BY id DESC LIMIT 500`;
  return (await query(sql, params)).rows;
}

export async function pullEntity(
  entity: string,
  sinceIso: string | null
): Promise<{ entity: string; records: unknown } | { entity: string; bundle: Record<string, unknown> }> {
  const e = asEntity(entity);
  if (!e) throw new Error(`Entité inconnue: ${entity}`);
  if (e === "all") {
    const [
      comptes,
      journaux,
      exercices,
      ecritures,
      tiers,
      banque,
      audit,
      profil,
      axes,
      projetsAutorises,
      projetBailleurs,
    ] = await Promise.all([
      pullComptes(null),
      pullJournaux(),
      pullExercices(),
      pullEcritures(null),
      pullTiers(),
      pullBanque(),
      pullAudit(sinceIso),
      pullProfil(),
      pullAxes(),
      idsProjetsRestriction(),
      pullProjetBailleurs(),
    ]);
    return {
      entity: "all",
      bundle: {
        comptes,
        journaux,
        exercices,
        ecritures,
        tiers,
        banque,
        audit,
        profil,
        axes,
        projet_bailleurs: projetBailleurs,
        projets_autorises: projetsAutorises,
        projets_restreints: projetsAutorises != null,
      },
    };
  }
  switch (e) {
    case "comptes":
      return { entity: e, records: await pullComptes(sinceIso) };
    case "journaux":
      return { entity: e, records: await pullJournaux() };
    case "exercices":
      return { entity: e, records: await pullExercices() };
    case "ecritures":
      return { entity: e, records: await pullEcritures(sinceIso) };
    case "tiers":
      return { entity: e, records: await pullTiers() };
    case "banque":
      return { entity: e, records: await pullBanque() };
    case "audit":
      return { entity: e, records: await pullAudit(sinceIso) };
    case "profil":
      return { entity: e, records: await pullProfil() };
    case "axes":
      return { entity: e, records: await pullAxes() };
    default: {
      const _exhaustive: never = e;
      throw new Error(`Entité non gérée: ${String(_exhaustive)}`);
    }
  }
}

export async function applyCompteOp(
  user: SessionUser,
  op: SyncOp
): Promise<SyncOpResult> {
  const clientOpId = asString(op.client_op_id);
  if (!clientOpId) {
    return { client_op_id: "", status: "rejected", message: "client_op_id requis." };
  }
  const prior = await alreadyApplied(clientOpId);
  if (prior) {
    return {
      client_op_id: clientOpId,
      status: "duplicate",
      entite_id: prior.entite_id ?? undefined,
    };
  }
  if (!canWriteComptes(user.role)) {
    return { client_op_id: clientOpId, status: "rejected", message: "Droit insuffisant." };
  }

  const action = asString(op.action).toLowerCase();
  const p = op.payload || {};

  try {
    if (action === "create") {
      const numero = asString(p.numero);
      const libelle = asString(p.libelle);
      const classe = Number(p.classe);
      const typeCompte = asString(p.type_compte);
      const sensSolde = asString(p.sens_solde);
      const devise =
        asString(p.devise).toUpperCase() === "USD" ? "USD" : "CDF";
      if (!numero || !libelle || !classe || !typeCompte || !sensSolde) {
        return {
          client_op_id: clientOpId,
          status: "rejected",
          message: "Champs incomplets.",
        };
      }
      const arbre = validerCompteArbreOfficiel({ numero, classe });
      if (!arbre.ok) {
        return {
          client_op_id: clientOpId,
          status: "rejected",
          message: arbre.erreur,
        };
      }
      if (compteOfficielExact(numero)) {
        return {
          client_op_id: clientOpId,
          status: "rejected",
          message: MESSAGE_COMPTE_OFFICIEL_DEFAUT,
        };
      }
      const id = asString(p.id) || null;
      const res = await query(
        id
          ? `INSERT INTO comptes (id, numero, libelle, classe, type_compte, sens_solde, cree_par, devise)
             VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8)
             RETURNING id`
          : `INSERT INTO comptes (numero, libelle, classe, type_compte, sens_solde, cree_par, devise)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING id`,
        id
          ? [id, numero, libelle, classe, typeCompte, sensSolde, user.id, devise]
          : [numero, libelle, classe, typeCompte, sensSolde, user.id, devise]
      );
      await recordOp(clientOpId, user.id, "comptes", "create", res.rows[0].id);
      return { client_op_id: clientOpId, status: "applied", entite_id: res.rows[0].id };
    }

    if (action === "update" || action === "deactivate" || action === "delete") {
      const id = asString(p.id);
      if (!id) {
        return { client_op_id: clientOpId, status: "rejected", message: "id requis." };
      }
      const cur = await query<{
        id: string;
        numero: string;
        libelle: string;
        actif: boolean;
        modifie_le: string;
      }>(`SELECT id, numero, libelle, actif, modifie_le FROM comptes WHERE id = $1`, [id]);
      const row = cur.rows[0];
      if (!row) {
        return {
          client_op_id: clientOpId,
          status: "rejected",
          message: "Compte introuvable.",
        };
      }
      if (compteOfficielExact(row.numero)) {
        return {
          client_op_id: clientOpId,
          status: "rejected",
          entite_id: id,
          message: MESSAGE_COMPTE_OFFICIEL_VERROUILLE,
        };
      }
      const base = op.base_modifie_le
        ? new Date(op.base_modifie_le).getTime()
        : null;
      const serveurTs = new Date(row.modifie_le).getTime();
      if (base != null && !Number.isNaN(base) && serveurTs > base) {
        return {
          client_op_id: clientOpId,
          status: "conflict",
          entite_id: id,
          message: "Version serveur plus récente.",
          serveur: row,
        };
      }

      if (action === "delete") {
        const used = await query(
          `SELECT 1 FROM lignes_ecriture WHERE compte_id = $1 LIMIT 1`,
          [id]
        );
        if (used.rows[0]) {
          const solde = await query<{ solde: string }>(
            `SELECT ROUND(COALESCE(SUM(debit - credit), 0)::numeric, 2)::text AS solde
             FROM lignes_ecriture WHERE compte_id = $1`,
            [id]
          );
          if (Math.abs(Number(solde.rows[0]?.solde || 0)) >= 0.02) {
            return {
              client_op_id: clientOpId,
              status: "rejected",
              entite_id: id,
              message:
                "Compte avec solde non nul : désactivation refusée (bilan).",
            };
          }
          await query(
            `UPDATE comptes SET actif = FALSE, modifie_le = NOW() WHERE id = $1`,
            [id]
          );
          await recordOp(clientOpId, user.id, "comptes", "deactivate", id);
          return {
            client_op_id: clientOpId,
            status: "applied",
            entite_id: id,
            message: "Compte désactivé (mouvements soldés à zéro).",
          };
        }
        await query(`DELETE FROM comptes WHERE id = $1`, [id]);
        await recordOp(clientOpId, user.id, "comptes", "delete", id);
        return { client_op_id: clientOpId, status: "applied", entite_id: id };
      }

      const libelle =
        action === "deactivate" ? row.libelle : asString(p.libelle) || row.libelle;
      const actif =
        action === "deactivate" ? false : Boolean(p.actif ?? row.actif);
      if (!actif) {
        const solde = await query<{ solde: string }>(
          `SELECT ROUND(COALESCE(SUM(debit - credit), 0)::numeric, 2)::text AS solde
           FROM lignes_ecriture WHERE compte_id = $1`,
          [id]
        );
        if (Math.abs(Number(solde.rows[0]?.solde || 0)) >= 0.02) {
          return {
            client_op_id: clientOpId,
            status: "rejected",
            entite_id: id,
            message:
              "Compte avec solde non nul : désactivation refusée (bilan).",
          };
        }
      }
      await query(
        `UPDATE comptes SET libelle = $1, actif = $2, modifie_le = NOW() WHERE id = $3`,
        [libelle, actif, id]
      );
      await recordOp(clientOpId, user.id, "comptes", action, id);
      return { client_op_id: clientOpId, status: "applied", entite_id: id };
    }

    return {
      client_op_id: clientOpId,
      status: "rejected",
      message: `Action inconnue: ${action}`,
    };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    if (msg.includes("unique") || msg.includes("duplicate")) {
      return {
        client_op_id: clientOpId,
        status: "conflict",
        message: "Numéro de compte déjà utilisé.",
      };
    }
    return { client_op_id: clientOpId, status: "rejected", message: msg };
  }
}

export async function applyEcritureOp(
  user: SessionUser,
  op: SyncOp
): Promise<SyncOpResult> {
  const clientOpId = asString(op.client_op_id);
  if (!clientOpId) {
    return { client_op_id: "", status: "rejected", message: "client_op_id requis." };
  }
  const prior = await alreadyApplied(clientOpId);
  if (prior) {
    return {
      client_op_id: clientOpId,
      status: "duplicate",
      entite_id: prior.entite_id ?? undefined,
    };
  }
  if (!canSaisirEcritures(user.role)) {
    return { client_op_id: clientOpId, status: "rejected", message: "Droit insuffisant." };
  }
  if (asString(op.action).toLowerCase() !== "create") {
    return {
      client_op_id: clientOpId,
      status: "rejected",
      message: "Seule la création d'écriture est syncée (T2).",
    };
  }
  const p = op.payload || {};
  const refusLivre = refusEcritureLivreDemande(user, p.livre);
  if (refusLivre) {
    return {
      client_op_id: clientOpId,
      status: "rejected",
      message: refusLivre,
    };
  }
  try {
    const lignesRaw = Array.isArray(p.lignes) ? p.lignes : [];
    if (!canEcrireDirectement(user.role)) {
      const lignes: LigneAssistee[] = lignesRaw.map((l: Record<string, unknown>) => ({
        compteId: asString(l.compteId || l.compte_id),
        libelle: l.libelle ? asString(l.libelle) : undefined,
        debit: Number(l.debit || 0),
        credit: Number(l.credit || 0),
        devise: deviseNative(asString(l.devise || "CDF")),
        tiersId: l.tiersId || l.tiers_id ? asString(l.tiersId || l.tiers_id) : undefined,
        axeProjetId: l.axeProjetId || l.axe_projet_id
          ? asString(l.axeProjetId || l.axe_projet_id)
          : undefined,
        budgetLigneId: l.budgetLigneId || l.budget_ligne_id
          ? asString(l.budgetLigneId || l.budget_ligne_id)
          : undefined,
      }));
      const brouillardId = await insererBrouillard(
        {
          journalCode: asString(p.journalCode || p.journal_code || "OD"),
          dateEcriture: asString(p.dateEcriture || p.date_ecriture),
          piece: p.piece ? asString(p.piece) : undefined,
          libelle: asString(p.libelle),
          lignes,
          axeProjetId: p.axeProjetId || p.axe_projet_id
            ? asString(p.axeProjetId || p.axe_projet_id)
            : undefined,
          axeFondsId: p.axeFondsId || p.axe_fonds_id
            ? asString(p.axeFondsId || p.axe_fonds_id)
            : undefined,
          axeBailleurId: p.axeBailleurId || p.axe_bailleur_id
            ? asString(p.axeBailleurId || p.axe_bailleur_id)
            : undefined,
          budgetLigneId: p.budgetLigneId || p.budget_ligne_id
            ? asString(p.budgetLigneId || p.budget_ligne_id)
            : undefined,
          porteSaisie: p.porteSaisie || p.porte_saisie
            ? asString(p.porteSaisie || p.porte_saisie)
            : undefined,
          motifAbsence: p.motifAbsencePiece || p.motif_absence_piece
            ? asString(p.motifAbsencePiece || p.motif_absence_piece)
            : "Sync préparateur — pièce au brouillard",
          achatCredit: p.achatCredit === true || p.achat_credit === true,
          dateEcheance: p.dateEcheance || p.date_echeance
            ? asString(p.dateEcheance || p.date_echeance)
            : undefined,
        },
        { origine: "manuel", utilisateurId: user.id }
      );
      await recordOp(clientOpId, user.id, "brouillard", "create", brouillardId);
      return {
        client_op_id: clientOpId,
        status: "applied",
        entite_id: brouillardId,
        message: "Pièce placée au brouillard. Les livres ne changent qu’après validation.",
      };
    }
    const created = await createEcritureEquilibree({
      canal: CANAL_JOURNAL,
      journalCode: asString(p.journalCode || p.journal_code || "OD"),
      dateEcriture: asString(p.dateEcriture || p.date_ecriture),
      piece: p.piece ? asString(p.piece) : undefined,
      libelle: asString(p.libelle),
      lignes: lignesRaw.map((l: Record<string, unknown>) => ({
        compteId: asString(l.compteId || l.compte_id),
        libelle: l.libelle ? asString(l.libelle) : undefined,
        debit: Number(l.debit || 0),
        credit: Number(l.credit || 0),
        devise: l.devise ? asString(l.devise) : undefined,
        taux_cdf:
          l.taux_cdf != null && Number(l.taux_cdf) > 0
            ? Number(l.taux_cdf)
            : undefined,
        montant_saisi:
          l.montant_saisi != null ? Number(l.montant_saisi) : undefined,
        devise_saisie: l.devise_saisie
          ? asString(l.devise_saisie)
          : undefined,
        tiersId: l.tiersId || l.tiers_id ? asString(l.tiersId || l.tiers_id) : undefined,
      })),
      utilisateurId: user.id,
      pieceJustifieeAbsence: Boolean(
        p.pieceJustifieeAbsence || p.piece_justifiee_absence
      ),
      motifAbsencePiece: p.motifAbsencePiece || p.motif_absence_piece
        ? asString(p.motifAbsencePiece || p.motif_absence_piece)
        : undefined,
      axeProjetId: p.axeProjetId || p.axe_projet_id
        ? asString(p.axeProjetId || p.axe_projet_id)
        : undefined,
      axeFondsId: p.axeFondsId || p.axe_fonds_id
        ? asString(p.axeFondsId || p.axe_fonds_id)
        : undefined,
      axeBailleurId: p.axeBailleurId || p.axe_bailleur_id
        ? asString(p.axeBailleurId || p.axe_bailleur_id)
        : undefined,
      budgetLigneId: p.budgetLigneId || p.budget_ligne_id
        ? asString(p.budgetLigneId || p.budget_ligne_id)
        : undefined,
      porteSaisie: p.porteSaisie || p.porte_saisie
        ? asString(p.porteSaisie || p.porte_saisie)
        : undefined,
      requireBudgetLigne: true,
    });
    await recordOp(clientOpId, user.id, "ecritures", "create", created.id);
    return {
      client_op_id: clientOpId,
      status: "applied",
      entite_id: created.id,
    };
  } catch (e: unknown) {
    const brut = e instanceof Error ? e.message : "Erreur";
    const msg =
      brut === "REEVAL_USD_APRES"
        ? "La réévaluation des devises est déjà enregistrée. Aucune nouvelle pièce USD n’est acceptée sur cet exercice."
        : brut === "LIVRE_REEL_REFUSE"
          ? "Le livre réel n’accepte une écriture que d’une session réelle explicitement sur le livre réel."
          : brut;
    return { client_op_id: clientOpId, status: "rejected", message: msg };
  }
}

export async function applyTiersOp(
  user: SessionUser,
  op: SyncOp
): Promise<SyncOpResult> {
  const clientOpId = asString(op.client_op_id);
  if (!clientOpId) {
    return { client_op_id: "", status: "rejected", message: "client_op_id requis." };
  }
  const prior = await alreadyApplied(clientOpId);
  if (prior) {
    return {
      client_op_id: clientOpId,
      status: "duplicate",
      entite_id: prior.entite_id ?? undefined,
    };
  }
  if (!canWriteMetier(user.role)) {
    return { client_op_id: clientOpId, status: "rejected", message: "Droit insuffisant." };
  }
  const action = asString(op.action).toLowerCase();
  const p = op.payload || {};
  try {
    if (action === "create") {
      const id = asString(p.id) || null;
      const nom = asString(p.nom);
      const typeTiers = asString(p.type_tiers || "autre");
      let code = asString(p.code);
      if (!nom) {
        return {
          client_op_id: clientOpId,
          status: "rejected",
          message: "nom requis.",
        };
      }
      const refusAgent = refusTypeTiersEcriture(typeTiers);
      if (refusAgent) {
        return {
          client_op_id: clientOpId,
          status: "rejected",
          message: refusAgent,
        };
      }
      if (!code) {
        const existants = await query<{ code: string; type_tiers: string }>(
          `SELECT code, type_tiers FROM tiers`
        );
        code = prochainCodeTiers(typeTiers, existants.rows);
      }
      let res: { rows: { id: string }[] } | null = null;
      for (let essai = 0; essai < 8; essai += 1) {
        try {
          res = await query<{ id: string }>(
            id
              ? `INSERT INTO tiers (id, code, nom, type_tiers, compte_id, telephone, email, actif)
                 VALUES ($1::uuid, $2, $3, $4, $5::uuid, $6, $7, $8)
                 RETURNING id`
              : `INSERT INTO tiers (code, nom, type_tiers, compte_id, telephone, email, actif)
                 VALUES ($1, $2, $3, $4::uuid, $5, $6, $7)
                 RETURNING id`,
            id
              ? [
                  id,
                  code,
                  nom,
                  typeTiers,
                  p.compte_id || null,
                  p.telephone || null,
                  p.email || null,
                  p.actif !== false,
                ]
              : [
                  code,
                  nom,
                  typeTiers,
                  p.compte_id || null,
                  p.telephone || null,
                  p.email || null,
                  p.actif !== false,
                ]
          );
          break;
        } catch (e: unknown) {
          const msg = e instanceof Error ? e.message : "";
          if (!/unique|duplicate/i.test(msg)) throw e;
          const existants = await query<{ code: string; type_tiers: string }>(
            `SELECT code, type_tiers FROM tiers`
          );
          const pris = existants.rows.some(
            (row) => String(row.code || "").trim().toUpperCase() === code.toUpperCase()
          );
          if (!pris) throw e;
          code = prochainCodeTiers(typeTiers, existants.rows);
        }
      }
      if (!res) {
        return {
          client_op_id: clientOpId,
          status: "rejected",
          message: "Code tiers indisponible.",
        };
      }
      await recordOp(clientOpId, user.id, "tiers", "create", res.rows[0].id);
      return { client_op_id: clientOpId, status: "applied", entite_id: res.rows[0].id };
    }
    if (action === "update") {
      const id = asString(p.id);
      if (!id) {
        return { client_op_id: clientOpId, status: "rejected", message: "id requis." };
      }
      if (p.type_tiers != null) {
        const actuel = await query<{ type_tiers: string }>(
          `SELECT type_tiers FROM tiers WHERE id = $1`,
          [id]
        );
        const refusAgent = refusTypeTiersEcriture(
          asString(p.type_tiers),
          actuel.rows[0]?.type_tiers
        );
        if (refusAgent) {
          return {
            client_op_id: clientOpId,
            status: "rejected",
            message: refusAgent,
          };
        }
      }
      await query(
        `UPDATE tiers
         SET nom = COALESCE($1, nom),
             type_tiers = COALESCE($2, type_tiers),
             compte_id = COALESCE($3::uuid, compte_id),
             telephone = COALESCE($4, telephone),
             email = COALESCE($5, email),
             actif = COALESCE($6, actif)
         WHERE id = $7`,
        [
          p.nom != null ? asString(p.nom) : null,
          p.type_tiers != null ? asString(p.type_tiers) : null,
          p.compte_id || null,
          p.telephone != null ? asString(p.telephone) : null,
          p.email != null ? asString(p.email) : null,
          p.actif != null ? Boolean(p.actif) : null,
          id,
        ]
      );
      await recordOp(clientOpId, user.id, "tiers", "update", id);
      return { client_op_id: clientOpId, status: "applied", entite_id: id };
    }
    return {
      client_op_id: clientOpId,
      status: "rejected",
      message: `Action tiers inconnue: ${action}`,
    };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    if (msg.includes("unique") || msg.includes("duplicate")) {
      return {
        client_op_id: clientOpId,
        status: "conflict",
        message: "Code tiers déjà utilisé.",
      };
    }
    return { client_op_id: clientOpId, status: "rejected", message: msg };
  }
}

export async function applySyncOps(user: SessionUser, ops: SyncOp[]) {
  const applied: SyncOpResult[] = [];
  const conflicts: SyncOpResult[] = [];
  const rejected: SyncOpResult[] = [];

  for (const op of ops) {
    const entity = asString(op.entity).toLowerCase();
    let result: SyncOpResult;
    if (entity === "comptes" || entity === "compte") {
      result = await applyCompteOp(user, op);
    } else if (entity === "ecritures" || entity === "ecriture") {
      result = await applyEcritureOp(user, op);
    } else if (entity === "tiers" || entity === "tier") {
      result = await applyTiersOp(user, op);
    } else {
      result = {
        client_op_id: asString(op.client_op_id),
        status: "rejected",
        message: `Entité non supportée en push: ${entity}`,
      };
    }
    if (result.status === "applied" || result.status === "duplicate") {
      applied.push(result);
    } else if (result.status === "conflict") {
      conflicts.push(result);
    } else {
      rejected.push(result);
    }
  }

  return { applied, conflicts, rejected };
}
