import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import bcrypt from "bcryptjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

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

loadEnv();

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

const users = [
  { login: "admin", nom: "Ordonnateur DINAC", role: "administrateur", pass: "DinacAdmin2026!" },
  { login: "validateur", nom: "Validateur Comptable", role: "validateur", pass: "DinacValid2026!" },
  { login: "saisie1", nom: "Préparateur", role: "saisie", pass: "DinacSaisie2026!" },
  { login: "tresorerie", nom: "Vérificateur", role: "tresorerie", pass: "DinacTreso2026!" },
  { login: "lecture", nom: "Lecteur", role: "consultation", pass: "DinacLecture2026!" },
];

try {
  await client.query("BEGIN");

  for (const u of users) {
    const hash = await bcrypt.hash(u.pass, 10);
    // Ne pas écraser le mot de passe en prod si le login existe déjà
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

  // Plus de 2e saisie : garder plafond 5 (désactiver l’ancien login)
  await client.query(
    `UPDATE utilisateurs
     SET actif = FALSE, modifie_le = NOW()
     WHERE login = 'saisie2'`
  );

  // Mot de passe Trésorerie (compte issu du remplacement saisie2)
  const treso = users.find((u) => u.login === "tresorerie");
  if (treso) {
    const th = await bcrypt.hash(treso.pass, 10);
    await client.query(
      `UPDATE utilisateurs SET mot_de_passe = $1, modifie_le = NOW() WHERE login = 'tresorerie'`,
      [th]
    );
  }

  await client.query(
    `INSERT INTO exercices (code, libelle, date_debut, date_fin)
     VALUES ('2026', 'Exercice 2026', '2026-01-01', '2026-12-31')
     ON CONFLICT (code) DO NOTHING`
  );

  const journaux = [
    ["OD", "Opérations diverses", "OD"],
    ["AC", "Achats", "ACHAT"],
    ["VE", "Ventes", "VENTE"],
    ["BQ", "Banque", "BANQUE"],
    ["CA", "Caisse", "CAISSE"],
  ];
  for (const [code, libelle, type] of journaux) {
    await client.query(
      `INSERT INTO journaux (code, libelle, type_journal)
       VALUES ($1, $2, $3)
       ON CONFLICT (code) DO NOTHING`,
      [code, libelle, type]
    );
  }

  const comptes = [
    ["101000", "Capital", 1, "passif", "crediteur"],
    ["401000", "Fournisseurs", 4, "passif", "crediteur"],
    ["401100", "Prestataires de services", 4, "passif", "crediteur"],
    ["411000", "Clients", 4, "actif", "debiteur"],
    ["421000", "Personnel — rémunérations dues", 4, "passif", "crediteur"],
    ["467000", "Agents et intermédiaires", 4, "passif", "crediteur"],
    ["512000", "Banque", 5, "actif", "debiteur"],
    ["521000", "Caisse", 5, "actif", "debiteur"],
    ["601000", "Achats de marchandises", 6, "charge", "debiteur"],
    ["641000", "Rémunérations du personnel", 6, "charge", "debiteur"],
    ["701000", "Ventes de marchandises", 7, "produit", "crediteur"],
  ];
  const admin = await client.query(`SELECT id FROM utilisateurs WHERE login = 'admin'`);
  const adminId = admin.rows[0].id;
  for (const [numero, libelle, classe, type, sens] of comptes) {
    await client.query(
      `INSERT INTO comptes (numero, libelle, classe, type_compte, sens_solde, cree_par)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (numero) DO NOTHING`,
      [numero, libelle, classe, type, sens, adminId]
    );
  }

  const c401 = await client.query(`SELECT id FROM comptes WHERE numero = '401000'`);
  const c4011 = await client.query(`SELECT id FROM comptes WHERE numero = '401100'`);
  const c411 = await client.query(`SELECT id FROM comptes WHERE numero = '411000'`);
  const c467 = await client.query(`SELECT id FROM comptes WHERE numero = '467000'`);
  const c512 = await client.query(`SELECT id FROM comptes WHERE numero = '512000'`);

  if (c401.rows[0]) {
    await client.query(
      `INSERT INTO tiers (code, nom, type_tiers, compte_id)
       VALUES ('F001', 'Fournisseur Démo', 'fournisseur', $1)
       ON CONFLICT (code) DO UPDATE SET nom = EXCLUDED.nom, compte_id = EXCLUDED.compte_id`,
      [c401.rows[0].id]
    );
  }
  if (c411.rows[0]) {
    await client.query(
      `INSERT INTO tiers (code, nom, type_tiers, compte_id)
       VALUES ('C001', 'Client Démo', 'client', $1)
       ON CONFLICT (code) DO UPDATE SET nom = EXCLUDED.nom, compte_id = EXCLUDED.compte_id`,
      [c411.rows[0].id]
    );
  }
  if (c467.rows[0]) {
    await client.query(
      `INSERT INTO tiers (code, nom, type_tiers, compte_id)
       VALUES ('A001', 'Agent Démo', 'agent', $1)
       ON CONFLICT (code) DO UPDATE SET nom = EXCLUDED.nom, type_tiers = EXCLUDED.type_tiers, compte_id = EXCLUDED.compte_id`,
      [c467.rows[0].id]
    );
  }
  if (c4011.rows[0]) {
    await client.query(
      `INSERT INTO tiers (code, nom, type_tiers, compte_id)
       VALUES ('P001', 'Prestataire Démo', 'prestataire', $1)
       ON CONFLICT (code) DO UPDATE SET nom = EXCLUDED.nom, type_tiers = EXCLUDED.type_tiers, compte_id = EXCLUDED.compte_id`,
      [c4011.rows[0].id]
    );
  }
  if (c512.rows[0]) {
    await client.query(
      `INSERT INTO comptes_bancaires (code, libelle, compte_id, iban)
       VALUES ('BQ01', 'Compte principal DINAC', $1, NULL)
       ON CONFLICT (code) DO UPDATE SET libelle = EXCLUDED.libelle, compte_id = EXCLUDED.compte_id`,
      [c512.rows[0].id]
    );
  }

  await client.query("COMMIT");
  console.log("Seed OK — 5 utilisateurs nominatifs + tiers/banque démo");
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
