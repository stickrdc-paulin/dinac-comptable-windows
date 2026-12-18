/**
 * App. 8 §5 — clôture : fonds d’investissement non consommés 162 → 165 ;
 * extourne N+1 : 165 → 162.
 */

import { query } from "./db";
import { createEcritureEquilibree } from "./accounting";
import { roundMoney } from "./currency";
import {
  COMPTE_FONDS_INVEST,
  COMPTE_FONDS_NON_CONSOMMES,
} from "./sycebnl-projet";
import { ensureComptesTresorerieCles } from "./tresorerie-ops";

async function compteId(numero: string) {
  const r = await query<{ id: string }>(
    `SELECT id FROM comptes WHERE numero = $1 AND actif = TRUE LIMIT 1`,
    [numero]
  );
  return r.rows[0]?.id || null;
}

async function soldeCrediteurCompte(
  compteId: string,
  exerciceId: string
): Promise<number> {
  const r = await query<{ solde: string }>(
    `SELECT COALESCE(SUM(l.credit - l.debit), 0)::text AS solde
     FROM lignes_ecriture l
     JOIN ecritures e ON e.id = l.ecriture_id
     WHERE l.compte_id = $1 AND e.exercice_id = $2`,
    [compteId, exerciceId]
  );
  return roundMoney(Number(r.rows[0]?.solde || 0));
}

/**
 * Constate les fonds d’investissement non consommés : D 162 / C 165.
 * Montant = solde créditeur 162 (si > 0), ou montant forcé.
 */
export async function constaterFondsNonConsommes(opts: {
  utilisateurId: string;
  exerciceId?: string;
  dateEcriture?: string;
  montant?: number;
  piece?: string;
  axeProjetId?: string;
}) {
  await ensureComptesTresorerieCles(opts.utilisateurId);
  const ex = await query<{ id: string; date_fin: string; code: string }>(
    opts.exerciceId
      ? `SELECT id, date_fin::text, code FROM exercices WHERE id = $1`
      : `SELECT id, date_fin::text, code FROM exercices WHERE cloture = FALSE ORDER BY date_debut DESC LIMIT 1`,
    opts.exerciceId ? [opts.exerciceId] : []
  );
  if (!ex.rows[0]) throw new Error("AUCUN_EXERCICE");
  const investId = await compteId(COMPTE_FONDS_INVEST);
  const nonConsoId = await compteId(COMPTE_FONDS_NON_CONSOMMES);
  if (!investId || !nonConsoId) throw new Error("COMPTES_162_165_MANQUANTS");

  const solde162 = await soldeCrediteurCompte(investId, ex.rows[0].id);
  const montant =
    opts.montant != null
      ? roundMoney(Number(opts.montant))
      : Math.max(0, solde162);
  if (!(montant > 0.009)) {
    return { ok: true as const, montant: 0, message: "Rien à constater (162 = 0)." };
  }

  const dateEcriture = opts.dateEcriture || ex.rows[0].date_fin;
  const piece =
    opts.piece || `CLOTURE-162-165-${ex.rows[0].code}-${dateEcriture}`;
  const already = await query<{ id: string }>(
    `SELECT id FROM ecritures WHERE piece = $1 LIMIT 1`,
    [piece]
  );
  if (already.rows[0]) {
    return {
      ok: true as const,
      montant,
      message: "Déjà constaté (même pièce).",
      ecritureId: already.rows[0].id,
    };
  }

  const created = await createEcritureEquilibree({
    journalCode: "OD",
    dateEcriture,
    piece,
    libelle:
      "App. 8 §5 — Fonds d’investissement non consommés (162 → 165)",
    lignes: [
      { compteId: investId, debit: montant, credit: 0 },
      { compteId: nonConsoId, debit: 0, credit: montant },
    ],
    utilisateurId: opts.utilisateurId,
    axeProjetId: opts.axeProjetId,
    pieceJustifieeAbsence: true,
    motifAbsencePiece: "Clôture SYCEBNL App. 8 — fonds non consommés",
    skipAutoNeutralisation: true,
  });

  return {
    ok: true as const,
    montant,
    ecriture: created,
    message: `Constaté ${montant} sur 165000.`,
  };
}

/**
 * Extourne N+1 : D 165 / C 162.
 */
export async function extournerFondsNonConsommes(opts: {
  utilisateurId: string;
  exerciceId?: string;
  dateEcriture?: string;
  montant?: number;
  piece?: string;
  axeProjetId?: string;
}) {
  await ensureComptesTresorerieCles(opts.utilisateurId);
  const ex = await query<{ id: string; date_debut: string; code: string }>(
    opts.exerciceId
      ? `SELECT id, date_debut::text, code FROM exercices WHERE id = $1`
      : `SELECT id, date_debut::text, code FROM exercices WHERE cloture = FALSE ORDER BY date_debut DESC LIMIT 1`,
    opts.exerciceId ? [opts.exerciceId] : []
  );
  if (!ex.rows[0]) throw new Error("AUCUN_EXERCICE");
  const investId = await compteId(COMPTE_FONDS_INVEST);
  const nonConsoId = await compteId(COMPTE_FONDS_NON_CONSOMMES);
  if (!investId || !nonConsoId) throw new Error("COMPTES_162_165_MANQUANTS");

  const solde165 = await soldeCrediteurCompte(nonConsoId, ex.rows[0].id);
  const montant =
    opts.montant != null
      ? roundMoney(Number(opts.montant))
      : Math.max(0, solde165);
  if (!(montant > 0.009)) {
    return { ok: true as const, montant: 0, message: "Rien à extourner (165 = 0)." };
  }

  const dateEcriture = opts.dateEcriture || ex.rows[0].date_debut;
  const piece =
    opts.piece || `EXTOURNE-165-162-${ex.rows[0].code}-${dateEcriture}`;
  const already = await query<{ id: string }>(
    `SELECT id FROM ecritures WHERE piece = $1 LIMIT 1`,
    [piece]
  );
  if (already.rows[0]) {
    return {
      ok: true as const,
      montant,
      message: "Déjà extourné (même pièce).",
      ecritureId: already.rows[0].id,
    };
  }

  const created = await createEcritureEquilibree({
    journalCode: "OD",
    dateEcriture,
    piece,
    libelle:
      "App. 8 §5 — Extourne fonds non consommés N+1 (165 → 162)",
    lignes: [
      { compteId: nonConsoId, debit: montant, credit: 0 },
      { compteId: investId, debit: 0, credit: montant },
    ],
    utilisateurId: opts.utilisateurId,
    axeProjetId: opts.axeProjetId,
    pieceJustifieeAbsence: true,
    motifAbsencePiece: "Extourne SYCEBNL App. 8 — fonds non consommés",
    skipAutoNeutralisation: true,
  });

  return {
    ok: true as const,
    montant,
    ecriture: created,
    message: `Extourné ${montant} vers 162000.`,
  };
}
