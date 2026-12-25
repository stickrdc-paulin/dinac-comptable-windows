import { query, withAdvisoryLock, withTransaction } from "./db";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";
import { assurerComptesOfficielsRemplacement } from "./sycebnl-plan-ensure";
import { runWithLivreBypass } from "./livres-contexte";
import { createEcritureEquilibree } from "./accounting";
import { CANAL_JOURNAL } from "./canal-journal";
import { AXE_PROJET_SEED_CODE } from "./axes-constants";
import { getTauxAchatUsd } from "./taux-change";
import {
  COMPTE_GAIN_CHANGE,
  COMPTE_PERTE_CHANGE,
  COMPTE_POSITION_CDF,
  COMPTE_RESULTAT_PROJET,
  COMPTE_RESULTAT_REPLI,
  JOURNAL_REEVALUATION,
  JOURNAL_REPORTS,
  construireAssistantReports,
  construireReevaluationDevises,
  datesExerciceSuivant,
  journauxPourCloture,
  lignesEcritureReevaluation,
  messageConfirmationReevaluation,
  messageConfirmationReports,
  pieceReevaluation,
  type EtatClotureExercice,
  type SoldeCompteDevise,
} from "./cloture-exercice";

export type { EtatClotureExercice };

/** Livre de la session. Les lectures de clôture le filtrent même si la RLS est contournée. */
const LIVRE_COURANT = `NULLIF(current_setting('dinac.livre', true), '')`;

async function soldesExercice(exerciceId: string): Promise<SoldeCompteDevise[]> {
  const res = await query<{
    compte_id: string;
    numero: string;
    libelle: string;
    classe: number;
    type_compte: string;
    devise: string;
    debit: string;
    credit: string;
    tiers_id: string | null;
    axe_projet_id: string | null;
    projet_code: string | null;
    projet_libelle: string | null;
    contrevaleur_cdf: string;
  }>(
    `SELECT
       c.id AS compte_id,
       c.numero,
       c.libelle,
       c.classe,
       c.type_compte,
       COALESCE(NULLIF(l.devise, ''), COALESCE(c.devise, 'CDF'), 'CDF') AS devise,
       COALESCE(SUM(l.debit), 0)::text AS debit,
       COALESCE(SUM(l.credit), 0)::text AS credit,
       COALESCE(SUM(
         (l.debit - l.credit) * COALESCE(NULLIF(l.taux_cdf, 0), 1)
       ), 0)::text AS contrevaleur_cdf,
       l.tiers_id,
       l.axe_projet_id,
       a.code AS projet_code,
       a.libelle AS projet_libelle
     FROM lignes_ecriture l
     JOIN ecritures e ON e.id = l.ecriture_id
     JOIN comptes c ON c.id = l.compte_id
     LEFT JOIN axes_analytiques a ON a.id = l.axe_projet_id
     WHERE e.exercice_id = $1
       AND e.livre = ${LIVRE_COURANT}
       AND l.livre = ${LIVRE_COURANT}
       AND c.actif = TRUE
     GROUP BY c.id, c.numero, c.libelle, c.classe, c.type_compte,
              COALESCE(NULLIF(l.devise, ''), COALESCE(c.devise, 'CDF'), 'CDF'),
              l.tiers_id, l.axe_projet_id, a.code, a.libelle
     ORDER BY c.numero`,
    [exerciceId]
  );
  return res.rows.map((r) => ({
    compteId: r.compte_id,
    numero: r.numero,
    libelle: r.libelle,
    classe: Number(r.classe),
    typeCompte: r.type_compte,
    devise: r.devise,
    debit: Number(r.debit || 0),
    credit: Number(r.credit || 0),
    tiersId: r.tiers_id,
    axeProjetId: r.axe_projet_id,
    projetCode: r.projet_code,
    projetLibelle: r.projet_libelle,
    contrevaleurCdf: Number(r.contrevaleur_cdf || 0),
  }));
}

