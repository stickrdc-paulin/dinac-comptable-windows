/**
 * Reproduit une base déjà marquée projet_bailleurs_init,
 * avec projet_clotures encore à 7 colonnes, puis ouvre un projet clos.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const racine = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const nomBase = "dinac_cloture_choix_fonds";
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

async function colonnesCloture(client) {
  const res = await client.query(
    `SELECT column_name
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'projet_clotures'
     ORDER BY ordinal_position`
  );
  return res.rows.map((r) => r.column_name);
}

async function appliquerSchemaSansColonnesChoix(client) {
  await client.query(fs.readFileSync(path.join(racine, "sql", "schema.sql"), "utf8"));
  const fichiers = fs
    .readdirSync(path.join(racine, "sql", "patches"))
    .filter((f) => f.endsWith(".sql") && f !== "039_cloture_rapport_choix.sql")
    .sort();
  for (const fichier of fichiers) {
    await client.query(
      fs.readFileSync(path.join(racine, "sql", "patches", fichier), "utf8")
    );
  }
}

test("base déjà marquée : ouvrir un projet clos puis enregistrer une clôture", async () => {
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
  let projetClosId;
  let projetNouveauId;
  let utilisateurId;
  try {
    await appliquerSchemaSansColonnesChoix(prepare);

    const marque = await prepare.query(
      `SELECT cle FROM dinac_schema_marque WHERE cle = 'projet_bailleurs_init'`
    );
    assert.equal(marque.rows[0]?.cle, "projet_bailleurs_init");

    const avant = await colonnesCloture(prepare);
    assert.deepEqual(avant, [
      "id",
      "axe_projet_id",
      "date_cloture",
      "utilisateur_id",
      "motif",
      "pieces",
      "cree_le",
    ]);
    assert.equal(avant.includes("choix_fonds"), false);

    const user = await prepare.query(
      `INSERT INTO utilisateurs (login, nom_complet, role)
       VALUES ('admin-cloture-schema', 'Admin essai schéma', 'administrateur')
       RETURNING id::text AS id`
    );
    utilisateurId = user.rows[0].id;

    await prepare.query(
      `INSERT INTO sessions (utilisateur_id, jeton, expire_le, client_categorie)
       VALUES ($1, $2, NOW() + INTERVAL '1 day', 'web')`,
      [utilisateurId, hashJeton(jeton)]
    );

    const clos = await prepare.query(
      `INSERT INTO axes_analytiques (
         code, libelle, type_axe, clos, date_cloture,
         date_ouverture, date_debut_preparation, date_debut_execution, date_fin
       ) VALUES (
         'PRJ-ESSAI-CLOTURE', 'Projet essai clôture', 'projet', TRUE, '2026-12-20',
         '2026-01-01', '2026-01-01', '2026-01-15', '2026-12-31'
       )
       RETURNING id::text AS id`
    );
    projetClosId = clos.rows[0].id;

    await prepare.query(
      `INSERT INTO projet_clotures (axe_projet_id, date_cloture, utilisateur_id, motif, pieces)
       VALUES ($1, '2026-12-20', $2, 'Clôture déjà enregistrée', '[]'::jsonb)`,
      [projetClosId, utilisateurId]
    );

    const nouveau = await prepare.query(
      `INSERT INTO axes_analytiques (
         code, libelle, type_axe, clos,
         date_ouverture, date_debut_preparation, date_debut_execution, date_fin
       ) VALUES (
         'PRJ-ESSAI-NOUVELLE', 'Projet essai nouvelle clôture', 'projet', FALSE,
         '2026-01-01', '2026-01-01', '2026-01-15', '2026-12-31'
       )
       RETURNING id::text AS id`
    );
    projetNouveauId = nouveau.rows[0].id;

    await assert.rejects(
      () =>
        prepare.query(
          `SELECT choix_fonds, rapport FROM projet_clotures WHERE axe_projet_id = $1`,
          [projetClosId]
        ),
      /choix_fonds/
    );
  } finally {
    await prepare.end();
  }

  const prepLivre = new pg.Client({ connectionString: url });
  await prepLivre.connect();
  try {
    await prepLivre.query(
      `ALTER TABLE sessions ADD COLUMN IF NOT EXISTS livre TEXT`
    );
    await prepLivre.query(`UPDATE sessions SET livre = 'exercice'`);
  } finally {
    await prepLivre.end();
  }

  const { lireEtatClotureProjet, cloturerProjet } = await import(
    "./cloture-projet-db.ts"
  );

  const etatClos = await lireEtatClotureProjet(projetClosId);
  assert.equal(etatClos.projet?.code, "PRJ-ESSAI-CLOTURE");
  assert.equal(etatClos.projet?.clos, true);
  assert.ok(etatClos.clotureEnregistree);
  assert.equal(etatClos.clotureEnregistree?.dateCloture, "2026-12-20");
  assert.ok(etatClos.alertes.includes("Ce projet est déjà clos."));
  assert.ok(etatClos.rapport);

  const apresOuverture = new pg.Client({ connectionString: url });
  await apresOuverture.connect();
  try {
    const colonnes = await colonnesCloture(apresOuverture);
    for (const nom of [
      "rapport",
      "choix_fonds",
      "accord_bailleur",
      "projet_cible_id",
    ]) {
      assert.equal(colonnes.includes(nom), true, nom);
    }

    await apresOuverture.query(
      `ALTER TABLE projet_clotures ADD COLUMN IF NOT EXISTS rapport JSONB`
    );
    await apresOuverture.query(
      `ALTER TABLE projet_clotures ADD COLUMN IF NOT EXISTS choix_fonds TEXT`
    );
    await apresOuverture.query(
      `ALTER TABLE projet_clotures ADD COLUMN IF NOT EXISTS accord_bailleur TEXT`
    );
    await apresOuverture.query(
      `ALTER TABLE projet_clotures
       ADD COLUMN IF NOT EXISTS projet_cible_id UUID REFERENCES axes_analytiques(id)`
    );
  } finally {
    await apresOuverture.end();
  }

  const etatNouveau = await cloturerProjet({
    axeProjetId: projetNouveauId,
    dateCloture: "2026-12-22",
    confirmation: "clôturer le projet PRJ-ESSAI-NOUVELLE",
    utilisateurId,
    motif: "Enregistrement après ajout des colonnes",
  });
  assert.equal(etatNouveau.projet?.clos, true);
  assert.ok(etatNouveau.rapport);

  const lecture = new pg.Client({ connectionString: url });
  await lecture.connect();
  try {
    await lecture.query(`SELECT set_config('dinac.rls_bypass', 'on', false)`);
    const ligne = await lecture.query(
      `SELECT choix_fonds, rapport, accord_bailleur, projet_cible_id
       FROM projet_clotures
       WHERE axe_projet_id = $1
       ORDER BY cree_le DESC
       LIMIT 1`,
      [projetNouveauId]
    );
    assert.equal(ligne.rows.length, 1);
    assert.equal(ligne.rows[0].choix_fonds, null);
    assert.equal(typeof ligne.rows[0].rapport, "object");
    assert.equal(ligne.rows[0].rapport.projetCode, "PRJ-ESSAI-NOUVELLE");
    assert.equal(ligne.rows[0].accord_bailleur, null);
    assert.equal(ligne.rows[0].projet_cible_id, null);
  } finally {
    await lecture.end();
  }

  const relu = await lireEtatClotureProjet(projetNouveauId);
  assert.equal(relu.projet?.clos, true);
  assert.ok(relu.clotureEnregistree);
  assert.ok(relu.rapport);
});
