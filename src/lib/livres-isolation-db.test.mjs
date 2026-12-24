/**
 * Le livre réel ne voit plus les listes d’exercice.
 * Le livre d’exercice reste intact. Une création réelle n’apparaît pas en exercice.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const racine = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const nomBase = "dinac_livres_isolation";
const roleApp = "dinac_livres_iso";
const motDePasseApp = "dinac_livres_iso";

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

async function compter(client, sql) {
  const res = await client.query(sql);
  return Number(res.rows[0].n);
}

test("le livre réel est vide des listes d’exercice, l’exercice reste intact", async () => {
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
      `INSERT INTO journaux (code, libelle, type_journal, livre)
       SELECT 'BQ', 'Banque', 'BANQUE', 'exercice'
       WHERE NOT EXISTS (
         SELECT 1 FROM journaux WHERE code = 'BQ' AND livre = 'exercice'
       )`
    );
    await prepare.query(
      `INSERT INTO comptes (numero, libelle, classe, type_compte, sens_solde, livre)
       SELECT '521000', 'Banque locale', 5, 'actif', 'debiteur', 'exercice'
       WHERE NOT EXISTS (
         SELECT 1 FROM comptes WHERE numero = '521000' AND livre = 'exercice'
       )`
    );
    await prepare.query(
      `INSERT INTO tiers (code, nom, type_tiers, livre)
       VALUES ('F-EX', 'Fournisseur exercice', 'fournisseur', 'exercice')`
    );
    await prepare.query(
      `INSERT INTO axes_analytiques (code, libelle, type_axe, livre)
       VALUES
         ('PRJ-EX', 'Projet exercice', 'projet', 'exercice'),
         ('FDS-UNESCO', 'Fonds UNESCO DN03', 'fonds', 'exercice'),
         ('BAIL-UNESCO', 'UNESCO', 'bailleur', 'exercice')`
    );
    await prepare.query(
      `INSERT INTO comptes_bancaires (code, libelle, livre)
       VALUES ('BQ01', 'Compte principal DINAC', 'exercice')`
    );
    await prepare.query(
      `INSERT INTO organisation_profil (
         referentiel, type_entite, regime, libelle, code_projet, bailleur_defaut, devise, livre
       ) VALUES (
         'SYCEBNL', 'projet_developpement', 'smt',
         'Projet DINAC — pilote SYCEBNL SMT', 'DN03-2026', 'UNESCO', 'CDF', 'exercice'
       )`
    );
    await prepare.query(
      `INSERT INTO rh_agents (code, nom, livre)
       VALUES ('RH-EX', 'Agent exercice', 'exercice')`
    );
    const exercice = await prepare.query(
      `SELECT id FROM exercices WHERE code = '2026' AND livre = 'exercice'`
    );
    const projet = await prepare.query(
      `SELECT id FROM axes_analytiques WHERE code = 'PRJ-EX'`
    );
    const bailleur = await prepare.query(
      `SELECT id FROM axes_analytiques WHERE code = 'BAIL-UNESCO'`
    );
    await prepare.query(
      `INSERT INTO projet_bailleur_parts (
         exercice_id, axe_projet_id, axe_bailleur_id, montant_usd, montant_cdf
       ) VALUES ($1, $2, $3, 500, 0)`,
      [exercice.rows[0].id, projet.rows[0].id, bailleur.rows[0].id]
    );
    await prepare.query(
      `INSERT INTO taux_change (date_taux, devise_source, devise_cible, taux, source_info, livre)
       SELECT CURRENT_DATE, 'USD', 'CDF', 2300, 'admin|achat', 'exercice'
       WHERE NOT EXISTS (
         SELECT 1 FROM taux_change
         WHERE date_taux = CURRENT_DATE
           AND devise_source = 'USD'
           AND devise_cible = 'CDF'
           AND livre = 'exercice'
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

    await app.query(`SELECT set_config('dinac.rls_bypass', 'off', false)`);
    await app.query(`SELECT set_config('dinac.livre_declare', 'on', false)`);
    await app.query(`SELECT set_config('dinac.parametrage_reel', 'on', false)`);

    await app.query(`SELECT set_config('dinac.livre', 'reel', false)`);
    assert.equal(await compter(app, `SELECT COUNT(*)::int AS n FROM comptes`), 0);
    assert.equal(await compter(app, `SELECT COUNT(*)::int AS n FROM tiers`), 0);
    assert.equal(await compter(app, `SELECT COUNT(*)::int AS n FROM journaux`), 0);
    assert.equal(await compter(app, `SELECT COUNT(*)::int AS n FROM rh_agents`), 0);
    assert.equal(
      await compter(app, `SELECT COUNT(*)::int AS n FROM axes_analytiques`),
      0
    );
    assert.equal(
      await compter(app, `SELECT COUNT(*)::int AS n FROM comptes_bancaires`),
      0
    );
    assert.equal(
      await compter(app, `SELECT COUNT(*)::int AS n FROM organisation_profil`),
      0
    );
    assert.equal(
      await compter(app, `SELECT COUNT(*)::int AS n FROM projet_bailleur_parts`),
      0
    );
    assert.equal(
      await compter(
        app,
        `SELECT COUNT(*)::int AS n FROM exercices WHERE code = '2025'`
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

    await app.query(`SELECT set_config('dinac.livre', 'exercice', false)`);
    assert.equal(
      await compter(
        app,
        `SELECT COUNT(*)::int AS n FROM exercices_livre WHERE code = '2025'`
      ),
      1
    );
    assert.ok((await compter(app, `SELECT COUNT(*)::int AS n FROM comptes`)) >= 1);
    assert.equal(
      await compter(app, `SELECT COUNT(*)::int AS n FROM tiers WHERE code = 'F-EX'`),
      1
    );
    assert.equal(
      await compter(
        app,
        `SELECT COUNT(*)::int AS n FROM axes_analytiques WHERE code = 'FDS-UNESCO'`
      ),
      1
    );
    assert.equal(
      await compter(
        app,
        `SELECT COUNT(*)::int AS n FROM axes_analytiques WHERE code = 'BAIL-UNESCO'`
      ),
      1
    );
    assert.equal(
      await compter(
        app,
        `SELECT COUNT(*)::int AS n FROM comptes_bancaires WHERE code = 'BQ01'`
      ),
      1
    );
    assert.equal(
      await compter(
        app,
        `SELECT COUNT(*)::int AS n FROM organisation_profil WHERE code_projet = 'DN03-2026'`
      ),
      1
    );
    assert.equal(
      await compter(app, `SELECT COUNT(*)::int AS n FROM rh_agents WHERE code = 'RH-EX'`),
      1
    );
    assert.equal(
      await compter(app, `SELECT COUNT(*)::int AS n FROM projet_bailleur_parts`),
      1
    );
    const journauxExercice = await compter(
      app,
      `SELECT COUNT(*)::int AS n FROM journaux`
    );
    assert.ok(journauxExercice >= 1);

    await app.query(`SELECT set_config('dinac.livre', 'reel', false)`);
    const compteReel = await app.query(
      `INSERT INTO comptes (numero, libelle, classe, type_compte, sens_solde)
       VALUES ('521000', 'Banque réelle', 5, 'actif', 'debiteur')
       RETURNING livre, numero`
    );
    assert.equal(compteReel.rows[0].livre, "reel");
    const fondsReel = await app.query(
      `INSERT INTO axes_analytiques (code, libelle, type_axe)
       VALUES ('FDS-REEL', 'Fonds réel', 'fonds')
       RETURNING livre, code`
    );
    assert.equal(fondsReel.rows[0].livre, "reel");
    const journalReel = await app.query(
      `INSERT INTO journaux (code, libelle, type_journal)
       VALUES ('BQ', 'Banque réelle', 'BANQUE')
       RETURNING livre`
    );
    assert.equal(journalReel.rows[0].livre, "reel");

    assert.equal(
      await compter(
        app,
        `SELECT COUNT(*)::int AS n FROM comptes WHERE numero = '521000'`
      ),
      1
    );
    assert.equal(
      await compter(
        app,
        `SELECT COUNT(*)::int AS n FROM axes_analytiques WHERE code = 'FDS-REEL'`
      ),
      1
    );
    assert.equal(
      await compter(
        app,
        `SELECT COUNT(*)::int AS n FROM axes_analytiques WHERE code = 'FDS-UNESCO'`
      ),
      0
    );

    await app.query(`SELECT set_config('dinac.livre', 'exercice', false)`);
    assert.equal(
      await compter(
        app,
        `SELECT COUNT(*)::int AS n FROM comptes WHERE numero = '521000' AND libelle = 'Banque réelle'`
      ),
      0
    );
    assert.equal(
      await compter(
        app,
        `SELECT COUNT(*)::int AS n FROM axes_analytiques WHERE code = 'FDS-REEL'`
      ),
      0
    );
    assert.equal(
      await compter(
        app,
        `SELECT COUNT(*)::int AS n FROM journaux WHERE libelle = 'Banque réelle'`
      ),
      0
    );
    assert.equal(
      await compter(
        app,
        `SELECT COUNT(*)::int AS n FROM axes_analytiques WHERE code = 'FDS-UNESCO'`
      ),
      1
    );
    assert.equal(
      await compter(
        app,
        `SELECT COUNT(*)::int AS n FROM comptes WHERE numero = '521000' AND libelle = 'Banque locale'`
      ),
      1
    );
  } finally {
    await app.end();
  }
});
