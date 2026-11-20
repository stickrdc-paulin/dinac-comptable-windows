import { query } from "./db";
import type { SessionUser } from "./auth";
import { canWriteComptes } from "./roles";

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

function asString(v: unknown) {
  return String(v ?? "").trim();
}

export async function pullComptes(sinceIso: string | null) {
  const params: string[] = [];
  let sql = `SELECT id, numero, libelle, classe, type_compte, sens_solde, actif,
                     cree_le, modifie_le
              FROM comptes`;
  if (sinceIso) {
    params.push(sinceIso);
    sql += ` WHERE modifie_le > $1::timestamptz`;
  }
  sql += ` ORDER BY modifie_le ASC, numero ASC`;
  const res = await query(sql, params);
  return res.rows;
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

export async function applyCompteOp(
  user: SessionUser,
  op: SyncOp
): Promise<SyncOpResult> {
  const clientOpId = asString(op.client_op_id);
  if (!clientOpId) {
    return {
      client_op_id: "",
      status: "rejected",
      message: "client_op_id requis.",
    };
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
    return {
      client_op_id: clientOpId,
      status: "rejected",
      message: "Droit insuffisant.",
    };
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
      if (!numero || !libelle || !classe || !typeCompte || !sensSolde) {
        return {
          client_op_id: clientOpId,
          status: "rejected",
          message: "Champs incomplets.",
        };
      }
      const id = asString(p.id) || null;
      const res = await query(
        id
          ? `INSERT INTO comptes (id, numero, libelle, classe, type_compte, sens_solde, cree_par)
             VALUES ($1::uuid, $2, $3, $4, $5, $6, $7)
             RETURNING id, numero, libelle, classe, type_compte, sens_solde, actif, modifie_le`
          : `INSERT INTO comptes (numero, libelle, classe, type_compte, sens_solde, cree_par)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING id, numero, libelle, classe, type_compte, sens_solde, actif, modifie_le`,
        id
          ? [id, numero, libelle, classe, typeCompte, sensSolde, user.id]
          : [numero, libelle, classe, typeCompte, sensSolde, user.id]
      );
      const row = res.rows[0];
      await recordOp(clientOpId, user.id, "comptes", "create", row.id);
      await query(
        `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
         VALUES ($1, 'creation', 'compte', $2, $3::jsonb)`,
        [
          user.id,
          row.id,
          JSON.stringify({ numero, libelle, sync: true, client_op_id: clientOpId }),
        ]
      );
      return { client_op_id: clientOpId, status: "applied", entite_id: row.id };
    }

    if (action === "update" || action === "deactivate") {
      const id = asString(p.id);
      if (!id) {
        return {
          client_op_id: clientOpId,
          status: "rejected",
          message: "id requis.",
        };
      }
      const cur = await query<{
        id: string;
        libelle: string;
        actif: boolean;
        modifie_le: string;
      }>(
        `SELECT id, libelle, actif, modifie_le FROM comptes WHERE id = $1`,
        [id]
      );
      const row = cur.rows[0];
      if (!row) {
        return {
          client_op_id: clientOpId,
          status: "rejected",
          message: "Compte introuvable.",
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

      const libelle =
        action === "deactivate"
          ? row.libelle
          : asString(p.libelle) || row.libelle;
      const actif =
        action === "deactivate" ? false : Boolean(p.actif ?? row.actif);

      const upd = await query(
        `UPDATE comptes
         SET libelle = $1, actif = $2, modifie_le = NOW()
         WHERE id = $3
         RETURNING id`,
        [libelle, actif, id]
      );
      await recordOp(clientOpId, user.id, "comptes", action, upd.rows[0].id);
      await query(
        `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
         VALUES ($1, $2, 'compte', $3, $4::jsonb)`,
        [
          user.id,
          action === "deactivate" ? "modification" : "modification",
          id,
          JSON.stringify({ libelle, actif, sync: true, client_op_id: clientOpId }),
        ]
      );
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

export async function applySyncOps(user: SessionUser, ops: SyncOp[]) {
  const applied: SyncOpResult[] = [];
  const conflicts: SyncOpResult[] = [];
  const rejected: SyncOpResult[] = [];

  for (const op of ops) {
    const entity = asString(op.entity).toLowerCase();
    let result: SyncOpResult;
    if (entity === "comptes" || entity === "compte") {
      result = await applyCompteOp(user, op);
    } else {
      result = {
        client_op_id: asString(op.client_op_id),
        status: "rejected",
        message: `Entité non supportée (tranche 1): ${entity}`,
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