async function compteResultatPlan() {
  const res = await query<{ id: string; numero: string; libelle: string }>(
    `SELECT id, numero, libelle FROM comptes
     WHERE numero IN ($1, $2) AND actif = TRUE
     ORDER BY CASE WHEN numero = $1 THEN 0 ELSE 1 END
     LIMIT 1`,
    [COMPTE_RESULTAT_PROJET, COMPTE_RESULTAT_REPLI]
  );
  return res.rows[0] || null;
}

export async function lireEtatClotureExercice(
  code?: string | null
): Promise<EtatClotureExercice> {
  await ensureSycebnlSchema();
  const voulu = String(code || "").trim();
  const ex = await query<{
    id: string;
    code: string;
    libelle: string;
    date_debut: string;
    date_fin: string;
    cloture: boolean;
    journaux_clotures: boolean;
    journaux_clotures_le: string | null;
  }>(
    voulu
      ? `SELECT id, code, libelle, date_debut::text, date_fin::text, cloture,
                COALESCE(journaux_clotures, FALSE) AS journaux_clotures,
                journaux_clotures_le::text
         FROM exercices_livre
         WHERE code = $1
         LIMIT 1`
      : `SELECT id, code, libelle, date_debut::text, date_fin::text, cloture,
                COALESCE(journaux_clotures, FALSE) AS journaux_clotures,
                journaux_clotures_le::text
         FROM exercices_livre
         WHERE cloture = FALSE
         ORDER BY date_debut ASC
         LIMIT 1`,
    voulu ? [voulu] : []
  );
  const row = ex.rows[0];
  if (!row) {
    return {
      exercice: null,
      journaux: [],
      assistant: null,
      reevaluation: null,
      exerciceSuivant: null,
      controles: null,
    };
  }

  const journaux = await query<{
    id: string;
    code: string;
    libelle: string;
    pieces: string;
  }>(
    `SELECT j.id, j.code, j.libelle,
            COUNT(e.id)::text AS pieces
     FROM journaux j
     LEFT JOIN ecritures e
       ON e.journal_id = j.id AND e.exercice_id = $1
      AND e.livre = ${LIVRE_COURANT}
     GROUP BY j.id, j.code, j.libelle
     ORDER BY j.code`,
    [row.id]
  );

  const [soldes, compteResultat, tauxAchatUsd, dejaReeval] = await Promise.all([
    soldesExercice(row.id),
    compteResultatPlan(),
    getTauxAchatUsd(row.date_fin),
    query<{ id: string }>(
      `SELECT e.id
       FROM ecritures e
       WHERE e.exercice_id = $1 AND e.piece = $2
         AND e.livre = ${LIVRE_COURANT}
       LIMIT 1`,
      [row.id, pieceReevaluation(row.code)]
    ),
  ]);
  const assistant = construireAssistantReports({ soldes, compteResultat });
  const reevaluation = construireReevaluationDevises({
    soldes,
    dateTaux: row.date_fin,
    tauxAchatUsd,
    dejaEnregistree: Boolean(dejaReeval.rows[0]),
  });
  const suivant = datesExerciceSuivant(row.date_fin);
  const deja = await query<{ id: string; cloture: boolean }>(
    `SELECT id, cloture FROM exercices_livre WHERE code = $1`,
    [suivant.code]
  );
  const reportsDeja = deja.rows[0]
    ? await query<{ n: string }>(
        `SELECT COUNT(*)::text AS n
         FROM ecritures
         WHERE exercice_id = $1
           AND piece IN ($2, $3)
           AND livre = ${LIVRE_COURANT}`,
        [
          deja.rows[0].id,
          `AN-${row.code}-USD`,
          `AN-${row.code}-CDF`,
        ]
      )
    : { rows: [{ n: "0" }] };
  const [brouillard, desequilibres, lettrageTiers] = await Promise.all([
    query<{ n: string }>(
      `SELECT COUNT(*)::text AS n
       FROM brouillard_ecritures
       WHERE statut IN ('brouillon', 'en_cours')
         AND livre = ${LIVRE_COURANT}`
    ),
    query<{
      piece: string;
      journal: string;
      date_ecriture: string;
      ecart_cdf: string;
      ecart_usd: string;
    }>(
      `SELECT COALESCE(NULLIF(e.piece, ''), e.numero::text) AS piece,
              j.code AS journal,
              e.date_ecriture::text,
              (
                COALESCE(SUM(CASE WHEN UPPER(COALESCE(NULLIF(l.devise, ''), 'CDF')) <> 'USD' THEN l.debit ELSE 0 END), 0)
                - COALESCE(SUM(CASE WHEN UPPER(COALESCE(NULLIF(l.devise, ''), 'CDF')) <> 'USD' THEN l.credit ELSE 0 END), 0)
              )::text AS ecart_cdf,
              (
                COALESCE(SUM(CASE WHEN UPPER(COALESCE(NULLIF(l.devise, ''), 'CDF')) = 'USD' THEN l.debit ELSE 0 END), 0)
                - COALESCE(SUM(CASE WHEN UPPER(COALESCE(NULLIF(l.devise, ''), 'CDF')) = 'USD' THEN l.credit ELSE 0 END), 0)
              )::text AS ecart_usd
       FROM ecritures e
       JOIN journaux j ON j.id = e.journal_id
       JOIN lignes_ecriture l ON l.ecriture_id = e.id
       WHERE e.exercice_id = $1
         AND e.livre = ${LIVRE_COURANT}
         AND l.livre = ${LIVRE_COURANT}
       GROUP BY e.id, e.piece, e.numero, j.code, e.date_ecriture
       HAVING ABS(
                COALESCE(SUM(CASE WHEN UPPER(COALESCE(NULLIF(l.devise, ''), 'CDF')) <> 'USD' THEN l.debit ELSE 0 END), 0)
                - COALESCE(SUM(CASE WHEN UPPER(COALESCE(NULLIF(l.devise, ''), 'CDF')) <> 'USD' THEN l.credit ELSE 0 END), 0)
              ) >= 0.005
           OR ABS(
                COALESCE(SUM(CASE WHEN UPPER(COALESCE(NULLIF(l.devise, ''), 'CDF')) = 'USD' THEN l.debit ELSE 0 END), 0)
                - COALESCE(SUM(CASE WHEN UPPER(COALESCE(NULLIF(l.devise, ''), 'CDF')) = 'USD' THEN l.credit ELSE 0 END), 0)
              ) >= 0.005
       ORDER BY e.date_ecriture, e.piece`,
      [row.id]
    ),
    query<{
      compte_id: string;
      numero: string;
      libelle: string;
      n: string;
    }>(
      `SELECT c.id AS compte_id, c.numero, c.libelle, COUNT(*)::text AS n
       FROM lignes_ecriture l
       JOIN comptes c ON c.id = l.compte_id
       JOIN ecritures e ON e.id = l.ecriture_id
       WHERE e.exercice_id = $1
         AND e.livre = ${LIVRE_COURANT}
         AND l.livre = ${LIVRE_COURANT}
         AND c.classe = 4
         AND COALESCE(NULLIF(BTRIM(l.lettrage), ''), '') = ''
       GROUP BY c.id, c.numero, c.libelle
       ORDER BY c.numero`,
      [row.id]
    ),
  ]);

  return {
    exercice: {
      id: row.id,
      code: row.code,
      libelle: row.libelle,
      dateDebut: row.date_debut,
      dateFin: row.date_fin,
      cloture: row.cloture,
      journauxClotures: row.journaux_clotures,
      journauxCloturesLe: row.journaux_clotures_le,
    },
    journaux: journauxPourCloture(
      journaux.rows.map((j) => ({
        id: j.id,
        code: j.code,
        libelle: j.libelle,
        pieces: Number(j.pieces || 0),
      }))
    ),
    assistant,
    reevaluation,
    exerciceSuivant: {
      ...suivant,
      existe: Boolean(deja.rows[0]),
      cloture: Boolean(deja.rows[0]?.cloture),
      reportsEnregistres: Number(reportsDeja.rows[0]?.n || 0) > 0,
    },
    controles: {
      brouillard: Number(brouillard.rows[0]?.n || 0),
      piecesNonEquilibrees: desequilibres.rows.map((p) => ({
        piece: p.piece,
        journal: p.journal,
        date: p.date_ecriture,
        ecartCdf: Number(p.ecart_cdf || 0),
        ecartUsd: Number(p.ecart_usd || 0),
      })),
      lettrageTiers: lettrageTiers.rows.map((c) => ({
        compteId: c.compte_id,
        numero: c.numero,
        libelle: c.libelle,
        mouvements: Number(c.n || 0),
      })),
    },
  };
}

