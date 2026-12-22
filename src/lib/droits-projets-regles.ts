/** Règles pures d’affectation des projets. Sans accès base ni session. */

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
  lignes: { axe_projet_id?: string | null }[],
  ids: string[] | null
) {
  if (ids == null) return true;
  if (!lignes.length) return false;
  return lignes.every((l) => projetAutorise(ids, l.axe_projet_id));
}

/** Ligne visible : restriction nulle = toutes ; sinon l’axe projet doit être affecté. */
export function sqlLigneProjetAutorise(alias: string, paramIndex: number) {
  return `($${paramIndex}::uuid[] IS NULL OR ${alias}.axe_projet_id = ANY($${paramIndex}::uuid[]))`;
}

/** Pièce visible seulement si toutes ses lignes portent un projet affecté. */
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
  )`;
}

type LigneBrouillard = {
  axeProjetId?: string | null;
  axe_projet_id?: string | null;
};

export function filtrerBrouillardPourProjets<
  T extends { lignes?: LigneBrouillard[] | null },
>(rows: T[], ids: string[] | null): T[] {
  if (ids == null) return rows;
  return rows.filter((row) => {
    const lignes = Array.isArray(row.lignes) ? row.lignes : [];
    if (!lignes.length) return false;
    return lignes.every((l) =>
      projetAutorise(ids, l.axe_projet_id || l.axeProjetId)
    );
  });
}
