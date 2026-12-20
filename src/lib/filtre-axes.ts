/** Filtres analytiques communs : projet, fonds, bailleur. */

export type FiltreAxes = {
  axeProjetId?: string | null;
  axeFondsId?: string | null;
  axeBailleurId?: string | null;
};

export function idAxeFiltre(raw: string | null | undefined): string | null {
  const v = String(raw || "").trim();
  return v || null;
}

export function filtreAxesDepuis(opts?: FiltreAxes | null): {
  axeProjetId: string | null;
  axeFondsId: string | null;
  axeBailleurId: string | null;
} {
  return {
    axeProjetId: idAxeFiltre(opts?.axeProjetId),
    axeFondsId: idAxeFiltre(opts?.axeFondsId),
    axeBailleurId: idAxeFiltre(opts?.axeBailleurId),
  };
}
