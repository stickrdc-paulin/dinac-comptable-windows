import { query } from "./db";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";

export type ExerciceCourant = {
  id: string;
  code: string;
  libelle: string;
  dateDebut: string;
  dateFin: string;
  cloture: boolean;
  journauxClotures: boolean;
};

function mapExercice(row: {
  id: string;
  code: string;
  libelle: string;
  date_debut: string;
  date_fin: string;
  cloture: boolean;
  journaux_clotures: boolean;
}): ExerciceCourant {
  return {
    id: row.id,
    code: row.code,
    libelle: row.libelle,
    dateDebut: row.date_debut,
    dateFin: row.date_fin,
    cloture: row.cloture,
    journauxClotures: row.journaux_clotures,
  };
}

const SELECT_EXERCICE = `SELECT id, code, libelle, date_debut::text, date_fin::text, cloture,
            COALESCE(journaux_clotures, FALSE) AS journaux_clotures
     FROM exercices_livre`;

export async function getExerciceCourant(): Promise<ExerciceCourant | null> {
  await ensureSycebnlSchema();
  const res = await query<{
    id: string;
    code: string;
    libelle: string;
    date_debut: string;
    date_fin: string;
    cloture: boolean;
    journaux_clotures: boolean;
  }>(
    `${SELECT_EXERCICE}
     WHERE cloture = FALSE
     ORDER BY date_debut DESC
     LIMIT 1`
  );
  const row = res.rows[0];
  if (!row) return null;
  return mapExercice(row);
}

/**
 * Exercice lu pour une période. Un exercice antérieur reste consultable
 * même si un exercice plus récent est encore ouvert.
 */
export async function getExercicePourPeriode(
  debut?: string,
  fin?: string
): Promise<ExerciceCourant | null> {
  const ancre = String(debut || fin || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ancre)) return getExerciceCourant();
  const res = await query<{
    id: string;
    code: string;
    libelle: string;
    date_debut: string;
    date_fin: string;
    cloture: boolean;
    journaux_clotures: boolean;
  }>(
    `${SELECT_EXERCICE}
     WHERE date_debut <= $1::date AND date_fin >= $1::date
     ORDER BY date_debut DESC
     LIMIT 1`,
    [ancre]
  );
  const row = res.rows[0];
  if (!row) return getExerciceCourant();
  const finIso = String(fin || ancre).slice(0, 10);
  if (finIso < row.date_debut || finIso > row.date_fin) return getExerciceCourant();
  return mapExercice(row);
}

export async function getExerciceParCode(
  code: string
): Promise<ExerciceCourant | null> {
  const voulu = String(code || "").trim();
  if (!voulu) return getExerciceCourant();
  const res = await query<{
    id: string;
    code: string;
    libelle: string;
    date_debut: string;
    date_fin: string;
    cloture: boolean;
    journaux_clotures: boolean;
  }>(
    `${SELECT_EXERCICE}
     WHERE code = $1
     LIMIT 1`,
    [voulu]
  );
  const row = res.rows[0];
  if (!row) return getExerciceCourant();
  return mapExercice(row);
}

export async function listExercices(): Promise<ExerciceCourant[]> {
  const res = await query<{
    id: string;
    code: string;
    libelle: string;
    date_debut: string;
    date_fin: string;
    cloture: boolean;
    journaux_clotures: boolean;
  }>(`${SELECT_EXERCICE} ORDER BY date_debut`);
  return res.rows.map(mapExercice);
}
