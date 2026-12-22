/**
 * Helpers purs des statistiques projet (sans accès DB).
 * Les montants restent natifs USD | CDF.
 */

export function roundMoneyStat(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

export function tauxUtilisation(
  utilises: number,
  recus: number
): number | null {
  const r = roundMoneyStat(recus);
  const u = roundMoneyStat(utilises);
  if (r === 0) return u === 0 ? 0 : null;
  return roundMoneyStat((u / r) * 100);
}

export function libelleMois(periodeYm: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(String(periodeYm || ""));
  if (!m) return periodeYm;
  const mois = [
    "janv.",
    "févr.",
    "mars",
    "avr.",
    "mai",
    "juin",
    "juil.",
    "août",
    "sept.",
    "oct.",
    "nov.",
    "déc.",
  ];
  const idx = Number(m[2]) - 1;
  const nom = mois[idx] || m[2];
  return `${nom} ${m[1]}`;
}

export type PointEvolutionBrut = {
  periode: string;
  recusUsd: number;
  recusCdf: number;
  utilisesUsd: number;
  utilisesCdf: number;
};

export type PointEvolutionCalcule = PointEvolutionBrut & {
  libelle: string;
  disponibleUsd: number;
  disponibleCdf: number;
  cumuleRecusUsd: number;
  cumuleRecusCdf: number;
  cumuleUtilisesUsd: number;
  cumuleUtilisesCdf: number;
  cumuleDisponibleUsd: number;
  cumuleDisponibleCdf: number;
};

/** Agrège les mouvements mensuels en points d’évolution (cumuls inclus). */
export function construireEvolution(
  mois: PointEvolutionBrut[]
): PointEvolutionCalcule[] {
  const tries = [...mois].sort((a, b) => a.periode.localeCompare(b.periode));
  let cRecusUsd = 0;
  let cRecusCdf = 0;
  let cUtilUsd = 0;
  let cUtilCdf = 0;
  const out: PointEvolutionCalcule[] = [];
  for (const m of tries) {
    const recusUsd = roundMoneyStat(Math.max(0, m.recusUsd));
    const recusCdf = roundMoneyStat(Math.max(0, m.recusCdf));
    const utilisesUsd = roundMoneyStat(m.utilisesUsd);
    const utilisesCdf = roundMoneyStat(m.utilisesCdf);
    const disponibleUsd = roundMoneyStat(recusUsd - utilisesUsd);
    const disponibleCdf = roundMoneyStat(recusCdf - utilisesCdf);
    cRecusUsd = roundMoneyStat(cRecusUsd + recusUsd);
    cRecusCdf = roundMoneyStat(cRecusCdf + recusCdf);
    cUtilUsd = roundMoneyStat(cUtilUsd + utilisesUsd);
    cUtilCdf = roundMoneyStat(cUtilCdf + utilisesCdf);
    out.push({
      periode: m.periode,
      libelle: libelleMois(m.periode),
      recusUsd,
      recusCdf,
      utilisesUsd,
      utilisesCdf,
      disponibleUsd,
      disponibleCdf,
      cumuleRecusUsd: cRecusUsd,
      cumuleRecusCdf: cRecusCdf,
      cumuleUtilisesUsd: cUtilUsd,
      cumuleUtilisesCdf: cUtilCdf,
      cumuleDisponibleUsd: roundMoneyStat(cRecusUsd - cUtilUsd),
      cumuleDisponibleCdf: roundMoneyStat(cRecusCdf - cUtilCdf),
    });
  }
  return out;
}
