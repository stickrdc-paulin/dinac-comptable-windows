/**
 * Affectation des projets. Tout rôle sauf l’administrateur est limité
 * aux projets pointés. Sans projet affecté, aucun projet n’est visible.
 * L’administrateur voit et contrôle tous les projets, sans affectation.
 */

import { getCurrentUser } from "./auth";
import { query, withTransaction } from "./db";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";
import { projetAutorise, roleLimiteAuxProjets } from "./droits-projets-regles";

export {
  ecritureVisiblePourProjets,
  filtrerAxesProjet,
  filtrerBrouillardPourProjets,
  pieceSalaireOrganisationVisible,
  projetAutorise,
  roleLimiteAuxProjets,
  salaireSuiviVisible,
  sqlLigneProjetAutorise,
  sqlPieceProjetAutorise,
} from "./droits-projets-regles";

/**
 * Écriture : un compte hors administrateur ne pose une pièce que sur un projet affecté.
 * Le contrôle lit le rôle en base, pas seulement la session, pour la sync.
 */
export async function assertProjetEcritureAutorise(
  utilisateurId: string,
  projetIds: Array<string | null | undefined>
): Promise<void> {
  await ensureSycebnlSchema();
  const auteur = await query<{ role: string }>(
    `SELECT role FROM utilisateurs WHERE id = $1`,
    [utilisateurId]
  );
  if (!auteur.rows[0]) throw new Error("UTILISATEUR_INCONNU");
  if (!roleLimiteAuxProjets(auteur.rows[0].role)) return;
  const ids = await lireProjetsAffectes(utilisateurId);
  const uniques = [
    ...new Set(
      projetIds.map((id) => String(id || "").trim()).filter(Boolean)
    ),
  ];
  if (!uniques.length) {
    throw new Error("Projet non autorisé pour ce compte.");
  }
  for (const id of uniques) {
    if (!projetAutorise(ids, id)) {
      throw new Error("Projet non autorisé pour ce compte.");
    }
  }
}

export async function lireProjetsAffectes(
  utilisateurId: string
): Promise<string[]> {
  await ensureSycebnlSchema();
  const res = await query<{ axe_projet_id: string }>(
    `SELECT axe_projet_id::text
     FROM utilisateur_projets
     WHERE utilisateur_id = $1
     ORDER BY axe_projet_id`,
    [utilisateurId]
  );
  return res.rows.map((r) => r.axe_projet_id);
}

/**
 * null : aucune restriction, réservé à l’administrateur authentifié.
 * tableau : projets visibles, éventuellement vide.
 * Session absente ou lecture en échec : aucun projet, la restriction n’est pas levée.
 */
export async function idsProjetsRestriction(): Promise<string[] | null> {
  try {
    const user = await getCurrentUser();
    if (!user) return [];
    if (!roleLimiteAuxProjets(user.role)) return null;
    return lireProjetsAffectes(user.id);
  } catch {
    return [];
  }
}

export async function enregistrerProjetsAffectes(
  utilisateurId: string,
  projetIds: string[]
): Promise<string[]> {
  await ensureSycebnlSchema();
  const uniques = [
    ...new Set(projetIds.map((id) => String(id || "").trim()).filter(Boolean)),
  ];
  if (uniques.length) {
    const connus = await query<{ id: string }>(
      `SELECT id::text AS id
       FROM axes_analytiques
       WHERE type_axe = 'projet' AND id = ANY($1::uuid[])`,
      [uniques]
    );
    const ok = new Set(connus.rows.map((r) => r.id));
    const retenus = uniques.filter((id) => ok.has(id));
    await remplacerAffectations(utilisateurId, retenus);
    return retenus;
  }
  await remplacerAffectations(utilisateurId, []);
  return [];
}

async function remplacerAffectations(utilisateurId: string, projetIds: string[]) {
  await withTransaction(async (q) => {
    await q(`DELETE FROM utilisateur_projets WHERE utilisateur_id = $1`, [
      utilisateurId,
    ]);
    for (const id of projetIds) {
      await q(
        `INSERT INTO utilisateur_projets (utilisateur_id, axe_projet_id)
         VALUES ($1, $2)`,
        [utilisateurId, id]
      );
    }
  });
}
