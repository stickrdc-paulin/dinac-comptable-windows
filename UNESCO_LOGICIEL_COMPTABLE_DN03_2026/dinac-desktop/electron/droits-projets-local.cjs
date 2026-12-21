/** Filtre local des projets affectés. Hors restriction (administrateur) : tout reste visible. */

function idsRestriction(meta) {
  if (!meta || meta.projets_restreints !== true) return null;
  return Array.isArray(meta.projets_autorises)
    ? meta.projets_autorises.map((id) => String(id))
    : [];
}

function projetAutorise(ids, projetId) {
  if (ids == null) return true;
  const id = String(projetId || "").trim();
  return Boolean(id) && ids.includes(id);
}

function filtrerAxesLocaux(axes, meta) {
  const ids = idsRestriction(meta);
  if (ids == null) return axes || [];
  return (axes || []).filter(
    (a) => a.type_axe !== "projet" || projetAutorise(ids, a.id)
  );
}

function pieceVisible(ecriture, ids) {
  if (ids == null) return true;
  const lignes = (ecriture && ecriture.lignes) || [];
  if (!lignes.length) return false;
  return lignes.every((l) =>
    projetAutorise(ids, l.axe_projet_id || l.axeProjetId)
  );
}

function filtrerEcrituresLocales(ecritures, meta) {
  const ids = idsRestriction(meta);
  if (ids == null) return ecritures || [];
  return (ecritures || []).filter((e) => pieceVisible(e, ids));
}

function filtrerBudgetLocal(budget, meta) {
  const ids = idsRestriction(meta);
  const base = budget && typeof budget === "object" ? budget : { lignes: [] };
  if (ids == null) return base;
  const lignes = (base.lignes || []).filter(
    (l) => !l.axe_projet_id || projetAutorise(ids, l.axe_projet_id)
  );
  return { ...base, lignes };
}

module.exports = {
  idsRestriction,
  filtrerAxesLocaux,
  filtrerEcrituresLocales,
  filtrerBudgetLocal,
};
