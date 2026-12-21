/** Filtre local des projets affectés. Hors restriction (administrateur) : tout reste visible. */

export type RestrictionProjets = {
  projets_restreints?: boolean;
  projets_autorises?: string[] | null;
};

function idsRestriction(meta: RestrictionProjets | null | undefined) {
  if (!meta || meta.projets_restreints !== true) return null;
  return Array.isArray(meta.projets_autorises)
    ? meta.projets_autorises.map((id) => String(id))
    : [];
}

function projetAutorise(ids: string[] | null, projetId: unknown) {
  if (ids == null) return true;
  const id = String(projetId || "").trim();
  return Boolean(id) && ids.includes(id);
}

export function filtrerAxesLocaux(axes: any[], meta: RestrictionProjets | null) {
  const ids = idsRestriction(meta);
  if (ids == null) return axes || [];
  return (axes || []).filter(
    (a) => a?.type_axe !== "projet" || projetAutorise(ids, a?.id)
  );
}

export function filtrerEcrituresLocales(
  ecritures: any[],
  meta: RestrictionProjets | null
) {
  const ids = idsRestriction(meta);
  if (ids == null) return ecritures || [];
  return (ecritures || []).filter((e) => {
    const lignes = e?.lignes || [];
    if (!lignes.length) return false;
    return lignes.every((l: any) =>
      projetAutorise(ids, l?.axe_projet_id || l?.axeProjetId)
    );
  });
}
