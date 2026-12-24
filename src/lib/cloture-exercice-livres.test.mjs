/**
 * Ouvrir l’exercice suivant dans un livre ne ferme pas l’autre livre.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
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

const roleSansRls = "dinac_cloture_su";
const motDePasseSansRls = "dinac_cloture_su";

function urlSansRls() {
  const url = new URL(urlBase());
  url.username = roleSansRls;
  url.password = motDePasseSansRls;
  return url.toString();
}

async function roleContourneRls(connectionString) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    const info = await client.query(
      `SELECT rolsuper OR rolbypassrls AS contourne
       FROM pg_roles WHERE rolname = current_user`
    );
    return Boolean(info.rows[0]?.contourne);
  } finally {
    await client.end();
  }
}

function assurerRoleSansRls() {
  const sql = `
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${roleSansRls}') THEN
        CREATE ROLE ${roleSansRls} LOGIN SUPERUSER PASSWORD '${motDePasseSansRls}';
      ELSE
        ALTER ROLE ${roleSansRls} WITH LOGIN SUPERUSER PASSWORD '${motDePasseSansRls}';
      END IF;
    END $$;`;
  const cree = spawnSync(
    "sudo",
    ["-u", "postgres", "psql", "-v", "ON_ERROR_STOP=1", "-c", sql],
    { encoding: "utf8" }
  );
  if (cree.status !== 0) {
    throw new Error(
      `Rôle superutilisateur du test indisponible : ${cree.stderr || cree.stdout || cree.error}`
    );
  }
}

async function piecesAn(client, livre) {
  const res = await client.query(
    `SELECT e.livre, e.piece
     FROM ecritures e
     JOIN exercices x ON x.id = e.exercice_id
     WHERE x.code = '2027'
       AND e.piece IN ('AN-2026-USD', 'AN-2026-CDF')
       AND ($1::text IS NULL OR e.livre = $1)
     ORDER BY e.livre, e.piece`,
    [livre]
  );
  return res.rows;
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

  let url = urlBase();
  if (!(await roleContourneRls(url))) {
    assurerRoleSansRls();
    url = urlSansRls();
  }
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
      `SELECT id::text AS id FROM exercices WHERE code = '2026' AND livre = 'exercice'`
    );
    const exerciceReel = await prep.query(
      `SELECT id::text AS id FROM exercices WHERE code = '2026' AND livre = 'reel'`
    );
    await prep.query(
      `INSERT INTO journaux (code, libelle, type_journal, livre)
       SELECT 'BQ', 'Banque', 'BANQUE', 'exercice'
       WHERE NOT EXISTS (
         SELECT 1 FROM journaux WHERE code = 'BQ' AND livre = 'exercice'
       )`
    );
    await prep.query(
      `INSERT INTO journaux (code, libelle, type_journal, livre)
       SELECT j.code, j.libelle, j.type_journal, 'reel'
       FROM journaux j
       WHERE j.livre = 'exercice'
         AND NOT EXISTS (
           SELECT 1 FROM journaux r WHERE r.code = j.code AND r.livre = 'reel'
         )`
    );
    await prep.query(
      `INSERT INTO comptes (
         numero, libelle, classe, type_compte, sens_solde, actif,
         referentiel, autorise_saisie, compte_systeme, devise, livre
       )
       SELECT c.numero, c.libelle, c.classe, c.type_compte, c.sens_solde, c.actif,
              c.referentiel, c.autorise_saisie, c.compte_systeme, c.devise, 'reel'
       FROM comptes c
       WHERE c.livre = 'exercice'
         AND NOT EXISTS (
           SELECT 1 FROM comptes r WHERE r.numero = c.numero AND r.livre = 'reel'
         )`
    );
    const journal = await prep.query(
      `SELECT id::text AS id FROM journaux WHERE code = 'BQ' AND livre = 'exercice'`
    );
    const debit = await prep.query(
      `SELECT id::text AS id FROM comptes
       WHERE classe = 5 AND autorise_saisie = TRUE AND actif = TRUE
         AND livre = 'exercice'
       ORDER BY numero LIMIT 1`
    );
    const credit = await prep.query(
      `SELECT id::text AS id FROM comptes
       WHERE numero IN ('162000', '101000') AND actif = TRUE AND livre = 'exercice'
       ORDER BY CASE WHEN numero = '162000' THEN 0 ELSE 1 END
       LIMIT 1`
    );
    assert.ok(exercice.rows[0]?.id);
    assert.ok(exerciceReel.rows[0]?.id);
    assert.notEqual(exercice.rows[0].id, exerciceReel.rows[0].id);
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
      `INSERT INTO axes_analytiques (code, libelle, type_axe, livre, actif)
       SELECT 'BAIL-DINAC', 'DINAC', 'bailleur', 'reel', TRUE
       WHERE NOT EXISTS (
         SELECT 1 FROM axes_analytiques
         WHERE code = 'BAIL-DINAC' AND livre = 'reel'
       )`
    );
    await prep.query(
      `INSERT INTO projet_bailleurs (axe_projet_id, axe_bailleur_id)
       SELECT $1::uuid, b.id
       FROM axes_analytiques b
       WHERE b.code = 'BAIL-DINAC' AND b.type_axe = 'bailleur' AND b.livre = 'reel'
       ON CONFLICT DO NOTHING`,
      [projetReel.rows[0].id]
    );
    const journalReel = await prep.query(
      `SELECT id::text AS id FROM journaux WHERE code = 'BQ' AND livre = 'reel'`
    );
    const debitReel = await prep.query(
      `SELECT id::text AS id FROM comptes
       WHERE numero = (SELECT numero FROM comptes WHERE id = $1)
         AND livre = 'reel'`,
      [debit.rows[0].id]
    );
    const creditReel = await prep.query(
      `SELECT id::text AS id FROM comptes
       WHERE numero = (SELECT numero FROM comptes WHERE id = $1)
         AND livre = 'reel'`,
      [credit.rows[0].id]
    );
    assert.ok(journalReel.rows[0]?.id);
    assert.ok(debitReel.rows[0]?.id);
    assert.ok(creditReel.rows[0]?.id);
    await insererPiece(prep, {
      exerciceId: exerciceReel.rows[0].id,
      journalId: journalReel.rows[0].id,
      debitId: debitReel.rows[0].id,
      creditId: creditReel.rows[0].id,
      utilisateurId,
      livre: "reel",
      piece: "RE-2026",
      libelle: "Solde livre réel",
      projetId: projetReel.rows[0].id,
    });
    await prep.query(
      `UPDATE exercice_livres
       SET journaux_clotures = TRUE
       WHERE exercice_id IN ($1, $2)`,
      [exercice.rows[0].id, exerciceReel.rows[0].id]
    );
  } finally {
    await prep.end();
  }

  const { ouvrirExerciceSuivantAvecReports, lireEtatClotureExercice } = await import(
    "./cloture-exercice-db.ts"
  );

  assert.equal(await roleContourneRls(url), true);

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
  let reportsExerciceApresOuverture;
  let reportsReelAvantOuverture;
  try {
    await lecture.query(`SELECT set_config('dinac.rls_bypass', 'on', false)`);
    const flags = await lecture.query(
      `SELECT e.livre, el.cloture
       FROM exercice_livres el
       JOIN exercices e ON e.id = el.exercice_id
       WHERE e.code = '2027'
       ORDER BY e.livre`
    );
    clotureExercice = flags.rows.find((r) => r.livre === "exercice")?.cloture;
    clotureReel = flags.rows.find((r) => r.livre === "reel")?.cloture;
    const reelEncoreOuvert = await lecture.query(
      `SELECT cloture FROM exercices WHERE code = '2026' AND livre = 'reel'`
    );
    assert.equal(reelEncoreOuvert.rows[0]?.cloture, false);
    reportsExerciceApresOuverture = await piecesAn(lecture, "exercice");
    reportsReelAvantOuverture = await piecesAn(lecture, "reel");
    const visiblesSansFiltre = await piecesAn(lecture, null);
    assert.ok(
      visiblesSansFiltre.some(
        (r) => r.livre === "exercice" && r.piece === "AN-2026-USD"
      )
    );
  } finally {
    await lecture.end();
  }
  assert.equal(clotureExercice, false);
  assert.equal(clotureReel, undefined);
  assert.ok(
    reportsExerciceApresOuverture.some((r) => r.piece === "AN-2026-USD")
  );
  assert.deepEqual(reportsReelAvantOuverture, []);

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
  const etatReel = await livreAls.run(
    { bypass: false, livre: "reel", declare: true },
    () => lireEtatClotureExercice("2026")
  );
  assert.equal(etatReel.exercice?.code, "2026");
  assert.equal(etatReel.exerciceSuivant?.existe, false);

  const ouvertReel = await livreAls.run(
    { bypass: false, livre: "reel", declare: true },
    () =>
      ouvrirExerciceSuivantAvecReports({
        utilisateurId,
        confirmation: "ouvrir l’exercice 2027 avec les reports",
        exerciceCode: "2026",
      })
  );
  assert.equal(ouvertReel.exerciceSuivant.code, "2027");

  const apres = new pg.Client({ connectionString: url });
  await apres.connect();
  try {
    await apres.query(`SELECT set_config('dinac.rls_bypass', 'on', false)`);
    const reportsExercice = await piecesAn(apres, "exercice");
    const reportsReel = await piecesAn(apres, "reel");
    assert.ok(reportsExercice.some((r) => r.piece === "AN-2026-USD"));
    assert.ok(reportsReel.some((r) => r.piece === "AN-2026-USD"));
    assert.equal(
      reportsExercice.every((r) => r.livre === "exercice"),
      true
    );
    assert.equal(
      reportsReel.every((r) => r.livre === "reel"),
      true
    );
  } finally {
    await apres.end();
  }
});
