/**
 * Seed idempotent données SYCEBNL (profil, axes, plan, journaux) — sans toucher aux mots de passe.
 * Usage: DATABASE_URL=... node scripts/seed-sycebnl-data.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const referentielRoot = path.join(root, "..", "dinac-referentiel-sycebnl");

function loadEnvFile(p) {
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (m && !process.env[m[1].trim()]) {
      process.env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, "");
    }
  }
}

loadEnvFile(path.join(root, ".env.local"));
loadEnvFile(path.join(root, ".env"));

function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(referentielRoot, name), "utf8"));
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL manquant");
  process.exit(1);
}

const profil = readJson("profil.defaults.json");
const plan = readJson("plan-smt-projet.json");
const journauxRef = readJson("journaux.json");
const axesRef = readJson("axes.defaults.json");

const client = new pg.Client({ connectionString: url });
await client.connect();
await client.query(`SELECT set_config('dinac.rls_bypass', 'on', false)`);
await client.query(`SELECT set_config('dinac.livre', 'exercice', false)`);
try {
  await client.query("BEGIN");

  await client.query(
    `INSERT INTO exercices (code, libelle, date_debut, date_fin, livre)
     SELECT '2026', 'Exercice 2026', '2026-01-01', '2026-12-31', 'exercice'
     WHERE NOT EXISTS (
       SELECT 1 FROM exercices WHERE code = '2026'
         AND COALESCE(livre, 'exercice') = 'exercice'
     )`
  );

  for (const j of journauxRef.journaux) {
    await client.query(
      `INSERT INTO journaux (code, libelle, type_journal, livre)
       VALUES ($1, $2, $3, 'exercice')
       ON CONFLICT (livre, code) DO UPDATE SET
         libelle = EXCLUDED.libelle,
         type_journal = EXCLUDED.type_journal`,
      [j.code, j.libelle, j.type_journal]
    );
  }

  const admin = await client.query(
    `SELECT id FROM utilisateurs WHERE role = 'administrateur' AND actif = TRUE ORDER BY cree_le NULLS LAST LIMIT 1`
  );
  const adminId = admin.rows[0]?.id || null;
  const numerosSycebnl = plan.comptes.map((c) => c.numero);

  for (const c of plan.comptes) {
    await client.query(
      `INSERT INTO comptes (
         numero, libelle, classe, type_compte, sens_solde, cree_par,
         referentiel, autorise_saisie, compte_systeme, livre
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'SYCEBNL', $7, TRUE, 'exercice')
       ON CONFLICT (livre, numero) DO UPDATE SET
         libelle = EXCLUDED.libelle,
         classe = EXCLUDED.classe,
         type_compte = EXCLUDED.type_compte,
         sens_solde = EXCLUDED.sens_solde,
         referentiel = 'SYCEBNL',
         autorise_saisie = EXCLUDED.autorise_saisie,
         compte_systeme = TRUE,
         actif = TRUE,
         modifie_le = NOW()`,
      [
        c.numero,
        c.libelle,
        c.classe,
        c.type_compte,
        c.sens_solde,
        adminId,
        c.autorise_saisie !== false,
      ]
    );
  }

  await client.query(
    `UPDATE comptes
     SET autorise_saisie = FALSE, modifie_le = NOW()
     WHERE numero <> ALL($1::text[])
       AND COALESCE(livre, 'exercice') = 'exercice'`,
    [numerosSycebnl]
  );

  const existingProfil = await client.query(
    `SELECT id FROM organisation_profil WHERE COALESCE(livre, 'exercice') = 'exercice' LIMIT 1`
  );
  if (!existingProfil.rows[0]) {
    await client.query(
      `INSERT INTO organisation_profil (
         referentiel, type_entite, regime, libelle, code_projet, bailleur_defaut, devise, notes, livre
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'exercice')`,
      [
        profil.referentiel,
        profil.type_entite,
        profil.regime,
        profil.libelle,
        profil.code_projet,
        profil.bailleur_defaut,
        profil.devise,
        profil.notes,
      ]
    );
  } else {
    await client.query(
      `UPDATE organisation_profil SET
         referentiel = $1,
         type_entite = $2,
         regime = $3,
         libelle = $4,
         code_projet = $5,
         bailleur_defaut = $6,
         devise = $7,
         notes = $8,
         modifie_le = NOW()
       WHERE id = $9`,
      [
        profil.referentiel,
        profil.type_entite,
        profil.regime,
        profil.libelle,
        profil.code_projet,
        profil.bailleur_defaut,
        profil.devise,
        profil.notes,
        existingProfil.rows[0].id,
      ]
    );
  }

  for (const a of axesRef.axes) {
    await client.query(
      `INSERT INTO axes_analytiques (code, libelle, type_axe, livre)
       VALUES ($1, $2, $3, 'exercice')
       ON CONFLICT (livre, code) DO UPDATE SET
         libelle = EXCLUDED.libelle,
         type_axe = EXCLUDED.type_axe,
         actif = TRUE`,
      [a.code, a.libelle, a.type_axe]
    );
  }

  await client.query("COMMIT");
  const counts = await client.query(
    `SELECT
       (SELECT count(*) FROM comptes WHERE referentiel='SYCEBNL') AS comptes,
       (SELECT count(*) FROM organisation_profil) AS profil,
       (SELECT count(*) FROM axes_analytiques) AS axes`
  );
  console.log("SEED_SYCEBNL_OK", counts.rows[0]);
} catch (e) {
  await client.query("ROLLBACK");
  throw e;
} finally {
  await client.end();
}
