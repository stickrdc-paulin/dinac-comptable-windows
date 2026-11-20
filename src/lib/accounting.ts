import { query, withTransaction } from "./db";

export type LigneSaisie = {
  compteId: string;
  libelle?: string;
  debit: number;
  credit: number;
};

export function roundMoney(n: number) {
  return Math.round(n * 100) / 100;
}

export function isBalanced(lignes: LigneSaisie[]) {
  const debit = roundMoney(lignes.reduce((s, l) => s + (l.debit || 0), 0));
  const credit = roundMoney(lignes.reduce((s, l) => s + (l.credit || 0), 0));
  return debit === credit && debit > 0;
}

export async function createEcritureEquilibree(input: {
  journalCode: string;
  dateEcriture: string;
  piece?: string;
  libelle: string;
  lignes: LigneSaisie[];
  utilisateurId: string;
}) {
  if (!isBalanced(input.lignes)) {
    throw new Error("ECRITURE_NON_EQUILIBREE");
  }
  for (const l of input.lignes) {
    if ((l.debit > 0 && l.credit > 0) || (l.debit <= 0 && l.credit <= 0)) {
      throw new Error("LIGNE_INVALIDE");
    }
  }

  return withTransaction(async (q) => {
    const exercice = await q<{ id: string }>(
      `SELECT id FROM exercices WHERE cloture = FALSE ORDER BY date_debut DESC LIMIT 1`
    );
    if (!exercice.rows[0]) throw new Error("AUCUN_EXERCICE");

    const journal = await q<{ id: string }>(
      `SELECT id FROM journaux WHERE code = $1`,
      [input.journalCode]
    );
    if (!journal.rows[0]) throw new Error("JOURNAL_INCONNU");

    const num = await q<{ n: number }>(
      `SELECT COALESCE(MAX(numero), 0) + 1 AS n
       FROM ecritures
       WHERE exercice_id = $1 AND journal_id = $2`,
      [exercice.rows[0].id, journal.rows[0].id]
    );

    const ecriture = await q<{ id: string; numero: number }>(
      `INSERT INTO ecritures (
         exercice_id, journal_id, numero, date_ecriture, piece, libelle, cree_par
       ) VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, numero`,
      [
        exercice.rows[0].id,
        journal.rows[0].id,
        num.rows[0].n,
        input.dateEcriture,
        input.piece || null,
        input.libelle,
        input.utilisateurId,
      ]
    );

    for (const l of input.lignes) {
      await q(
        `INSERT INTO lignes_ecriture (ecriture_id, compte_id, libelle, debit, credit)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          ecriture.rows[0].id,
          l.compteId,
          l.libelle || input.libelle,
          roundMoney(l.debit),
          roundMoney(l.credit),
        ]
      );
    }

    const check = await q<{ ok: boolean }>(
      `SELECT verifier_equilibre_ecriture($1) AS ok`,
      [ecriture.rows[0].id]
    );
    if (!check.rows[0]?.ok) {
      throw new Error("ECRITURE_NON_EQUILIBREE");
    }

    await q(
      `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
       VALUES ($1, 'creation', 'ecriture', $2, $3::jsonb)`,
      [
        input.utilisateurId,
        ecriture.rows[0].id,
        JSON.stringify({
          numero: ecriture.rows[0].numero,
          libelle: input.libelle,
        }),
      ]
    );

    return ecriture.rows[0];
  });
}

export async function getGrandLivre(compteId?: string) {
  return query<{
    compte_id: string;
    numero: string;
    compte_libelle: string;
    date_ecriture: string;
    piece: string | null;
    ecriture_libelle: string;
    ligne_libelle: string | null;
    debit: string;
    credit: string;
    journal_code: string;
    numero_ecriture: number;
  }>(
    `SELECT
       c.id AS compte_id,
       c.numero,
       c.libelle AS compte_libelle,
       e.date_ecriture::text,
       e.piece,
       e.libelle AS ecriture_libelle,
       l.libelle AS ligne_libelle,
       l.debit::text,
       l.credit::text,
       j.code AS journal_code,
       e.numero AS numero_ecriture
     FROM lignes_ecriture l
     JOIN ecritures e ON e.id = l.ecriture_id
     JOIN comptes c ON c.id = l.compte_id
     JOIN journaux j ON j.id = e.journal_id
     WHERE ($1::uuid IS NULL OR c.id = $1)
     ORDER BY c.numero, e.date_ecriture, e.numero, l.id`,
    [compteId || null]
  );
}
