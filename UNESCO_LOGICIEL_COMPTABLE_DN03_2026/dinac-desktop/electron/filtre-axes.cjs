/** Filtre projet / fonds / bailleur sur les lignes d’écriture locales. */

function texte(v) {
  return String(v || "").trim();
}

function axeLigne(ligne, ecriture, snake, camel) {
  return texte(
    (ligne && (ligne[snake] || ligne[camel])) ||
      (ecriture && (ecriture[snake] || ecriture[camel])) ||
      ""
  );
}

function filtresActifs(filtres) {
  const f = filtres || {};
  return Boolean(
    texte(f.projet || f.axeProjetId) ||
      texte(f.fonds || f.axeFondsId) ||
      texte(f.bailleur || f.axeBailleurId)
  );
}

function lignePasseFiltres(ligne, ecriture, filtres) {
  const f = filtres || {};
  const projet = texte(f.projet || f.axeProjetId);
  const fonds = texte(f.fonds || f.axeFondsId);
  const bailleur = texte(f.bailleur || f.axeBailleurId);
  if (projet && axeLigne(ligne, ecriture, "axe_projet_id", "axeProjetId") !== projet) {
    return false;
  }
  if (fonds && axeLigne(ligne, ecriture, "axe_fonds_id", "axeFondsId") !== fonds) {
    return false;
  }
  if (
    bailleur &&
    axeLigne(ligne, ecriture, "axe_bailleur_id", "axeBailleurId") !== bailleur
  ) {
    return false;
  }
  return true;
}

function filtrerEcrituresParAxes(ecritures, filtres) {
  if (!filtresActifs(filtres)) return ecritures || [];
  return (ecritures || [])
    .map((e) => ({
      ...e,
      lignes: (e.lignes || []).filter((l) => lignePasseFiltres(l, e, filtres)),
    }))
    .filter((e) => (e.lignes || []).length);
}

module.exports = {
  filtresActifs,
  lignePasseFiltres,
  filtrerEcrituresParAxes,
};
