import { query } from "./db";
import {
  idsProjetsRestriction,
  sqlLigneProjetAutorise,
} from "./droits-projets";
import {
  appliquerComparatifN1,
  bilanToCsv,
  bilanToCsvComplet,
  bilanToCsvLegal,
  buildAnnexesSycebnl,
  computeBilanSycebnl,
} from "./sycebnl-bilan.js";

type EcritureRow = {
  id: string;
  date_ecriture: string;
  libelle: string;
  journal_code: string;
  numero: number;
};

type LigneRow = {
  ecriture_id: string;
  compte_id: string;
  debit: number;
  credit: number;
  taux_cdf: number;
  devise: string | null;
  libelle: string | null;
  axe_projet_id: string | null;
};

async function loadEcrituresBundle(opts: {
  dateDebut?: string | null;
  dateFin?: string | null;
  exerciceId?: string | null;
  axeProjetId?: string | null;
  axeFondsId?: string | null;
  axeBailleurId?: string | null;
  /**
   * Si true avec exerciceId : restreint aussi aux dates.
   * Défaut false — aligné Balance : toutes les écritures de l’exercice
   * (y compris dates hors calendrier, ex. OD au 1er janv. N+1).
   */
  strictDates?: boolean;
}) {
  const dateDebut = opts.dateDebut || null;
  const dateFin = opts.dateFin || null;
  const exerciceId = opts.exerciceId || null;
  const applyDates = !exerciceId || opts.strictDates === true;
  const axeProjetId = opts.axeProjetId || null;
  const axeFondsId = opts.axeFondsId || null;
  const axeBailleurId = opts.axeBailleurId || null;
  const projetsAutorises = await idsProjetsRestriction();

  const ecrituresRes = await query<EcritureRow>(
    `SELECT e.id, e.date_ecriture::text, e.libelle, j.code AS journal_code, e.numero
     FROM ecritures e
     JOIN journaux j ON j.id = e.journal_id
     WHERE ($3::uuid IS NULL OR e.exercice_id = $3)
       AND (
         $4::boolean = FALSE
         OR (
           ($1::date IS NULL OR e.date_ecriture >= $1::date)
           AND ($2::date IS NULL OR e.date_ecriture <= $2::date)
         )
       )
     ORDER BY e.date_ecriture, e.numero`,
    [dateDebut, dateFin, exerciceId, applyDates]
  );

  const ids = ecrituresRes.rows.map((e) => e.id);
  let lignes: LigneRow[] = [];
  if (ids.length) {
    const lr = await query<LigneRow>(
      `SELECT ecriture_id, compte_id,
              debit::float8 AS debit, credit::float8 AS credit,
              COALESCE(NULLIF(taux_cdf, 0), 1)::float8 AS taux_cdf,
              NULLIF(TRIM(COALESCE(devise, '')), '') AS devise,
              libelle,
              axe_projet_id::text AS axe_projet_id
       FROM lignes_ecriture
       WHERE ecriture_id = ANY($1::uuid[])
         AND ($2::uuid IS NULL OR axe_projet_id = $2)
         AND ($3::uuid IS NULL OR axe_fonds_id = $3)
         AND ($4::uuid IS NULL OR axe_bailleur_id = $4)
         AND ${sqlLigneProjetAutorise("lignes_ecriture", 5)}`,
      [ids, axeProjetId, axeFondsId, axeBailleurId, projetsAutorises]
    );
    lignes = lr.rows;
  }

  const byE = new Map<string, LigneRow[]>();
  for (const l of lignes) {
    const arr = byE.get(l.ecriture_id) || [];
    arr.push(l);
    byE.set(l.ecriture_id, arr);
  }

  return ecrituresRes.rows.map((e) => ({
    ...e,
    lignes: (byE.get(e.id) || []).map((l) => ({
      compte_id: l.compte_id,
      debit: l.debit,
      credit: l.credit,
      taux_cdf: l.taux_cdf,
      devise: l.devise,
      libelle: l.libelle,
    })),
  }));
}

