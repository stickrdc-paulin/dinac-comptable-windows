/** Règles pures d’affectation des projets. Sans accès base ni session. */

import { pieceSalaireOrganisation } from "./rh-personnel";

type LignePieceProjet = {
  axe_projet_id?: string | null;
  axeProjetId?: string | null;
  numero?: string | null;
  compteNumero?: string | null;
  classe?: number | null;
};

function projetDeLigne(ligne: LignePieceProjet) {
  return String(ligne.axe_projet_id || ligne.axeProjetId || "").trim();
}

/**
 * Pièce de salaire d’organisation : toutes les lignes sans projet,
 * trésorerie et 641 ou 421. Visible dès qu’un projet est affecté.
 * Une restriction vide ne montre rien.
 */
export function pieceSalaireOrganisationVisible(
  lignes: LignePieceProjet[],
  ids: string[] | null
) {
  if (ids == null) return true;
  if (!ids.length || !lignes.length) return false;
  if (lignes.some((l) => projetDeLigne(l))) return false;
  return pieceSalaireOrganisation({
    axeProjetId: null,
    lignes,
  });
}

/** Seul l’administrateur voit tous les projets sans affectation. */
export function roleLimiteAuxProjets(role: string | null | undefined) {
  return role !== "administrateur";
}

/** Salaire du suivi : personnel d’organisation sans projet, ou projet affecté. */
export function salaireSuiviVisible(
  ids: string[] | null,
  projetId: string | null | undefined
) {
  if (ids == null) return true;
  if (!ids.length) return false;
  const id = String(projetId || "").trim();
  if (!id) return true;
  return projetAutorise(ids, id);
}

export function projetAutorise(
  ids: string[] | null,
  projetId: string | null | undefined
) {
  if (ids == null) return true;
  const id = String(projetId || "").trim();
  if (!id) return false;
  return ids.includes(id);
}

export function filtrerAxesProjet<T extends { id: string; type_axe?: string }>(
  axes: T[],
  ids: string[] | null
): T[] {
  if (ids == null) return axes;
  return axes.filter(
    (a) => a.type_axe !== "projet" || ids.includes(String(a.id))
  );
}

export function ecritureVisiblePourProjets(
  lignes: LignePieceProjet[],
  ids: string[] | null
) {
  if (ids == null) return true;
  if (!lignes.length) return false;
  if (lignes.every((l) => projetAutorise(ids, projetDeLigne(l)))) return true;
  return pieceSalaireOrganisationVisible(lignes, ids);
}

/** Ligne visible : restriction nulle = toutes ; sinon l’axe projet doit être affecté. */
export function sqlLigneProjetAutorise(alias: string, paramIndex: number) {
  return `($${paramIndex}::uuid[] IS NULL OR ${alias}.axe_projet_id = ANY($${paramIndex}::uuid[]))`;
}

/** Pièce visible si toutes ses lignes portent un projet affecté, ou si c’est un salaire d’organisation sans projet. */
export function sqlPieceProjetAutorise(aliasEcriture: string, paramIndex: number) {
  return `(
    $${paramIndex}::uuid[] IS NULL
    OR (
      EXISTS (
        SELECT 1 FROM lignes_ecriture lv
        WHERE lv.ecriture_id = ${aliasEcriture}.id
      )
      AND NOT EXISTS (
        SELECT 1 FROM lignes_ecriture lv
        WHERE lv.ecriture_id = ${aliasEcriture}.id
          AND (
            lv.axe_projet_id IS NULL
            OR NOT (lv.axe_projet_id = ANY($${paramIndex}::uuid[]))
          )
      )
    )
    OR (
      COALESCE(cardinality($${paramIndex}::uuid[]), 0) > 0
      AND EXISTS (
        SELECT 1 FROM lignes_ecriture lv
        WHERE lv.ecriture_id = ${aliasEcriture}.id
      )
      AND NOT EXISTS (
        SELECT 1 FROM lignes_ecriture lv
        WHERE lv.ecriture_id = ${aliasEcriture}.id
          AND lv.axe_projet_id IS NOT NULL
      )
      AND EXISTS (
        SELECT 1
        FROM lignes_ecriture lv
        JOIN comptes cv ON cv.id = lv.compte_id
        WHERE lv.ecriture_id = ${aliasEcriture}.id
          AND (cv.classe = 5 OR cv.numero LIKE '5%')
      )
      AND EXISTS (
        SELECT 1
        FROM lignes_ecriture lv
        JOIN comptes cv ON cv.id = lv.compte_id
        WHERE lv.ecriture_id = ${aliasEcriture}.id
          AND (cv.numero LIKE '641%' OR cv.numero LIKE '421%')
      )
    )
  )`;
}

type LigneBrouillard = LignePieceProjet;

export function filtrerBrouillardPourProjets<
  T extends { lignes?: LigneBrouillard[] | null },
>(rows: T[], ids: string[] | null): T[] {
  if (ids == null) return rows;
  return rows.filter((row) => {
    const lignes = Array.isArray(row.lignes) ? row.lignes : [];
    if (!lignes.length) return false;
    if (lignes.every((l) => projetAutorise(ids, projetDeLigne(l)))) return true;
    return pieceSalaireOrganisationVisible(lignes, ids);
  });
}
