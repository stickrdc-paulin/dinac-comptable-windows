import { query } from "./db";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";
import {
  choisirLigneBudgetPourPiece,
  type LigneBudgetRattachement,
} from "./budget-rattachement-regles";

export type PieceNonRattachee = {
  ecritureId: string;
  numero: number;
  piece: string | null;
  libelle: string;
  journal: string;
  comptes: string[];
  projet: string | null;
  raison: string;
};

export type ResultatRattachementBudget = {
  rattachees: number;
  dejaRattachees: number;
  nonRattachees: PieceNonRattachee[];
};

async function lignesBudgetExercice(exerciceId: string) {
  const res = await query<LigneBudgetRattachement>(
    `SELECT id, code, compte_prefixe, axe_projet_id, actif
     FROM budget_lignes
     WHERE exercice_id = $1`,
    [exerciceId]
  );
  return res.rows;
}

/**
 * Pose budget_ligne_id sur les lignes encore vides.
 * Ne change ni montants, ni devises, ni comptes, ni libellés.
 */
export async function rattacherEcrituresSansLigneBudget(
  exerciceId: string
): Promise<ResultatRattachementBudget> {
  await ensureSycebnlSchema();
  const lignesBudget = await lignesBudgetExercice(exerciceId);
  const pieces = await query<{
    id: string;
    numero: number;
    piece: string | null;
    libelle: string;
    journal: string;
    comptes: string[];
    projets: Array<string | null>;
    deja: string | null;
    vides: string;
  }>(
    `SELECT e.id, e.numero, e.piece, e.libelle, j.code AS journal,
            array_agg(c.numero ORDER BY c.numero) AS comptes,
            array_agg(DISTINCT l.axe_projet_id::text) AS projets,
            MAX(l.budget_ligne_id::text) AS deja,
            COUNT(*) FILTER (WHERE l.budget_ligne_id IS NULL)::text AS vides
     FROM ecritures e
     JOIN journaux j ON j.id = e.journal_id
     JOIN lignes_ecriture l ON l.ecriture_id = e.id
     JOIN comptes c ON c.id = l.compte_id
     WHERE e.exercice_id = $1
     GROUP BY e.id, e.numero, e.piece, e.libelle, j.code
     ORDER BY e.date_ecriture, e.numero`,
    [exerciceId]
  );

  let rattachees = 0;
  let dejaRattachees = 0;
  const nonRattachees: PieceNonRattachee[] = [];

  for (const piece of pieces.rows) {
    const projets = (piece.projets || []).filter((p) => p && p !== "null");
    const projetId = projets.length === 1 ? projets[0] : null;
    if (Number(piece.vides || 0) === 0 && piece.deja) {
      dejaRattachees += 1;
      continue;
    }
    const choix = choisirLigneBudgetPourPiece({
      projetId,
      comptes: piece.comptes || [],
      lignesBudget,
    });
    if (!choix.ok) {
      nonRattachees.push({
        ecritureId: piece.id,
        numero: piece.numero,
        piece: piece.piece,
        libelle: piece.libelle,
        journal: piece.journal,
        comptes: piece.comptes || [],
        projet: projetId,
        raison:
          projets.length > 1
            ? "La pièce porte plusieurs projets."
            : choix.raison,
      });
      continue;
    }
    await query(
      `UPDATE lignes_ecriture
       SET budget_ligne_id = $2
       WHERE ecriture_id = $1 AND budget_ligne_id IS NULL`,
      [piece.id, choix.ligneId]
    );
    rattachees += 1;
  }

  await rattacherBrouillardSansLigne(exerciceId, lignesBudget);
  return { rattachees, dejaRattachees, nonRattachees };
}

async function rattacherBrouillardSansLigne(
  exerciceId: string,
  lignesBudget: LigneBudgetRattachement[]
) {
  const brouillons = await query<{
    id: string;
    axe_projet_id: string | null;
    lignes: Array<{ compteId?: string; compteNumero?: string }>;
  }>(
    `SELECT id, axe_projet_id::text, lignes
     FROM brouillard_ecritures
     WHERE budget_ligne_id IS NULL
       AND statut IN ('brouillon', 'en_cours')`
  );
  if (!brouillons.rows.length) return;
  const comptes = await query<{ id: string; numero: string }>(
    `SELECT id::text, numero FROM comptes`
  );
  const numeros = new Map(comptes.rows.map((c) => [c.id, c.numero]));
  for (const row of brouillons.rows) {
    const comptesPiece = (Array.isArray(row.lignes) ? row.lignes : []).map(
      (l) => String(l.compteNumero || numeros.get(String(l.compteId || "")) || "")
    );
    const choix = choisirLigneBudgetPourPiece({
      projetId: row.axe_projet_id,
      comptes: comptesPiece,
      lignesBudget,
    });
    if (!choix.ok) continue;
    await query(
      `UPDATE brouillard_ecritures
       SET budget_ligne_id = $2
       WHERE id = $1 AND budget_ligne_id IS NULL`,
      [row.id, choix.ligneId]
    );
  }
}

