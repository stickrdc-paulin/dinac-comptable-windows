/**
 * Ouvrir l’exercice suivant dans un livre ne ferme pas l’autre livre.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const racine = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const nomBase = "dinac_cloture_livres";
const jeton = randomBytes(24).toString("hex");

function urlAdmin() {
  if (process.env.DINAC_TEST_PG_ADMIN) return process.env.DINAC_TEST_PG_ADMIN;
  return "postgresql://dinac:dinac_local@127.0.0.1:5432/postgres";
}

function urlBase() {
  const admin = new URL(urlAdmin());
  admin.pathname = `/${nomBase}`;
  return admin.toString();
}

function hashJeton(valeur) {
  return createHash("sha256").update(valeur).digest("hex");
}

async function appliquerSchema(client) {
  await client.query(fs.readFileSync(path.join(racine, "sql", "schema.sql"), "utf8"));
  const fichiers = fs
    .readdirSync(path.join(racine, "sql", "patches"))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const fichier of fichiers) {
    await client.query(
      fs.readFileSync(path.join(racine, "sql", "patches", fichier), "utf8")
    );
  }
}

async function insererPiece(client, opts) {
  const ecriture = await client.query(
    `INSERT INTO ecritures (
       exercice_id, journal_id, numero, date_ecriture, piece, libelle, validee, cree_par, livre
     ) VALUES ($1, $2, 1, '2026-06-15', $3, $4, TRUE, $5, $6)
     RETURNING id`,
    [opts.exerciceId, opts.journalId, opts.piece, opts.libelle, opts.utilisateurId, opts.livre]
  );
  await client.query(
    `INSERT INTO lignes_ecriture (ecriture_id, compte_id, debit, credit, devise, livre, axe_projet_id)
     VALUES ($1, $2, 1000, 0, 'USD', $3, $5), ($1, $4, 0, 1000, 'USD', $3, $5)`,
    [ecriture.rows[0].id, opts.debitId, opts.livre, opts.creditId, opts.projetId || null]
  );
}

test("ouvrir l’exercice suivant dans un livre laisse l’autre livre ouvert", async () => {
  const admin = new pg.Client({ connectionString: urlAdmin() });
  await admin.connect();
  try {
    await admin.query(
      `SELECT pg_terminate_backend(pid)
       FROM pg_stat_activity
       WHERE datname = $1 AND pid <> pg_backend_pid()`,
      [nomBase]
    );
    await admin.query(`DROP DATABASE IF EXISTS ${nomBase}`);
    await admin.query(`CREATE DATABASE ${nomBase}`);
  } finally {
    await admin.end();
  }

  const url = urlBase();
  process.env.DATABASE_URL = url;
  process.env.DINAC_TEST_BEARER = jeton;

  const prepare = new pg.Client({ connectionString: url });
  await prepare.connect();
  let utilisateurId;
  try {
    await appliquerSchema(prepare);
    await prepare.query(`SELECT set_config('dinac.rls_bypass', 'on', false)`);

    const user = await prepare.query(
      `INSERT INTO utilisateurs (login, nom_complet, role)
       VALUES ('admin-cloture-livres', 'Admin essai livres', 'administrateur')
       RETURNING id::text AS id`
    );
    utilisateurId = user.rows[0].id;
    await prepare.query(
      `INSERT INTO sessions (utilisateur_id, jeton, expire_le, client_categorie)
       VALUES ($1, $2, NOW() + INTERVAL '1 day', 'web')`,
      [utilisateurId, hashJeton(jeton)]
    );
    await prepare.query(
      `INSERT INTO exercices (code, libelle, date_debut, date_fin, cloture)
       VALUES ('2026', 'Exercice 2026', '2026-01-01', '2026-12-31', FALSE)
       ON CONFLICT (code) DO NOTHING`
    );
  } finally {
    await prepare.end();
  }

  const { ensureSycebnlSchema } = await import("./ensure-sycebnl-schema.ts");
  await ensureSycebnlSchema();
  const sessionInit = new pg.Client({ connectionString: url });
  await sessionInit.connect();
  try {
    await sessionInit.query(`UPDATE sessions SET livre = 'exercice' WHERE jeton = $1`, [
      hashJeton(jeton),
    ]);
  } finally {
    await sessionInit.end();
  }

  const prep = new pg.Client({ connectionString: url });
  await prep.connect();
  try {
    await prep.query(`SELECT set_config('dinac.rls_bypass', 'on', false)`);
    await prep.query(
      `INSERT INTO projet_bailleurs (axe_projet_id, axe_bailleur_id)
       SELECT p.id, b.id
       FROM axes_analytiques p
       JOIN axes_analytiques b ON b.code = 'BAIL-DINAC' AND b.type_axe = 'bailleur'
       WHERE p.code = 'PRJ-DN03' AND p.type_axe = 'projet'
       ON CONFLICT DO NOTHING`
    );
    const exercice = await prep.query(
      `SELECT id::text AS id FROM exercices WHERE code = '2026'`
    );
    await prep.query(
      `INSERT INTO journaux (code, libelle, type_journal)
       VALUES ('BQ', 'Banque', 'BANQUE')
       ON CONFLICT (code) DO NOTHING`
    );
    const journal = await prep.query(`SELECT id::text AS id FROM journaux WHERE code = 'BQ'`);
    const debit = await prep.query(
      `SELECT id::text AS id FROM comptes
       WHERE classe = 5 AND autorise_saisie = TRUE AND actif = TRUE
       ORDER BY numero LIMIT 1`
    );
    const credit = await prep.query(
      `SELECT id::text AS id FROM comptes
       WHERE numero IN ('162000', '101000') AND actif = TRUE
       ORDER BY CASE WHEN numero = '162000' THEN 0 ELSE 1 END
       LIMIT 1`
    );
    assert.ok(exercice.rows[0]?.id);
    assert.ok(journal.rows[0]?.id);
    assert.ok(debit.rows[0]?.id);
    assert.ok(credit.rows[0]?.id);
    await insererPiece(prep, {
      exerciceId: exercice.rows[0].id,
      journalId: journal.rows[0].id,
      debitId: debit.rows[0].id,
      creditId: credit.rows[0].id,
      utilisateurId,
      livre: "exercice",
      piece: "EX-2026",
      libelle: "Solde livre exercice",
    });
    const projetReel = await prep.query(
      `INSERT INTO axes_analytiques (code, libelle, type_axe, livre, actif)
       VALUES ('PRJ-REEL-TEST', 'Projet livre réel', 'projet', 'reel', TRUE)
       RETURNING id::text AS id`
    );
    await prep.query(
      `INSERT INTO projet_bailleurs (axe_projet_id, axe_bailleur_id)
       SELECT $1::uuid, b.id
       FROM axes_analytiques b
       WHERE b.code = 'BAIL-DINAC' AND b.type_axe = 'bailleur'
       ON CONFLICT DO NOTHING`,
      [projetReel.rows[0].id]
    );
    await insererPiece(prep, {
      exerciceId: exercice.rows[0].id,
      journalId: journal.rows[0].id,
      debitId: debit.rows[0].id,
      creditId: credit.rows[0].id,
      utilisateurId,
      livre: "reel",
      piece: "RE-2026",
      libelle: "Solde livre réel",
      projetId: projetReel.rows[0].id,
    });
    await prep.query(
      `UPDATE exercice_livres
       SET journaux_clotures = TRUE
       WHERE exercice_id = $1`,
      [exercice.rows[0].id]
    );
  } finally {
    await prep.end();
  }

  const { ouvrirExerciceSuivantAvecReports, lireEtatClotureExercice } = await import(
    "./cloture-exercice-db.ts"
  );

  const ouvertExercice = await ouvrirExerciceSuivantAvecReports({
    utilisateurId,
    confirmation: "ouvrir l’exercice 2027 avec les reports",
    exerciceCode: "2026",
  });
  assert.equal(ouvertExercice.exerciceSuivant.code, "2027");

  const lecture = new pg.Client({ connectionString: url });
  await lecture.connect();
  let clotureReel;
  let clotureExercice;
  try {
    await lecture.query(`SELECT set_config('dinac.rls_bypass', 'on', false)`);
    const flags = await lecture.query(
      `SELECT el.livre, el.cloture
       FROM exercice_livres el
       JOIN exercices e ON e.id = el.exercice_id
       WHERE e.code = '2027'
       ORDER BY el.livre`
    );
    clotureExercice = flags.rows.find((r) => r.livre === "exercice")?.cloture;
    clotureReel = flags.rows.find((r) => r.livre === "reel")?.cloture;
  } finally {
    await lecture.end();
  }
  assert.equal(clotureExercice, false);
  assert.equal(clotureReel, false);

  const session = new pg.Client({ connectionString: url });
  await session.connect();
  try {
    await session.query(`UPDATE sessions SET livre = 'reel' WHERE jeton = $1`, [
      hashJeton(jeton),
    ]);
  } finally {
    await session.end();
  }

  const { livreAls } = await import("./livres-contexte.ts");
  const etatReel = await livreAls.run({ bypass: false, livre: "reel" }, () =>
    lireEtatClotureExercice("2026")
  );
  assert.equal(etatReel.exerciceSuivant?.existe, true);
  assert.equal(etatReel.exerciceSuivant?.cloture, false);

  const ouvertReel = await livreAls.run({ bypass: false, livre: "reel" }, () =>
    ouvrirExerciceSuivantAvecReports({
      utilisateurId,
      confirmation: "reporter à-nouveau 2026 vers 2027",
      exerciceCode: "2026",
    })
  );
  assert.equal(ouvertReel.exerciceSuivant.code, "2027");
});
