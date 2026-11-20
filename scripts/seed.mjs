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
  { login: "admin", nom: "Administrateur DINAC", role: "administrateur", pass: "DinacAdmin2026!" },
  { login: "validateur", nom: "Validateur Comptable", role: "validateur", pass: "DinacValid2026!" },
  { login: "saisie1", nom: "Agent Saisie 1", role: "saisie", pass: "DinacSaisie2026!" },
  { login: "saisie2", nom: "Agent Saisie 2", role: "saisie", pass: "DinacSaisie2026!" },
  { login: "lecture", nom: "Consultation", role: "consultation", pass: "DinacLecture2026!" },
];

try {
  await client.query("BEGIN");

  for (const u of users) {
    const hash = await bcrypt.hash(u.pass, 10);
    await client.query(
      `INSERT INTO utilisateurs (login, nom_complet, mot_de_passe, role)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (login) DO UPDATE SET
         nom_complet = EXCLUDED.nom_complet,
         mot_de_passe = EXCLUDED.mot_de_passe,
         role = EXCLUDED.role,
         modifie_le = NOW()`,
      [u.login, u.nom, hash, u.role]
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
    ["411000", "Clients", 4, "actif", "debiteur"],
    ["512000", "Banque", 5, "actif", "debiteur"],
    ["521000", "Caisse", 5, "actif", "debiteur"],
    ["601000", "Achats de marchandises", 6, "charge", "debiteur"],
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

  await client.query("COMMIT");
  console.log("Seed OK — 5 utilisateurs nominatifs");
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
