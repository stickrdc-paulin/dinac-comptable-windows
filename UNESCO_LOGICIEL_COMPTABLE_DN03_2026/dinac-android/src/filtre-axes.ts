/** Filtre projet / fonds / bailleur sur les lignes d’écriture locales. */

export type FiltresAxes = {
  projet?: string;
  fonds?: string;
  bailleur?: string;
  axeProjetId?: string;
  axeFondsId?: string;
  axeBailleurId?: string;
};

type LigneAxe = {
  axe_projet_id?: string | null;
  axeProjetId?: string | null;
  axe_fonds_id?: string | null;
  axeFondsId?: string | null;
  axe_bailleur_id?: string | null;
  axeBailleurId?: string | null;
};

type EcritureAxe = LigneAxe & {
  lignes?: LigneAxe[];
};

function texte(v: unknown) {
  return String(v || "").trim();
}

function axeLigne(
  ligne: LigneAxe | undefined,
  ecriture: EcritureAxe | undefined,
  snake: keyof LigneAxe,
  camel: keyof LigneAxe
) {
  return texte(
    (ligne && (ligne[snake] || ligne[camel])) ||
      (ecriture && (ecriture[snake] || ecriture[camel])) ||
      ""
  );
}

export function filtresActifs(filtres?: FiltresAxes | null) {
  const f = filtres || {};
  return Boolean(
    texte(f.projet || f.axeProjetId) ||
      texte(f.fonds || f.axeFondsId) ||
      texte(f.bailleur || f.axeBailleurId)
  );
}

export function lignePasseFiltres(
  ligne: LigneAxe,
  ecriture: EcritureAxe,
  filtres?: FiltresAxes | null
) {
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

export function filtrerEcrituresParAxes<T extends EcritureAxe>(
  ecritures: T[] | undefined,
  filtres?: FiltresAxes | null
): T[] {
  if (!filtresActifs(filtres)) return ecritures || [];
  return (ecritures || [])
    .map((e) => ({
      ...e,
      lignes: (e.lignes || []).filter((l) => lignePasseFiltres(l, e, filtres)),
    }))
    .filter((e) => (e.lignes || []).length);
}
