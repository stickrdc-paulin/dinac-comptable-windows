import { query } from "./db";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";
import {
  choisirLigneBudgetPourPiece,
  lignesBudgetManquantesPourPiece,
  type LigneBudgetRattachement,
  type MouvementPiece,
} from "./budget-rattachement-regles";
import { typeLigneDepuisCompte } from "./budget-saisie-regles";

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

export type LigneBudgetCreee = {
  projetId: string;
  code: string;
  libelle: string;
  comptePrefixe: string;
  montantPrevisionnel: 0;
};

export type ResultatRattachementBudget = {
  rattachees: number;
  dejaRattachees: number;
  nonRattachees: PieceNonRattachee[];
  lignesCreees: LigneBudgetCreee[];
};

type PieceSansLigne = {
  id: string;
  numero: number;
  piece: string | null;
  libelle: string;
  journal: string;
  comptes: string[];
  projets: Array<string | null>;
  mouvements: MouvementPiece[];
  deja: string | null;
  vides: string;
};

async function lignesBudgetExercice(exerciceId: string) {
  const res = await query<LigneBudgetRattachement>(
    `SELECT id, code, libelle, compte_prefixe, axe_projet_id, actif
     FROM budget_lignes
     WHERE exercice_id = $1`,
    [exerciceId]
  );
  return res.rows;
}

async function piecesExercice(exerciceId: string) {
  const pieces = await query<PieceSansLigne>(
    `SELECT e.id, e.numero, e.piece, e.libelle, j.code AS journal,
            array_agg(c.numero ORDER BY c.numero) AS comptes,
            array_agg(DISTINCT l.axe_projet_id::text) AS projets,
            json_agg(json_build_object(
              'compte', c.numero,
              'debit', l.debit,
              'credit', l.credit
            ) ORDER BY c.numero) AS mouvements,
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
  return pieces.rows;
}

function projetUnique(projets: Array<string | null>) {
  const propres = (projets || []).filter((p) => p && p !== "null");
  return propres.length === 1 ? propres[0] : null;
}

async function codeLibre(
  exerciceId: string,
  projetId: string,
  souhaite: string
) {
  const base = souhaite.toUpperCase().slice(0, 12) || "LIGNE";
  for (let i = 0; i < 20; i += 1) {
    const code = i === 0 ? base : `${base}${i}`.slice(0, 16);
    const existe = await query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM budget_lignes
       WHERE exercice_id = $1 AND axe_projet_id = $2 AND code = $3`,
      [exerciceId, projetId, code]
    );
    if (Number(existe.rows[0]?.n || 0) === 0) return code;
  }
  return `${base}${Date.now()}`.slice(0, 16);
}

/**
 * Crée, à 0,00, les lignes du budget du projet qui manquent
 * pour les comptes déjà comptabilisés. Ne touche pas aux écritures.
 */
export async function creerLignesBudgetPourPiecesSansLigne(
  exerciceId: string
): Promise<LigneBudgetCreee[]> {
  await ensureSycebnlSchema();
  const lignesBudget = await lignesBudgetExercice(exerciceId);
  const pieces = await piecesExercice(exerciceId);
  const creees: LigneBudgetCreee[] = [];
  const dejaPropose = new Set<string>();

  for (const piece of pieces) {
    if (Number(piece.vides || 0) === 0) continue;
    const projetId = projetUnique(piece.projets);
    if (!projetId) continue;
    const manquantes = lignesBudgetManquantesPourPiece({
      projetId,
      comptes: piece.comptes || [],
      lignesBudget,
    });
    for (const ligne of manquantes) {
      const cle = `${projetId}|${ligne.comptePrefixe}`;
      if (dejaPropose.has(cle)) continue;
      dejaPropose.add(cle);
      const code = await codeLibre(exerciceId, projetId, ligne.code);
      const inserted = await query<{ id: string }>(
        `INSERT INTO budget_lignes
           (exercice_id, code, libelle, compte_prefixe, montant_previsionnel,
            montant_previsionnel_usd, type_ligne, axe_projet_id)
         SELECT $1, $2, $3, $4, 0, 0, $6, $5
         WHERE NOT EXISTS (
           SELECT 1 FROM budget_lignes
           WHERE exercice_id = $1
             AND axe_projet_id = $5
             AND compte_prefixe = $4
         )
         RETURNING id`,
        [
          exerciceId,
          code,
          ligne.libelle,
          ligne.comptePrefixe,
          projetId,
          typeLigneDepuisCompte(ligne.comptePrefixe),
        ]
      );
      const id = inserted.rows[0]?.id;
      if (!id) continue;
      lignesBudget.push({
        id,
        code,
        compte_prefixe: ligne.comptePrefixe,
        axe_projet_id: projetId,
        actif: true,
      });
      creees.push({
        projetId,
        code,
        libelle: ligne.libelle,
        comptePrefixe: ligne.comptePrefixe,
        montantPrevisionnel: 0,
      });
    }
  }
  return creees;
}

/**
 * Pose budget_ligne_id sur les lignes encore vides.
 * Ne change ni montants, ni devises, ni comptes, ni libellés.
 */
export async function rattacherEcrituresSansLigneBudget(
  exerciceId: string
): Promise<ResultatRattachementBudget> {
  await ensureSycebnlSchema();
  const lignesCreees = await creerLignesBudgetPourPiecesSansLigne(exerciceId);
  const lignesBudget = await lignesBudgetExercice(exerciceId);
  const pieces = await piecesExercice(exerciceId);

  let rattachees = 0;
  let dejaRattachees = 0;
  const nonRattachees: PieceNonRattachee[] = [];

  for (const piece of pieces) {
    const projets = (piece.projets || []).filter((p) => p && p !== "null");
    const projetId = projetUnique(piece.projets);
    if (Number(piece.vides || 0) === 0 && piece.deja) {
      dejaRattachees += 1;
      continue;
    }
    const mouvements = (piece.mouvements || []).map((m) => ({
      compte: String(m.compte || ""),
      debit: Number(m.debit || 0),
      credit: Number(m.credit || 0),
    }));
    const choix = choisirLigneBudgetPourPiece({
      projetId,
      comptes: piece.comptes || [],
      lignesBudget,
      mouvements,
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
  return { rattachees, dejaRattachees, nonRattachees, lignesCreees };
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
