import { query } from "./db";

export type ExerciceCourant = {
  id: string;
  code: string;
  libelle: string;
  dateDebut: string;
  dateFin: string;
  cloture: boolean;
};

export async function getExerciceCourant(): Promise<ExerciceCourant | null> {
  const res = await query<{
    id: string;
    code: string;
    libelle: string;
    date_debut: string;
    date_fin: string;
    cloture: boolean;
  }>(
    `SELECT id, code, libelle, date_debut::text, date_fin::text, cloture
     FROM exercices
     WHERE cloture = FALSE
     ORDER BY date_debut DESC
     LIMIT 1`
  );
  const row = res.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    libelle: row.libelle,
    dateDebut: row.date_debut,
    dateFin: row.date_fin,
    cloture: row.cloture,
  };
}
