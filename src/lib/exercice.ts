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
    `SELECT id, code, libelle, date_debut::text, date_fin::text, cloture,
            COALESCE(journaux_clotures, FALSE) AS journaux_clotures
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
    journauxClotures: row.journaux_clotures,
  };
}
