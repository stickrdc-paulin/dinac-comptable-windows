/**
 * Statistiques graphiques et évolutions — évaluation de projet.
 * Tout sort des écritures comptabilisées (mêmes règles que projet-fonds
 * et l’exécution budgétaire). USD et CDF natifs, sans contrevaleur fictive.
 */

import { query } from "@/lib/db";
import {
  idsProjetsRestriction,
  sqlLigneProjetAutorise,
} from "@/lib/droits-projets";
import {
  getExecutionBudgetaire,
  type BudgetExecLigne,
} from "@/lib/etats-sycebnl";
import {
  getSoldesFondsParProjets,
  isCompteFondsRecus,
  isCompteFondsUtilises,
  type SoldesFondsNatif,
} from "@/lib/projet-fonds";
import {
  construireEvolution,
  libelleMois,
  roundMoneyStat,
  tauxUtilisation,
  type PointEvolutionCalcule,
} from "@/lib/statistiques-projet-regles";

export {
  construireEvolution,
  libelleMois,
  tauxUtilisation,
} from "@/lib/statistiques-projet-regles";

function roundMoney(n: number) {
  return roundMoneyStat(n);
}

export type StatistiquesFiltres = {
  exerciceId: string | null;
  dateDebut: string | null;
  dateFin: string | null;
  axeProjetId: string | null;
};

export type IndicateursProjet = {
  axeId: string;
  code: string;
  libelle: string;
  natif: SoldesFondsNatif;
  /** Taux d’utilisation des fonds reçus (USD / CDF), null si reçus = 0. */
  tauxUtilisationUsd: number | null;
  tauxUtilisationCdf: number | null;
};

export type PointEvolution = PointEvolutionCalcule;

export type ExecutionBudgetResume = {
  lignes: BudgetExecLigne[];
  totalPrevisionnelUsd: number;
  totalPrevisionnelCdf: number;
  totalRealiseUsd: number;
  totalRealiseCdf: number;
  tauxGlobalUsd: number | null;
  tauxGlobalCdf: number | null;
  sansBudget: boolean;
};

export type StatistiquesProjet = {
  filtres: StatistiquesFiltres;
  indicateurs: IndicateursProjet[];
  totaux: SoldesFondsNatif;
  evolution: PointEvolution[];
  execution: ExecutionBudgetResume;
};

async function mouvementsMensuelsFonds(
  opts: StatistiquesFiltres
): Promise<
  Array<{
    periode: string;
    recusUsd: number;
    recusCdf: number;
    utilisesUsd: number;
    utilisesCdf: number;
  }>
> {
  const projetsAutorises = await idsProjetsRestriction();
  const mvt = await query<{
    periode: string;
    numero: string;
    classe: number;
    devise: string;
    total_debit: string;
    total_credit: string;
  }>(
    `SELECT to_char(date_trunc('month', e.date_ecriture), 'YYYY-MM') AS periode,
            c.numero, c.classe,
            COALESCE(NULLIF(TRIM(l.devise), ''), COALESCE(NULLIF(TRIM(c.devise), ''), 'CDF'), 'CDF') AS devise,
            COALESCE(SUM(l.debit), 0)::text AS total_debit,
            COALESCE(SUM(l.credit), 0)::text AS total_credit
     FROM lignes_ecriture l
     JOIN comptes c ON c.id = l.compte_id
     JOIN ecritures e ON e.id = l.ecriture_id
     WHERE l.axe_projet_id IS NOT NULL
       AND c.actif = TRUE
       AND (
         c.classe IN (2, 6)
         OR (
           c.numero ~ '^(101|161|162|163|164|165|462|463|464|701|751|707)'
           AND c.numero !~ '^702'
         )
       )
       AND NOT (
         c.numero ~ '^(101|161|162|163|164|165|462|463|464|701|751|707)'
         AND EXISTS (
           SELECT 1
           FROM lignes_ecriture lq
           JOIN comptes cq ON cq.id = lq.compte_id
           WHERE lq.ecriture_id = e.id
             AND cq.numero ~ '^702'
         )
       )
       AND ($1::uuid IS NULL OR e.exercice_id = $1)
       AND ($2::date IS NULL OR e.date_ecriture >= $2::date)
       AND ($3::date IS NULL OR e.date_ecriture <= $3::date)
       AND ($4::uuid IS NULL OR l.axe_projet_id = $4)
       AND ${sqlLigneProjetAutorise("l", 5)}
     GROUP BY 1, c.numero, c.classe,
              COALESCE(NULLIF(TRIM(l.devise), ''), COALESCE(NULLIF(TRIM(c.devise), ''), 'CDF'), 'CDF')
     ORDER BY 1`,
    [
      opts.exerciceId,
      opts.dateDebut,
      opts.dateFin,
      opts.axeProjetId,
      projetsAutorises,
    ]
  );

  const byPeriode = new Map<
    string,
    {
      periode: string;
      recusUsd: number;
      recusCdf: number;
      utilisesUsd: number;
      utilisesCdf: number;
    }
  >();

  for (const r of mvt.rows) {
    const periode = String(r.periode || "");
    if (!periode) continue;
    let bucket = byPeriode.get(periode);
    if (!bucket) {
      bucket = {
        periode,
        recusUsd: 0,
        recusCdf: 0,
        utilisesUsd: 0,
        utilisesCdf: 0,
      };
      byPeriode.set(periode, bucket);
    }
    const d = Number(r.total_debit);
    const c = Number(r.total_credit);
    const usd = String(r.devise || "CDF").toUpperCase() === "USD";
    if (isCompteFondsRecus(r.numero)) {
      if (usd) bucket.recusUsd = roundMoney(bucket.recusUsd + (c - d));
      else bucket.recusCdf = roundMoney(bucket.recusCdf + (c - d));
    } else if (isCompteFondsUtilises(r.classe)) {
      if (usd) bucket.utilisesUsd = roundMoney(bucket.utilisesUsd + (d - c));
      else bucket.utilisesCdf = roundMoney(bucket.utilisesCdf + (d - c));
    }
  }

  return [...byPeriode.values()].sort((a, b) =>
    a.periode.localeCompare(b.periode)
  );
}