export async function cloturerJournauxExercice(opts: {
  utilisateurId: string;
  confirmation: string;
  exerciceCode?: string | null;
}): Promise<EtatClotureExercice> {
  await ensureSycebnlSchema();
  const apercu = await lireEtatClotureExercice(opts.exerciceCode);
  if (!apercu.exercice) throw new Error("AUCUN_EXERCICE");
  if (apercu.exercice.cloture) throw new Error("EXERCICE_DEJA_CLOTURE");
  return withAdvisoryLock(`dinac-cloture:${apercu.exercice.id}`, async () => {
    const etat = await lireEtatClotureExercice(opts.exerciceCode || apercu.exercice?.code);
    if (!etat.exercice) throw new Error("AUCUN_EXERCICE");
    if (etat.exercice.cloture) throw new Error("EXERCICE_DEJA_CLOTURE");
    if (etat.exercice.journauxClotures) throw new Error("JOURNAUX_DEJA_CLOTURES");
    if (etat.reevaluation?.aEnregistrer) throw new Error("REEVAL_DUE");
    const attendu = `clôturer les journaux ${etat.exercice.code}`;
    if (String(opts.confirmation || "").trim() !== attendu) {
      throw new Error("CONFIRMATION_JOURNAUX");
    }
    await query(
      `UPDATE exercice_livres
       SET journaux_clotures = TRUE,
           journaux_clotures_le = NOW(),
           journaux_clotures_par = $2
       WHERE exercice_id = $1
         AND livre = NULLIF(current_setting('dinac.livre', true), '')
         AND cloture = FALSE`,
      [etat.exercice.id, opts.utilisateurId]
    );
    await query(
      `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
       VALUES ($1, 'cloture_journaux', 'exercice', $2, $3::jsonb)`,
      [
        opts.utilisateurId,
        etat.exercice.id,
        JSON.stringify({ code: etat.exercice.code }),
      ]
    );
    return lireEtatClotureExercice(etat.exercice.code);
  });
}

