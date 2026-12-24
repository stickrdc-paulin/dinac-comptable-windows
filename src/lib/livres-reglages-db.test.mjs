/**
 * Chaque jumeau a ses réglages. Une modification d’exercice est invisible en réel,
 * et l’inverse. Les exercices se closent et s’ouvrent séparément.
 * Un compte démo n’écrit pas dans le réel. Les sessions démo n’ont pas de limite.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const racine = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const nomBase = "dinac_livres_reglages";
const roleApp = "dinac_livres_reg";
const motDePasseApp = "dinac_livres_reg";

function urlAdmin() {
  if (process.env.DINAC_TEST_PG_ADMIN) return process.env.DINAC_TEST_PG_ADMIN;
  return "postgresql://dinac:dinac_local@127.0.0.1:5432/postgres";
}

function urlBase() {
  const admin = new URL(urlAdmin());
  admin.pathname = `/${nomBase}`;
  return admin.toString();
}

function urlApp() {
  const url = new URL(urlBase());
  url.username = roleApp;
  url.password = motDePasseApp;
  return url.toString();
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

async function compter(client, sql, params = []) {
  const res = await client.query(sql, params);
  return Number(res.rows[0].n);
}

async function poserLivre(client, livre, parametrageReel) {
  await client.query(`SELECT set_config('dinac.rls_bypass', 'off', false)`);
  await client.query(`SELECT set_config('dinac.livre_declare', 'on', false)`);
  await client.query(`SELECT set_config('dinac.livre', $1, false)`, [livre]);
  await client.query(`SELECT set_config('dinac.parametrage_reel', $1, false)`, [
    parametrageReel ? "on" : "off",
  ]);
}

test("les réglages d’un jumeau ne changent pas l’autre, et le réel part vierge", async () => {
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
    await admin.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${roleApp}') THEN
          CREATE ROLE ${roleApp} LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '${motDePasseApp}';
        ELSE
          ALTER ROLE ${roleApp} WITH LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '${motDePasseApp}';
        END IF;
      END $$;
    `);
  } finally {
    await admin.end();
  }

  const prepare = new pg.Client({ connectionString: urlBase() });
  await prepare.connect();
  try {
    await appliquerSchema(prepare);
    const { LIVRES_SCHEMA_SQL } = await import("./livres-schema.ts");
    await prepare.query(`SELECT set_config('dinac.rls_bypass', 'on', false)`);
    await prepare.query(LIVRES_SCHEMA_SQL);
    await prepare.query(
      `INSERT INTO exercices (code, libelle, date_debut, date_fin, cloture, livre)
       SELECT v.code, v.libelle, v.debut::date, v.fin::date, FALSE, 'exercice'
       FROM (VALUES
         ('2025', 'Exercice 2025', '2025-01-01', '2025-12-31'),
         ('2026', 'Exercice 2026', '2026-01-01', '2026-12-31')
       ) AS v(code, libelle, debut, fin)
       WHERE NOT EXISTS (
         SELECT 1 FROM exercices e WHERE e.code = v.code AND e.livre = 'exercice'
       )`
    );
    await prepare.query(LIVRES_SCHEMA_SQL);
    await prepare.query(
      `INSERT INTO taux_change (date_taux, devise_source, devise_cible, taux, source_info, livre)
       SELECT CURRENT_DATE, 'USD', 'CDF', 2300, 'admin|achat', 'exercice'
       WHERE NOT EXISTS (
         SELECT 1 FROM taux_change
         WHERE date_taux = CURRENT_DATE AND devise_source = 'USD'
           AND devise_cible = 'CDF' AND livre = 'exercice'
       )`
    );
    await prepare.query(
      `INSERT INTO taux_direction (date_taux, taux, source_info, livre)
       SELECT CURRENT_DATE, 2300, 'admin|direction', 'exercice'
       WHERE NOT EXISTS (
         SELECT 1 FROM taux_direction WHERE date_taux = CURRENT_DATE AND livre = 'exercice'
       )`
    );
    await prepare.query(
      `INSERT INTO rh_parametres (cle, libelle, valeur_num, devise, livre)
       SELECT 'smig_mois', 'SMIG mensuel', 150000, 'CDF', 'exercice'
       WHERE NOT EXISTS (
         SELECT 1 FROM rh_parametres WHERE cle = 'smig_mois' AND livre = 'exercice'
       )`
    );
    await prepare.query(
      `UPDATE rh_parametres SET valeur_num = 150000
       WHERE cle = 'smig_mois' AND livre = 'exercice'`
    );
    await prepare.query(
      `INSERT INTO rh_bareme (classification, echelon, libelle, salaire_base_mois, livre)
       SELECT 'A', '1', 'Cadre A1', 1170000, 'exercice'
       WHERE NOT EXISTS (
         SELECT 1 FROM rh_bareme
         WHERE classification = 'A' AND echelon = '1' AND livre = 'exercice'
       )`
    );
    await prepare.query(`GRANT CONNECT ON DATABASE ${nomBase} TO ${roleApp}`);
    await prepare.query(`GRANT USAGE ON SCHEMA public TO ${roleApp}`);
    await prepare.query(
      `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${roleApp}`
    );
    await prepare.query(
      `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${roleApp}`
    );
    await prepare.query(
      `GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO ${roleApp}`
    );
  } finally {
    await prepare.end();
  }

  const app = new pg.Client({ connectionString: urlApp() });
  await app.connect();
  try {
    const role = await app.query(
      `SELECT rolsuper OR rolbypassrls AS contourne FROM pg_roles WHERE rolname = current_user`
    );
    assert.equal(role.rows[0].contourne, false);

    await poserLivre(app, "reel", true);
    assert.equal(
      await compter(app, `SELECT COUNT(*)::int AS n FROM exercices WHERE code = '2025'`),
      0
    );
    assert.equal(
      await compter(app, `SELECT COUNT(*)::int AS n FROM taux_change`),
      0
    );
    assert.equal(
      await compter(app, `SELECT COUNT(*)::int AS n FROM taux_direction`),
      0
    );
    assert.equal(
      await compter(app, `SELECT COUNT(*)::int AS n FROM rh_parametres`),
      0
    );
    assert.equal(
      await compter(app, `SELECT COUNT(*)::int AS n FROM rh_bareme`),
      0
    );
    const exerciceReel = await app.query(
      `SELECT id, code, cloture FROM exercices WHERE cloture = FALSE`
    );
    assert.equal(exerciceReel.rows.length, 1);
    assert.equal(
      await compter(
        app,
        `SELECT COUNT(*)::int AS n FROM exercices_livre WHERE code IN ('2025', '2026') AND cloture = TRUE`
      ),
      0
    );
    const vueReel = await app.query(
      `SELECT code FROM exercices_livre ORDER BY date_debut`
    );
    assert.equal(vueReel.rows.length, 1);
    assert.notEqual(vueReel.rows[0].code, "2025");

    await poserLivre(app, "exercice", false);
    assert.equal(
      await compter(
        app,
        `SELECT COUNT(*)::int AS n FROM exercices WHERE code IN ('2025', '2026')`
      ),
      2
    );
    const tauxExerciceAvant = await app.query(
      `SELECT taux::text AS taux FROM taux_change
       WHERE devise_source = 'USD' AND devise_cible = 'CDF'
       ORDER BY date_taux DESC LIMIT 1`
    );
    assert.equal(Number(tauxExerciceAvant.rows[0].taux), 2300);

    await app.query(
      `UPDATE taux_change SET taux = 2400
       WHERE devise_source = 'USD' AND devise_cible = 'CDF'`
    );
    await app.query(
      `UPDATE rh_parametres SET valeur_num = 160000 WHERE cle = 'smig_mois'`
    );
    await app.query(
      `UPDATE rh_bareme SET salaire_base_mois = 1200000
       WHERE classification = 'A' AND echelon = '1'`
    );
    await app.query(
      `UPDATE exercices SET cloture = TRUE WHERE code = '2025'`
    );
    await app.query(
      `UPDATE exercice_livres SET cloture = TRUE
       WHERE exercice_id IN (SELECT id FROM exercices WHERE code = '2025')`
    );

    await poserLivre(app, "reel", true);
    assert.equal(
      await compter(app, `SELECT COUNT(*)::int AS n FROM taux_change`),
      0
    );
    assert.equal(
      await compter(app, `SELECT COUNT(*)::int AS n FROM rh_parametres`),
      0
    );
    assert.equal(
      await compter(app, `SELECT COUNT(*)::int AS n FROM rh_bareme`),
      0
    );
    assert.equal(
      await compter(
        app,
        `SELECT COUNT(*)::int AS n FROM exercices WHERE cloture = TRUE`
      ),
      0
    );
    assert.equal(
      await compter(
        app,
        `SELECT COUNT(*)::int AS n FROM exercices_livre WHERE code = '2025'`
      ),
      0
    );

    await app.query(
      `INSERT INTO taux_change (date_taux, devise_source, devise_cible, taux, source_info)
       VALUES (CURRENT_DATE, 'USD', 'CDF', 2500, 'reel|achat')`
    );
    await app.query(
      `INSERT INTO rh_parametres (cle, libelle, valeur_num, devise)
       VALUES ('smig_mois', 'SMIG mensuel', 200000, 'CDF')`
    );
    await app.query(
      `INSERT INTO rh_bareme (classification, echelon, libelle, salaire_base_mois)
       VALUES ('A', '1', 'Cadre réel', 900000)`
    );

    await poserLivre(app, "exercice", false);
    const tauxExercice = await app.query(
      `SELECT taux::text AS taux FROM taux_change
       WHERE devise_source = 'USD' AND devise_cible = 'CDF'`
    );
    assert.equal(Number(tauxExercice.rows[0].taux), 2400);
    const smigExercice = await app.query(
      `SELECT valeur_num::text AS v FROM rh_parametres WHERE cle = 'smig_mois'`
    );
    assert.equal(Number(smigExercice.rows[0].v), 160000);
    const baremeExercice = await app.query(
      `SELECT salaire_base_mois::text AS v FROM rh_bareme
       WHERE classification = 'A' AND echelon = '1'`
    );
    assert.equal(Number(baremeExercice.rows[0].v), 1200000);
    assert.equal(
      await compter(
        app,
        `SELECT COUNT(*)::int AS n FROM exercices WHERE code = '2025' AND cloture = TRUE`
      ),
      1
    );

    await poserLivre(app, "exercice", false);
    await app.query(`SELECT set_config('dinac.livre', 'reel', false)`);
    await app.query(`SELECT set_config('dinac.parametrage_reel', 'off', false)`);
    await assert.rejects(
      () =>
        app.query(
          `INSERT INTO taux_change (date_taux, devise_source, devise_cible, taux, source_info)
           VALUES (CURRENT_DATE, 'CDF', 'USD', 2280, 'demo|interdit')`
        ),
      /LIVRE_REEL_REFUSE/
    );
  } finally {
    await app.end();
  }
});

test("un compte démo ouvre plusieurs sessions de même catégorie", async () => {
  const admin = new pg.Client({ connectionString: urlAdmin() });
  await admin.connect();
  const nom = "dinac_livres_sessions_demo";
  try {
    await admin.query(
      `SELECT pg_terminate_backend(pid)
       FROM pg_stat_activity
       WHERE datname = $1 AND pid <> pg_backend_pid()`,
      [nom]
    );
    await admin.query(`DROP DATABASE IF EXISTS ${nom}`);
    await admin.query(`CREATE DATABASE ${nom}`);
  } finally {
    await admin.end();
  }

  const url = (() => {
    const u = new URL(urlAdmin());
    u.pathname = `/${nom}`;
    return u.toString();
  })();
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await appliquerSchema(client);
    const { LIVRES_SCHEMA_SQL } = await import("./livres-schema.ts");
    await client.query(`SELECT set_config('dinac.rls_bypass', 'on', false)`);
    await client.query(LIVRES_SCHEMA_SQL);
    const demo = await client.query(
      `INSERT INTO utilisateurs (login, nom_complet, role)
       VALUES ('admin', 'Démo admin', 'administrateur')
       RETURNING id`
    );
    const reel = await client.query(
      `INSERT INTO utilisateurs (login, nom_complet, role)
       VALUES ('paulinkibando', 'Compte réel', 'administrateur')
       RETURNING id`
    );
    await client.query(
      `INSERT INTO sessions (utilisateur_id, jeton, expire_le, client_categorie, livre, livre_declare)
       VALUES
         ($1, 'demo-web-1', NOW() + INTERVAL '1 day', 'web', 'exercice', TRUE),
         ($1, 'demo-web-2', NOW() + INTERVAL '1 day', 'web', 'exercice', TRUE),
         ($1, 'demo-win-1', NOW() + INTERVAL '1 day', 'windows', 'exercice', TRUE)`,
      [demo.rows[0].id]
    );
    assert.equal(
      await compter(
        client,
        `SELECT COUNT(*)::int AS n FROM sessions WHERE utilisateur_id = $1`,
        [demo.rows[0].id]
      ),
      3
    );
    await client.query(
      `INSERT INTO sessions (utilisateur_id, jeton, expire_le, client_categorie, livre, livre_declare)
       VALUES ($1, 'reel-web-1', NOW() + INTERVAL '1 day', 'web', 'reel', TRUE)`,
      [reel.rows[0].id]
    );
    const contrainte = await client.query(
      `SELECT 1 FROM pg_constraint
       WHERE conname = 'sessions_utilisateur_id_client_categorie_key'`
    );
    assert.equal(contrainte.rows.length, 0);
    const indexUnique = await client.query(
      `SELECT 1 FROM pg_class WHERE relname = 'idx_sessions_user_categorie'`
    );
    assert.equal(indexUnique.rows.length, 0);
  } finally {
    await client.end();
  }
});
