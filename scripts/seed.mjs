import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import bcrypt from "bcryptjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const referentielRoot = path.join(root, "..", "dinac-referentiel-sycebnl");

function loadEnv() {
  const envPath = path.join(root, ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (m && !process.env[m[1].trim()]) {
      process.env[m[1].trim()] = m[2].trim();
    }
  }
}

function readJson(name) {
  return JSON.parse(
    fs.readFileSync(path.join(referentielRoot, name), "utf8")
  );
}

loadEnv();

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
await client.query(`SELECT set_config('dinac.rls_bypass', 'on', false)`);
await client.query(`SELECT set_config('dinac.livre', 'exercice', false)`);

const users = [
  { login: "admin", nom: "Ordonnateur DINAC", role: "administrateur", pass: "DinacAdmin2026!" },
  { login: "validateur", nom: "Validateur Comptable", role: "validateur", pass: "DinacValid2026!" },
  { login: "saisie1", nom: "Préparateur", role: "saisie", pass: "DinacSaisie2026!" },
  { login: "tresorerie", nom: "Vérificateur", role: "tresorerie", pass: "DinacTreso2026!" },
  { login: "lecture", nom: "Lecteur", role: "consultation", pass: "DinacLecture2026!" },
];

const profil = readJson("profil.defaults.json");
const plan = readJson("plan-smt-projet.json");
const journauxRef = readJson("journaux.json");
const axesRef = readJson("axes.defaults.json");

try {
  await client.query("BEGIN");

  for (const u of users) {
    const hash = await bcrypt.hash(u.pass, 10);
    await client.query(
      `INSERT INTO utilisateurs (login, nom_complet, mot_de_passe, role)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (login) DO UPDATE SET
         nom_complet = EXCLUDED.nom_complet,
         role = EXCLUDED.role,
         actif = TRUE,
         modifie_le = NOW()`,
      [u.login, u.nom, hash, u.role]
    );
  }

  await client.query(
    `UPDATE utilisateurs
     SET actif = FALSE, modifie_le = NOW()
     WHERE login = 'saisie2'`
  );

  const treso = users.find((u) => u.login === "tresorerie");
  if (treso) {
    const th = await bcrypt.hash(treso.pass, 10);
    await client.query(
      `UPDATE utilisateurs SET mot_de_passe = $1, modifie_le = NOW() WHERE login = 'tresorerie'`,
      [th]
    );
  }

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

  // Conserver VE si déjà en base (compat), sans le réintroduire comme cœur SYCEBNL
  await client.query(
    `INSERT INTO journaux (code, libelle, type_journal, livre)
     VALUES ('VE', 'Ventes (legacy)', 'VENTE', 'exercice')
     ON CONFLICT (livre, code) DO NOTHING`
  );

  const admin = await client.query(`SELECT id FROM utilisateurs WHERE login = 'admin'`);
  const adminId = admin.rows[0].id;
  const numerosSycebnl = new Set(plan.comptes.map((c) => c.numero));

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

  // Comptes hors plan pilote : restent visibles historique, saisie bloquée
  await client.query(
    `UPDATE comptes
     SET autorise_saisie = FALSE, modifie_le = NOW()
     WHERE numero <> ALL($1::text[])
       AND COALESCE(livre, 'exercice') = 'exercice'`,
    [Array.from(numerosSycebnl)]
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

  const c401 = await client.query(`SELECT id FROM comptes WHERE numero = '401000' AND COALESCE(livre, 'exercice') = 'exercice'`);
  const c471 = await client.query(`SELECT id FROM comptes WHERE numero = '471000' AND COALESCE(livre, 'exercice') = 'exercice'`);
  const c521 = await client.query(`SELECT id FROM comptes WHERE numero = '521000' AND COALESCE(livre, 'exercice') = 'exercice'`);

  if (c401.rows[0]) {
    await client.query(
      `INSERT INTO tiers (code, nom, type_tiers, compte_id, livre)
       VALUES ('F001', 'Fournisseur Démo', 'fournisseur', $1, 'exercice')
       ON CONFLICT (livre, code) DO UPDATE SET nom = EXCLUDED.nom, compte_id = EXCLUDED.compte_id`,
      [c401.rows[0].id]
    );
  }
  if (c471.rows[0]) {
    await client.query(
      `INSERT INTO tiers (code, nom, type_tiers, compte_id, livre)
       VALUES ('A001', 'Agent Démo', 'agent', $1, 'exercice')
       ON CONFLICT (livre, code) DO UPDATE SET nom = EXCLUDED.nom, type_tiers = EXCLUDED.type_tiers, compte_id = EXCLUDED.compte_id`,
      [c471.rows[0].id]
    );
    await client.query(
      `INSERT INTO tiers (code, nom, type_tiers, compte_id, livre)
       VALUES ('P001', 'Prestataire Démo', 'prestataire', $1, 'exercice')
       ON CONFLICT (livre, code) DO UPDATE SET nom = EXCLUDED.nom, type_tiers = EXCLUDED.type_tiers, compte_id = EXCLUDED.compte_id`,
      [c401.rows[0]?.id || c471.rows[0].id]
    );
  }
  if (c521.rows[0]) {
    await client.query(
      `INSERT INTO comptes_bancaires (code, libelle, compte_id, iban, livre)
       VALUES ('BQ01', 'Compte principal DINAC', $1, NULL, 'exercice')
       ON CONFLICT (livre, code) DO UPDATE SET libelle = EXCLUDED.libelle, compte_id = EXCLUDED.compte_id`,
      [c521.rows[0].id]
    );
  }

  await client.query("COMMIT");
  console.log("Seed OK — profil SYCEBNL SMT projet + plan pilote + 5 users");
  console.log("Identifiants de démo (à changer en production) :");
  for (const u of users) {
    console.log(`  ${u.login} / ${u.pass} (${u.role})`);
  }
} catch (e) {
  await client.query("ROLLBACK");
  throw e;
} finally {
  await client.end();
}
