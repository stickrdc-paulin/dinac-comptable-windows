import { query, withTransaction } from "./db";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";
import {
  bailleurAppartientAuProjet,
  idsBailleursDuProjet,
  messageBailleurHorsProjet,
  messageBailleurRequis,
  messageProjetSansBailleur,
  projetAUnBailleur,
  type LienProjetBailleur,
} from "./projet-bailleurs-regles";

export {
  bailleurAppartientAuProjet,
  bailleursProposesPourProjet,
  idBailleurSiUniqueProjet,
  idsBailleursDuProjet,
  messageBailleurHorsProjet,
  messageBailleurRequis,
  messageProjetSansBailleur,
  projetAUnBailleur,
  projetsOperationnels,
  type LienProjetBailleur,
} from "./projet-bailleurs-regles";

export async function listProjetBailleurs(): Promise<LienProjetBailleur[]> {
  await ensureSycebnlSchema();
  const res = await query<LienProjetBailleur>(
    `SELECT pb.axe_projet_id::text, pb.axe_bailleur_id::text
     FROM projet_bailleurs pb
     JOIN axes_analytiques p ON p.id = pb.axe_projet_id AND p.type_axe = 'projet'
     JOIN axes_analytiques b ON b.id = pb.axe_bailleur_id AND b.type_axe = 'bailleur'
     ORDER BY p.code, b.code`
  );
  return res.rows;
}

export async function idsBailleursActifsDuProjet(
  projetId: string
): Promise<string[]> {
  await ensureSycebnlSchema();
  const res = await query<{ id: string }>(
    `SELECT b.id::text AS id
     FROM projet_bailleurs pb
     JOIN axes_analytiques b ON b.id = pb.axe_bailleur_id
     WHERE pb.axe_projet_id = $1
       AND b.type_axe = 'bailleur'
       AND b.actif = TRUE
     ORDER BY b.code`,
    [projetId]
  );
  return res.rows.map((r) => r.id);
}

export async function remplacerBailleursProjet(
  projetId: string,
  bailleurIds: string[]
): Promise<string[]> {
  await ensureSycebnlSchema();
  const uniques = [
    ...new Set(bailleurIds.map((id) => String(id || "").trim()).filter(Boolean)),
  ];
  if (uniques.length) {
    const connus = await query<{ id: string }>(
      `SELECT id::text AS id
       FROM axes_analytiques
       WHERE type_axe = 'bailleur' AND actif = TRUE AND id = ANY($1::uuid[])`,
      [uniques]
    );
    const ok = new Set(connus.rows.map((r) => r.id));
    const retenus = uniques.filter((id) => ok.has(id));
    if (!retenus.length) {
      throw new Error("PROJET_SANS_BAILLEUR");
    }
    await ecrireLiens(projetId, retenus);
    return retenus;
  }
  throw new Error("PROJET_SANS_BAILLEUR");
}

async function ecrireLiens(projetId: string, bailleurIds: string[]) {
  await withTransaction(async (q) => {
    await q(`DELETE FROM projet_bailleurs WHERE axe_projet_id = $1`, [projetId]);
    for (const id of bailleurIds) {
      await q(
        `INSERT INTO projet_bailleurs (axe_projet_id, axe_bailleur_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [projetId, id]
      );
    }
  });
}

/**
 * Saisie : le projet doit avoir un bailleur, et le bailleur choisi doit
 * lui être rattaché. Les pièces système sans exigence de bailleur gardent
 * seulement le contrôle d’opérationnalité.
 */
export async function assertSaisieProjetBailleur(opts: {
  axeProjetId?: string | null;
  axeBailleurId?: string | null;
  exigerBailleur: boolean;
}): Promise<void> {
  const projetId = String(opts.axeProjetId || "").trim();
  if (!projetId) return;
  const liens = await listProjetBailleurs();
  const actifs = await idsBailleursActifsDuProjet(projetId);
  if (!projetAUnBailleur(liens, projetId) || actifs.length === 0) {
    throw new Error(messageProjetSansBailleur());
  }
  const bailleurId = String(opts.axeBailleurId || "").trim();
  if (!opts.exigerBailleur && !bailleurId) return;
  if (!bailleurId) throw new Error(messageBailleurRequis());
  if (!actifs.includes(bailleurId) || !bailleurAppartientAuProjet(liens, projetId, bailleurId)) {
    throw new Error(messageBailleurHorsProjet());
  }
}
