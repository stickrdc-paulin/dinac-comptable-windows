/**
 * Un client sans livre déclaré ne doit pas écrire dans le livre réel.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const racine = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const nomBase = "dinac_livres_protection";

function urlAdmin() {
  if (process.env.DINAC_TEST_PG_ADMIN) return process.env.DINAC_TEST_PG_ADMIN;
  return "postgresql://dinac:dinac_local@127.0.0.1:5432/postgres";
}

function urlBase() {
  const admin = new URL(urlAdmin());
  admin.pathname = `/${nomBase}`;
  return admin.toString();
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

test("un client sans livre déclaré est refusé dans le livre réel et n’écrit qu’en exercice", async () => {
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

  const client = new pg.Client({ connectionString: urlBase() });
  await client.connect();
  try {
    await appliquerSchema(client);
    const { LIVRES_SCHEMA_SQL } = await import("./livres-schema.ts");
    await client.query(`SELECT set_config('dinac.rls_bypass', 'on', false)`);
    await client.query(LIVRES_SCHEMA_SQL);

    const user = await client.query(
      `INSERT INTO utilisateurs (login, nom_complet, role)
       VALUES ('paulinkibando', 'Compte réel essai', 'administrateur')
       RETURNING id::text AS id`
    );
    const utilisateurId = user.rows[0].id;
    await client.query(
      `INSERT INTO sessions (utilisateur_id, jeton, expire_le, client_categorie, livre, livre_declare)
       VALUES ($1, 'jeton-ancien-windows', NOW() + INTERVAL '1 day', 'windows', 'reel', FALSE)`,
      [utilisateurId]
    );
    await client.query(LIVRES_SCHEMA_SQL);
    const session = await client.query(
      `SELECT livre, livre_declare FROM sessions WHERE jeton = 'jeton-ancien-windows'`
    );
    assert.equal(session.rows[0].livre, "exercice");
    assert.equal(session.rows[0].livre_declare, false);

    await client.query(
      `INSERT INTO exercices (code, libelle, date_debut, date_fin, cloture, livre)
       SELECT '2026', 'Exercice 2026', '2026-01-01', '2026-12-31', FALSE, 'exercice'
       WHERE NOT EXISTS (
         SELECT 1 FROM exercices WHERE code = '2026' AND livre = 'exercice'
       )`
    );
    await client.query(
      `INSERT INTO journaux (code, libelle, type_journal)
       SELECT 'OD', 'Opérations diverses', 'OD'
       WHERE NOT EXISTS (SELECT 1 FROM journaux WHERE code = 'OD')`
    );
    const exercice = await client.query(
      `SELECT id::text AS id FROM exercices WHERE code = '2026' AND livre = 'exercice'`
    );
    const journal = await client.query(
      `SELECT id::text AS id FROM journaux WHERE code = 'OD'`
    );

    await client.query(`SELECT set_config('dinac.rls_bypass', 'off', false)`);
    await client.query(`SELECT set_config('dinac.livre', 'reel', false)`);
    await client.query(`SELECT set_config('dinac.livre_declare', 'off', false)`);
    await assert.rejects(
      () =>
        client.query(
          `INSERT INTO ecritures (
             exercice_id, journal_id, numero, date_ecriture, piece, libelle, cree_par
           ) VALUES ($1, $2, 1, '2026-06-15', 'SANS-LIVRE', 'Client ancien', $3)`,
          [exercice.rows[0].id, journal.rows[0].id, utilisateurId]
        ),
      /LIVRE_REEL_REFUSE/
    );

    await client.query(`SELECT set_config('dinac.livre', 'exercice', false)`);
    await client.query(`SELECT set_config('dinac.livre_declare', 'off', false)`);
    const exerciceInsert = await client.query(
      `INSERT INTO ecritures (
         exercice_id, journal_id, numero, date_ecriture, piece, libelle, cree_par
       ) VALUES ($1, $2, 1, '2026-06-15', 'EXERCICE-ANCIEN', 'Client ancien', $3)
       RETURNING livre`,
      [exercice.rows[0].id, journal.rows[0].id, utilisateurId]
    );
    assert.equal(exerciceInsert.rows[0].livre, "exercice");

    await client.query(`SELECT set_config('dinac.livre', 'reel', false)`);
    await client.query(`SELECT set_config('dinac.livre_declare', 'on', false)`);
    await client.query(`SELECT set_config('dinac.parametrage_reel', 'on', false)`);
    const reelInsert = await client.query(
      `INSERT INTO ecritures (
         exercice_id, journal_id, numero, date_ecriture, piece, libelle, cree_par
       ) VALUES ($1, $2, 1, '2026-06-15', 'REEL-DECLARE', 'Session réelle', $3)
       RETURNING livre`,
      [exercice.rows[0].id, journal.rows[0].id, utilisateurId]
    );
    assert.equal(reelInsert.rows[0].livre, "reel");

    await client.query(`SELECT set_config('dinac.rls_bypass', 'on', false)`);
    const comptes = await client.query(
      `SELECT livre, COUNT(*)::int AS n FROM ecritures GROUP BY livre ORDER BY livre`
    );
    const parLivre = Object.fromEntries(comptes.rows.map((r) => [r.livre, r.n]));
    assert.equal(parLivre.exercice, 1);
    assert.equal(parLivre.reel, 1);
    const refusee = await client.query(
      `SELECT COUNT(*)::int AS n FROM ecritures WHERE piece = 'SANS-LIVRE'`
    );
    assert.equal(refusee.rows[0].n, 0);
  } finally {
    await client.end();
  }
});
