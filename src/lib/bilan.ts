import { query } from "./db";
import {
  bilanToCsv,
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
  libelle: string | null;
};

export async function getBilanSycebnl(opts?: {
  dateDebut?: string;
  dateFin?: string;
  exerciceId?: string;
}) {
  const dateDebut = opts?.dateDebut || null;
  const dateFin = opts?.dateFin || null;
  const exerciceId = opts?.exerciceId || null;

  const [comptes, profil, exercice, ecrituresRes] = await Promise.all([
    query<{
      id: string;
      numero: string;
      libelle: string;
      classe: number;
      type_compte: string;
      sens_solde: string;
      actif: boolean;
    }>(
      `SELECT id, numero, libelle, classe, type_compte, sens_solde, actif
       FROM comptes WHERE actif = TRUE ORDER BY numero`
    ),
    query<{ libelle: string; referentiel: string; regime: string }>(
      `SELECT libelle, referentiel, regime FROM organisation_profil
       ORDER BY modifie_le DESC LIMIT 1`
    ),
    exerciceId
      ? query<{ code: string; libelle: string }>(
          `SELECT code, libelle FROM exercices WHERE id = $1`,
          [exerciceId]
        )
      : query<{ code: string; libelle: string }>(
          `SELECT code, libelle FROM exercices WHERE cloture = FALSE
           ORDER BY date_debut DESC LIMIT 1`
        ),
    query<EcritureRow>(
      `SELECT e.id, e.date_ecriture::text, e.libelle, j.code AS journal_code, e.numero
       FROM ecritures e
       JOIN journaux j ON j.id = e.journal_id
       WHERE ($1::date IS NULL OR e.date_ecriture >= $1::date)
         AND ($2::date IS NULL OR e.date_ecriture <= $2::date)
         AND ($3::uuid IS NULL OR e.exercice_id = $3)
       ORDER BY e.date_ecriture, e.numero`,
      [dateDebut, dateFin, exerciceId]
    ),
  ]);

  const ids = ecrituresRes.rows.map((e) => e.id);
  let lignes: LigneRow[] = [];
  if (ids.length) {
    const lr = await query<LigneRow>(
      `SELECT ecriture_id, compte_id, debit::float8 AS debit, credit::float8 AS credit, libelle
       FROM lignes_ecriture WHERE ecriture_id = ANY($1::uuid[])`,
      [ids]
    );
    lignes = lr.rows;
  }

  const byE = new Map<string, LigneRow[]>();
  for (const l of lignes) {
    const arr = byE.get(l.ecriture_id) || [];
    arr.push(l);
    byE.set(l.ecriture_id, arr);
  }

  const ecritures = ecrituresRes.rows.map((e) => ({
    ...e,
    lignes: (byE.get(e.id) || []).map((l) => ({
      compte_id: l.compte_id,
      debit: l.debit,
      credit: l.credit,
      libelle: l.libelle,
    })),
  }));

  const bilan = computeBilanSycebnl(ecritures, comptes.rows, {
    date: dateFin || new Date().toISOString().slice(0, 10),
    libelleEntite: profil.rows[0]?.libelle || "DINAC",
    exercice:
      exercice.rows[0]?.libelle || exercice.rows[0]?.code || "",
  });

  return bilan;
}

export function exportBilanCsv(bilan: ReturnType<typeof computeBilanSycebnl>) {
  return bilanToCsv(bilan) as string;
}