export async function getStatistiquesProjet(
  opts: StatistiquesFiltres
): Promise<StatistiquesProjet> {
  const filtres: StatistiquesFiltres = {
    exerciceId: opts.exerciceId || null,
    dateDebut: opts.dateDebut || null,
    dateFin: opts.dateFin || null,
    axeProjetId: opts.axeProjetId || null,
  };

  const [soldes, axes, mois, exec] = await Promise.all([
    getSoldesFondsParProjets(filtres.exerciceId, {
      dateDebut: filtres.dateDebut,
      dateFin: filtres.dateFin,
    }),
    query<{ id: string; code: string; libelle: string }>(
      `SELECT id, code, libelle FROM axes_analytiques
       WHERE type_axe = 'projet'
       ORDER BY code`
    ),
    mouvementsMensuelsFonds(filtres),
    getExecutionBudgetaire({
      exerciceId: filtres.exerciceId || undefined,
      dateDebut: filtres.dateDebut || undefined,
      dateFin: filtres.dateFin || undefined,
      axeProjetId: filtres.axeProjetId || undefined,
      strictDates: true,
    }),
  ]);

  const axeParId = new Map(axes.rows.map((a) => [a.id, a]));
  const idsRestriction = await idsProjetsRestriction();

  let ids = Object.keys(soldes);
  if (filtres.axeProjetId) {
    ids = ids.filter((id) => id === filtres.axeProjetId);
    if (!ids.includes(filtres.axeProjetId) && axeParId.has(filtres.axeProjetId)) {
      ids = [filtres.axeProjetId];
    }
  }
  if (idsRestriction != null) {
    const autorises = new Set(idsRestriction);
    ids = ids.filter((id) => autorises.has(id));
  }

  const indicateurs: IndicateursProjet[] = ids
    .map((id) => {
      const s = soldes[id];
      const axe = axeParId.get(id);
      const natif: SoldesFondsNatif = s?.natif || {
        recusCdf: 0,
        recusUsd: 0,
        utilisesCdf: 0,
        utilisesUsd: 0,
        disponibleCdf: 0,
        disponibleUsd: 0,
      };
      return {
        axeId: id,
        code: axe?.code || id.slice(0, 8),
        libelle: axe?.libelle || "Projet",
        natif,
        tauxUtilisationUsd: tauxUtilisation(natif.utilisesUsd, natif.recusUsd),
        tauxUtilisationCdf: tauxUtilisation(natif.utilisesCdf, natif.recusCdf),
      };
    })
    .filter((i) => {
      const n = i.natif;
      return (
        n.recusUsd !== 0 ||
        n.recusCdf !== 0 ||
        n.utilisesUsd !== 0 ||
        n.utilisesCdf !== 0 ||
        filtres.axeProjetId === i.axeId
      );
    })
    .sort((a, b) => a.code.localeCompare(b.code, "fr"));

  const totaux: SoldesFondsNatif = {
    recusUsd: 0,
    recusCdf: 0,
    utilisesUsd: 0,
    utilisesCdf: 0,
    disponibleUsd: 0,
    disponibleCdf: 0,
  };
  for (const i of indicateurs) {
    totaux.recusUsd = roundMoney(totaux.recusUsd + i.natif.recusUsd);
    totaux.recusCdf = roundMoney(totaux.recusCdf + i.natif.recusCdf);
    totaux.utilisesUsd = roundMoney(totaux.utilisesUsd + i.natif.utilisesUsd);
    totaux.utilisesCdf = roundMoney(totaux.utilisesCdf + i.natif.utilisesCdf);
  }
  totaux.disponibleUsd = roundMoney(totaux.recusUsd - totaux.utilisesUsd);
  totaux.disponibleCdf = roundMoney(totaux.recusCdf - totaux.utilisesCdf);

  const execution: ExecutionBudgetResume = {
    lignes: exec.lignes,
    totalPrevisionnelUsd: exec.totalPrevisionnelUsd,
    totalPrevisionnelCdf: exec.totalPrevisionnel,
    totalRealiseUsd: exec.totalRealiseUsd,
    totalRealiseCdf: exec.totalRealise,
    tauxGlobalUsd: exec.tauxGlobalUsd,
    tauxGlobalCdf: exec.tauxGlobal,
    sansBudget: exec.sansBudget,
  };

  return {
    filtres,
    indicateurs,
    totaux,
    evolution: construireEvolution(mois),
    execution,
  };
}