async function axeProjetDefaut(): Promise<string | undefined> {
  const res = await query<{ id: string }>(
    `SELECT id FROM axes_analytiques
     WHERE type_axe = 'projet' AND actif = TRUE
       AND livre = ${LIVRE_COURANT}
     ORDER BY CASE WHEN code = $1 THEN 0 ELSE 1 END, code
     LIMIT 1`,
    [AXE_PROJET_SEED_CODE]
  );
  return res.rows[0]?.id;
}

export async function ouvrirExerciceSuivantAvecReports(opts: {
  utilisateurId: string;
  confirmation: string;
  exerciceCode?: string | null;
}): Promise<{
  etat: EtatClotureExercice;
  exerciceSuivant: { id: string; code: string };
  reports: { devise: string; ecritureId: string; numero: number }[];
}> {
  await ensureSycebnlSchema();
  const apercu = await lireEtatClotureExercice(opts.exerciceCode);
  if (!apercu.exercice) throw new Error("AUCUN_EXERCICE");
  if (apercu.exercice.cloture) throw new Error("EXERCICE_DEJA_CLOTURE");
  return withAdvisoryLock(`dinac-cloture:${apercu.exercice.id}`, async () => {
  const etat = await lireEtatClotureExercice(opts.exerciceCode || apercu.exercice?.code);
  if (!etat.exercice) throw new Error("AUCUN_EXERCICE");
  if (etat.exercice.cloture) throw new Error("EXERCICE_DEJA_CLOTURE");
  if (!etat.exercice.journauxClotures) throw new Error("JOURNAUX_ENCORE_OUVERTS");
  if (!etat.assistant?.pret) throw new Error("REPORTS_NON_PRETS");
  if (!etat.exerciceSuivant) throw new Error("EXERCICE_SUIVANT_INCONNU");
  if (etat.exerciceSuivant.reportsEnregistres) throw new Error("REPORTS_DEJA_FAITS");
  if (etat.exerciceSuivant.existe && etat.exerciceSuivant.cloture) {
    throw new Error("EXERCICE_SUIVANT_CLOTURE");
  }
  const attendu = messageConfirmationReports(
    etat.exercice.code,
    etat.exerciceSuivant.code,
    etat.exerciceSuivant.existe
  );
  if (String(opts.confirmation || "").trim() !== attendu) {
    throw new Error("CONFIRMATION_OUVERTURE");
  }

  const source = etat.exercice;
  const suivant = etat.exerciceSuivant;
  const assistant = etat.assistant;
  const axe = await axeProjetDefaut();
  const suivantDejaPresent = suivant.existe;

  const cible = suivantDejaPresent
    ? await (async () => {
        const existant = await query<{ id: string }>(
          `SELECT id FROM exercices_livre WHERE code = $1`,
          [suivant.code]
        );
        if (!existant.rows[0]) throw new Error("EXERCICE_SUIVANT_INCONNU");
        await query(
          `UPDATE exercice_livres
           SET cloture = TRUE,
               reports_exercice_suivant_id = $2
           WHERE exercice_id = $1
             AND livre = NULLIF(current_setting('dinac.livre', true), '')
             AND cloture = FALSE`,
          [source.id, existant.rows[0].id]
        );
        return existant.rows[0];
      })()
    : await withTransaction(async (q) => {
        const ins = await q<{ id: string }>(
          `INSERT INTO exercices (code, libelle, date_debut, date_fin, cloture)
           VALUES ($1, $2, $3::date, $4::date, FALSE)
           RETURNING id`,
          [suivant.code, suivant.libelle, suivant.dateDebut, suivant.dateFin]
        );
        await q(
          `UPDATE exercice_livres
           SET cloture = TRUE,
               reports_exercice_suivant_id = $2
           WHERE exercice_id = $1
             AND livre = NULLIF(current_setting('dinac.livre', true), '')`,
          [source.id, ins.rows[0].id]
        );
        await q(
          `UPDATE exercice_livres
           SET cloture = TRUE
           WHERE exercice_id = $1
             AND livre = NULLIF(current_setting('dinac.livre', true), '')`,
          [ins.rows[0].id]
        );
        return ins.rows[0];
      });

  await query("SELECT pg_advisory_xact_lock(hashtext($1))", [
    `dinac-cloture:${cible.id}`,
  ]);

  const reports: { devise: string; ecritureId: string; numero: number }[] = [];
  try {
    for (const piece of assistant.pieces) {
      const posted = await createEcritureEquilibree({
        canal: CANAL_JOURNAL,
        journalCode: JOURNAL_REPORTS,
        dateEcriture: suivant.dateDebut,
        piece: `AN-${source.code}-${piece.devise}`,
        libelle: `Reports à-nouveaux ${source.code} → ${suivant.code} (${piece.devise})`,
        utilisateurId: opts.utilisateurId,
        axeProjetId:
          piece.lignes.find((l) => l.axeProjetId)?.axeProjetId || axe,
        pieceJustifieeAbsence: true,
        motifAbsencePiece:
          "Reports à-nouveaux de clôture d’exercice — soldes natifs, sans conversion",
        skipAutoNeutralisation: true,
        reportsAnouveau: true,
        horsBudget: true,
        exerciceId: cible.id,
        lignes: piece.lignes.map((l) => ({
          compteId: l.compteId,
          libelle: l.libelle,
          debit: l.debit,
          credit: l.credit,
          devise: l.devise,
          tiersId: l.tiersId || undefined,
          axeProjetId: l.axeProjetId || undefined,
        })),
      });
      reports.push({
        devise: piece.devise,
        ecritureId: posted.id,
        numero: posted.numero,
      });
    }
    await query(
      `UPDATE exercice_livres
       SET cloture = FALSE
       WHERE exercice_id = $1
         AND livre = NULLIF(current_setting('dinac.livre', true), '')`,
      [cible.id]
    );
  } catch (e) {
    await query(
      `UPDATE exercice_livres
       SET cloture = FALSE, reports_exercice_suivant_id = NULL
       WHERE exercice_id = $1
         AND livre = NULLIF(current_setting('dinac.livre', true), '')`,
      [source.id]
    );
    const piecesAn = reports.map((r) => r.ecritureId);
    if (piecesAn.length > 0) {
      await query(
        `DELETE FROM lignes_ecriture
         WHERE ecriture_id = ANY($1::uuid[])
           AND livre = ${LIVRE_COURANT}`,
        [piecesAn]
      ).catch(() => undefined);
      await query(
        `DELETE FROM ecritures
         WHERE id = ANY($1::uuid[])
           AND livre = ${LIVRE_COURANT}`,
        [piecesAn]
      ).catch(() => undefined);
    }
    if (!suivantDejaPresent) {
      await query(
        `DELETE FROM lignes_ecriture
         WHERE livre = ${LIVRE_COURANT}
           AND ecriture_id IN (
             SELECT id FROM ecritures
             WHERE exercice_id = $1 AND livre = ${LIVRE_COURANT}
           )`,
        [cible.id]
      ).catch(() => undefined);
      await query(
        `DELETE FROM ecritures
         WHERE exercice_id = $1 AND livre = ${LIVRE_COURANT}`,
        [cible.id]
      ).catch(() => undefined);
      const autres = await runWithLivreBypass(() =>
        query<{ n: string }>(
          `SELECT COUNT(*)::text AS n
           FROM ecritures
           WHERE exercice_id = $1
             AND livre IS DISTINCT FROM NULLIF(current_setting('dinac.livre', true), '')`,
          [cible.id]
        )
      );
      if (Number(autres.rows[0]?.n || 0) === 0) {
        await query(`DELETE FROM exercices WHERE id = $1 AND code = $2`, [
          cible.id,
          suivant.code,
        ]).catch(() => undefined);
      } else {
        await query(
          `UPDATE exercice_livres
           SET cloture = FALSE
           WHERE exercice_id = $1
             AND livre = NULLIF(current_setting('dinac.livre', true), '')`,
          [cible.id]
        ).catch(() => undefined);
      }
    }
    throw e;
  }

  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
     VALUES ($1, 'ouverture_reports', 'exercice', $2, $3::jsonb)`,
    [
      opts.utilisateurId,
      cible.id,
      JSON.stringify({
        source: source.code,
        suivant: suivant.code,
        reports,
        suivantDejaPresent,
      }),
    ]
  );

  return {
    etat: await lireEtatClotureExercice(source.code),
    exerciceSuivant: { id: cible.id, code: suivant.code },
    reports,
  };
  });
}

async function comptesReevaluation() {
  const res = await query<{ id: string; numero: string }>(
    `SELECT id, numero FROM comptes
     WHERE numero IN ($1, $2, $3) AND actif = TRUE`,
    [COMPTE_POSITION_CDF, "478200", COMPTE_PERTE_CHANGE, COMPTE_GAIN_CHANGE]
  );
  const byNum = new Map(res.rows.map((c) => [c.numero, c.id]));
  const position = byNum.get(COMPTE_POSITION_CDF) || byNum.get("478200");
  const perte = byNum.get(COMPTE_PERTE_CHANGE);
  const gain = byNum.get(COMPTE_GAIN_CHANGE);
  if (!position || !perte || !gain) throw new Error("COMPTES_REEVAL_MANQUANTS");
  return { position, perte, gain };
}

/**
 * Enregistre l’écart de contrevaleur en CDF.
 * Les soldes USD restent en USD. Aucune conversion.
 */
export async function enregistrerReevaluationDevises(opts: {
  utilisateurId: string;
  confirmation: string;
  exerciceCode?: string | null;
}): Promise<EtatClotureExercice> {
  await ensureSycebnlSchema();
  await assurerComptesOfficielsRemplacement();
  const apercu = await lireEtatClotureExercice(opts.exerciceCode);
  if (!apercu.exercice) throw new Error("AUCUN_EXERCICE");
  if (apercu.exercice.cloture) throw new Error("EXERCICE_DEJA_CLOTURE");
  return withAdvisoryLock(`dinac-cloture:${apercu.exercice.id}`, async () => {
    const etat = await lireEtatClotureExercice(opts.exerciceCode || apercu.exercice?.code);
    if (!etat.exercice) throw new Error("AUCUN_EXERCICE");
    if (etat.exercice.cloture) throw new Error("EXERCICE_DEJA_CLOTURE");
    if (etat.exercice.journauxClotures) throw new Error("JOURNAUX_CLOTURES");
    if (etat.reevaluation?.dejaEnregistree) throw new Error("REEVAL_DEJA_FAITE");
    if (!etat.reevaluation?.aEnregistrer) throw new Error("AUCUN_ECART_REEVAL");
    const attendu = messageConfirmationReevaluation(etat.exercice.code);
    if (String(opts.confirmation || "").trim() !== attendu) {
      throw new Error("CONFIRMATION_REEVAL");
    }

    const comptes = await comptesReevaluation();
    const lignes = lignesEcritureReevaluation({
      lignes: etat.reevaluation.lignes,
      comptePositionId: comptes.position,
      comptePerteId: comptes.perte,
      compteGainId: comptes.gain,
    });
    if (lignes.length < 2) throw new Error("AUCUN_ECART_REEVAL");
    const axe =
      lignes.find((l) => l.axeProjetId)?.axeProjetId || (await axeProjetDefaut());
    if (!axe) throw new Error("AXE_PROJET_REQUIS");

    const posted = await createEcritureEquilibree({
      canal: CANAL_JOURNAL,
      journalCode: JOURNAL_REEVALUATION,
      dateEcriture: etat.exercice.dateFin,
      piece: pieceReevaluation(etat.exercice.code),
      libelle: `Réévaluation des devises ${etat.exercice.code} — contrevaleur CDF, soldes USD inchangés`,
      utilisateurId: opts.utilisateurId,
      axeProjetId: axe,
      pieceJustifieeAbsence: true,
      motifAbsencePiece:
        "Réévaluation de clôture — contrevaleur CDF seulement, sans conversion des soldes USD",
      skipAutoNeutralisation: true,
      reevaluationDevises: true,
      horsBudget: true,
      exerciceId: etat.exercice.id,
      lignes,
    });

    await query(
      `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
       VALUES ($1, 'reevaluation_devises', 'exercice', $2, $3::jsonb)`,
      [
        opts.utilisateurId,
        etat.exercice.id,
        JSON.stringify({
          code: etat.exercice.code,
          ecritureId: posted.id,
          numero: posted.numero,
          totalEcartCdf: etat.reevaluation.totalEcartCdf,
        }),
      ]
    );

    return lireEtatClotureExercice(etat.exercice.code);
  });
}