export async function getBilanSycebnl(opts?: {
  dateDebut?: string;
  dateFin?: string;
  exerciceId?: string;
  axeProjetId?: string | null;
  axeFondsId?: string | null;
  axeBailleurId?: string | null;
  strictDates?: boolean;
}) {
  const dateDebut = opts?.dateDebut || null;
  const dateFin = opts?.dateFin || null;
  const exerciceId = opts?.exerciceId || null;
  const axeProjetId = opts?.axeProjetId || null;
  const axeFondsId = opts?.axeFondsId || null;
  const axeBailleurId = opts?.axeBailleurId || null;
  const strictDates = opts?.strictDates;

  const projetsAutorises = await idsProjetsRestriction();
  const [comptes, profil, exercices, axes, pjStats] = await Promise.all([
    query<{
      id: string;
      numero: string;
      libelle: string;
      classe: number;
      type_compte: string;
      sens_solde: string;
      actif: boolean;
      autorise_saisie: boolean;
      devise: string | null;
    }>(
      // devise NULL = trésorerie bi-devises (ne pas COALESCE en CDF).
      `SELECT id, numero, libelle, classe, type_compte, sens_solde, actif,
              COALESCE(autorise_saisie, TRUE) AS autorise_saisie,
              devise
       FROM comptes
       WHERE actif = TRUE
          OR id IN (SELECT DISTINCT compte_id FROM lignes_ecriture)
       ORDER BY numero`
    ),
    query<{ libelle: string; referentiel: string; regime: string }>(
      `SELECT libelle, referentiel, regime FROM organisation_profil
       ORDER BY modifie_le DESC LIMIT 1`
    ),
    query<{
      id: string;
      code: string;
      libelle: string;
      date_debut: string;
      date_fin: string;
      cloture: boolean;
    }>(
      `SELECT id, code, libelle, date_debut::text, date_fin::text, cloture
       FROM exercices_livre ORDER BY date_debut DESC`
    ),
    query<{ code: string; type_axe: string; id: string }>(
      `SELECT id::text AS id, code, type_axe FROM axes_analytiques WHERE actif = TRUE ORDER BY type_axe, code`
    ),
    query<{ with_pj: string; with_motif: string }>(
      `SELECT
         COUNT(*) FILTER (
           WHERE COALESCE(piece_jointe_nom,'') <> '' OR COALESCE(piece,'') <> ''
         )::text AS with_pj,
         COUNT(*) FILTER (
           WHERE piece_justifiee_absence OR COALESCE(motif_absence_piece,'') <> ''
         )::text AS with_motif
       FROM ecritures`
    ),
  ]);

  const courant =
    (exerciceId
      ? exercices.rows.find((e) => e.id === exerciceId)
      : exercices.rows.find((e) => !e.cloture)) || exercices.rows[0] || null;
  const n1 =
    courant
      ? exercices.rows.find(
          (e) => e.id !== courant.id && e.date_debut < courant.date_debut
        ) || null
      : null;

  const libelleEntite = profil.rows[0]?.libelle || "DINAC";
  // Position de clôture à dateFin : toujours depuis l’ouverture d’exercice,
  // même si l’écran filtre une date de début plus tardive.
  const ecrituresN = await loadEcrituresBundle({
    dateDebut: courant?.date_debut || dateDebut || null,
    dateFin: dateFin || courant?.date_fin || null,
    exerciceId: courant?.id || exerciceId || null,
    axeProjetId,
    axeFondsId,
    axeBailleurId,
    strictDates,
  });
  const bilanBrut = computeBilanSycebnl(ecrituresN, comptes.rows, {
    date: dateFin || courant?.date_fin || new Date().toISOString().slice(0, 10),
    libelleEntite,
    exercice: courant?.libelle || courant?.code || "",
    exerciceN1: n1?.libelle || n1?.code || "",
  });

  let bilanN1 = null;
  if (n1) {
    const ecrituresPrev = await loadEcrituresBundle({
      dateDebut: n1.date_debut,
      dateFin: n1.date_fin,
      exerciceId: n1.id,
      axeProjetId,
      axeFondsId,
      axeBailleurId,
    });
    bilanN1 = computeBilanSycebnl(ecrituresPrev, comptes.rows, {
      date: n1.date_fin,
      libelleEntite,
      exercice: n1.libelle || n1.code || "",
    });
  }

  const bilan = appliquerComparatifN1(bilanBrut, bilanN1) as ReturnType<
    typeof computeBilanSycebnl
  > & {
    comparatif?: boolean;
    exerciceN1?: string;
    resultatN1?: number | null;
    variationResultat?: number | null;
  };

  const annexes = buildAnnexesSycebnl({
    comparatif: !!bilan.comparatif,
    exerciceN1: bilan.exerciceN1,
    axesResume: `Axes actifs : ${
      axes.rows
        .filter(
          (a) =>
            a.type_axe !== "projet" ||
            projetsAutorises == null ||
            projetsAutorises.includes(a.id)
        )
        .map((a) => `${a.type_axe} ${a.code}`)
        .join(", ") || "aucun"
    }.`,
    pjResume: `${pjStats.rows[0]?.with_pj || 0} écriture(s) avec pièce / fichier ; ${
      pjStats.rows[0]?.with_motif || 0
    } avec motif d’absence.`,
  });

  return {
    ...bilan,
    annexes,
    metaExerciceCourant: courant
      ? { id: courant.id, code: courant.code, libelle: courant.libelle }
      : null,
    metaExerciceN1: n1
      ? { id: n1.id, code: n1.code, libelle: n1.libelle }
      : null,
    cdrN1: bilanN1
      ? {
          resultat: bilanN1.resultat,
        }
      : null,
  };
}

export function exportBilanCsv(bilan: ReturnType<typeof computeBilanSycebnl>) {
  return bilanToCsv(bilan) as string;
}

export function exportBilanCsvLegal(
  bilan: ReturnType<typeof computeBilanSycebnl>
) {
  return bilanToCsvLegal(bilan) as string;
}

export function exportBilanCsvComplet(
  bilan: ReturnType<typeof computeBilanSycebnl>,
  opts: { devise: string; tauxFcParUsd?: number | null }
) {
  return bilanToCsvComplet(bilan, opts) as string;
}
