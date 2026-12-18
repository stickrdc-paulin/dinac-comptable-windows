/**
 * Migration Stick-safe : reclass solde crédit net 701000/751000 → 462000 (admin)
 * via OD (historique conservé). Axes projet/fonds/bailleur repris de la dernière
 * ligne crédit 701/751 si disponible.
 *
 * Usage:
 *   DATABASE_URL=... node scripts/migrate-701-to-162-462.mjs
 *   DRY_RUN=1 DATABASE_URL=... node scripts/migrate-701-to-162-462.mjs
 *   RATIO_INVEST=0.8  → part vers 162000 (défaut 0 = tout en 462 admin)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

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
const envProd = "E:\\STICKHOSTING\\.secrets\\dinac_env_production";
loadEnvFile(envProd);

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL manquant");
  process.exit(1);
}

const dry = String(process.env.DRY_RUN || "") === "1";
const ratioInvest = Math.min(
  1,
  Math.max(0, Number(process.env.RATIO_INVEST || 0))
);

function roundMoney(n) {
  return Math.round(Number(n || 0) * 100) / 100;
}

const client = new pg.Client({ connectionString: url });
await client.connect();

const comptesCibles = [
  ["162000", "Fonds affectés aux investissements", 1, "passif", "crediteur"],
  ["165000", "Fonds non consommés en fin d’exercice", 1, "passif", "crediteur"],
  ["462000", "Fonds d’administration", 4, "passif", "crediteur"],
  [
    "702000",
    "Quote-part de fonds d’administration transférés",
    7,
    "produit",
    "crediteur",
  ],
  [
    "707000",
    "Produits accessoires / autres ressources",
    7,
    "produit",
    "crediteur",
  ],
];

try {
  await client.query("BEGIN");

  for (const [numero, libelle, classe, typeCompte, sens] of comptesCibles) {
    await client.query(
      `INSERT INTO comptes (
         numero, libelle, classe, type_compte, sens_solde,
         referentiel, autorise_saisie, compte_systeme, actif
       ) VALUES ($1,$2,$3,$4,$5,'SYCEBNL',TRUE,TRUE,TRUE)
       ON CONFLICT (numero) DO UPDATE SET
         actif = TRUE, autorise_saisie = TRUE, referentiel = 'SYCEBNL',
         modifie_le = NOW()`,
      [numero, libelle, classe, typeCompte, sens]
    );
  }

  const ex = await client.query(
    `SELECT id, code, date_debut::text, date_fin::text
     FROM exercices WHERE cloture = FALSE
     ORDER BY date_debut DESC LIMIT 1`
  );
  if (!ex.rows[0]) throw new Error("AUCUN_EXERCICE");
  const exerciceId = ex.rows[0].id;
  const today = new Date().toISOString().slice(0, 10);
  const dateOd =
    today >= ex.rows[0].date_debut && today <= ex.rows[0].date_fin
      ? today
      : ex.rows[0].date_fin;

  const odJ = await client.query(
    `SELECT id FROM journaux WHERE code = 'OD' LIMIT 1`
  );
  if (!odJ.rows[0]) throw new Error("JOURNAL_OD_MANQUANT");

  const adminUser = await client.query(
    `SELECT id FROM utilisateurs WHERE role = 'administrateur' AND actif = TRUE
     ORDER BY cree_le NULLS LAST LIMIT 1`
  );
  const userId = adminUser.rows[0]?.id || null;

  const ids = {};
  for (const n of ["701000", "751000", "162000", "462000"]) {
    const r = await client.query(
      `SELECT id FROM comptes WHERE numero = $1 LIMIT 1`,
      [n]
    );
    ids[n] = r.rows[0]?.id || null;
  }
  if (!ids["462000"] || !ids["162000"]) throw new Error("COMPTES_CIBLES");

  const sources = ["701000", "751000"].filter((n) => ids[n]);
  const report = [];

  for (const srcNum of sources) {
    const solde = await client.query(
      `SELECT COALESCE(SUM(
          ROUND(l.credit * COALESCE(NULLIF(l.taux_cdf, 0), 1), 2) -
          ROUND(l.debit * COALESCE(NULLIF(l.taux_cdf, 0), 1), 2)
        ), 0)::text AS net
       FROM lignes_ecriture l
       JOIN ecritures e ON e.id = l.ecriture_id
       WHERE l.compte_id = $1 AND e.exercice_id = $2`,
      [ids[srcNum], exerciceId]
    );
    const net = roundMoney(Number(solde.rows[0]?.net || 0));
    if (!(net > 0.009)) {
      report.push({ source: srcNum, net, action: "skip_zero" });
      continue;
    }

    const axe = await client.query(
      `SELECT l.axe_projet_id, l.axe_fonds_id, l.axe_bailleur_id
       FROM lignes_ecriture l
       JOIN ecritures e ON e.id = l.ecriture_id
       WHERE l.compte_id = $1 AND e.exercice_id = $2 AND l.credit > 0
       ORDER BY e.date_ecriture DESC, l.id DESC
       LIMIT 1`,
      [ids[srcNum], exerciceId]
    );
    const axeProjet = axe.rows[0]?.axe_projet_id || null;
    const axeFonds = axe.rows[0]?.axe_fonds_id || null;
    const axeBailleur = axe.rows[0]?.axe_bailleur_id || null;

    const invest = roundMoney(net * ratioInvest);
    const admin = roundMoney(net - invest);

    const piece = `MIG-SYCEBNL-${srcNum}-${ex.rows[0].code}`;
    const already = await client.query(
      `SELECT id FROM ecritures WHERE piece = $1 LIMIT 1`,
      [piece]
    );
    if (already.rows[0]) {
      report.push({ source: srcNum, net, action: "already_done", piece });
      continue;
    }

    report.push({
      source: srcNum,
      net,
      invest,
      admin,
      axeProjet,
      action: dry ? "dry_run" : "reclass",
      piece,
    });

    if (dry) continue;

    const num = await client.query(
      `SELECT COALESCE(MAX(numero), 0) + 1 AS n
       FROM ecritures WHERE exercice_id = $1 AND journal_id = $2`,
      [exerciceId, odJ.rows[0].id]
    );
    const ec = await client.query(
      `INSERT INTO ecritures (
         exercice_id, journal_id, numero, date_ecriture, piece, libelle, cree_par,
         piece_justifiee_absence, motif_absence_piece
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE,$8)
       RETURNING id, numero`,
      [
        exerciceId,
        odJ.rows[0].id,
        num.rows[0].n,
        dateOd,
        piece,
        `Reclass SYCEBNL officiel ${srcNum} → 162/462 (App. 8)`,
        userId,
        "Migration plan officiel 162/462 — historique 701/751 conservé",
      ]
    );

    // D legacy / C 162 + C 462
    await client.query(
      `INSERT INTO lignes_ecriture (
         ecriture_id, compte_id, libelle, debit, credit,
         axe_projet_id, axe_fonds_id, axe_bailleur_id, devise, taux_cdf
       ) VALUES ($1,$2,$3,$4,0,$5,$6,$7,'CDF',1)`,
      [
        ec.rows[0].id,
        ids[srcNum],
        `Reclass débit ${srcNum}`,
        net,
        axeProjet,
        axeFonds,
        axeBailleur,
      ]
    );
    if (invest > 0.009) {
      await client.query(
        `INSERT INTO lignes_ecriture (
           ecriture_id, compte_id, libelle, debit, credit,
           axe_projet_id, axe_fonds_id, axe_bailleur_id, devise, taux_cdf
         ) VALUES ($1,$2,$3,0,$4,$5,$6,$7,'CDF',1)`,
        [
          ec.rows[0].id,
          ids["162000"],
          "Reclass crédit 162000",
          invest,
          axeProjet,
          axeFonds,
          axeBailleur,
        ]
      );
    }
    if (admin > 0.009) {
      await client.query(
        `INSERT INTO lignes_ecriture (
           ecriture_id, compte_id, libelle, debit, credit,
           axe_projet_id, axe_fonds_id, axe_bailleur_id, devise, taux_cdf
         ) VALUES ($1,$2,$3,0,$4,$5,$6,$7,'CDF',1)`,
        [
          ec.rows[0].id,
          ids["462000"],
          "Reclass crédit 462000",
          admin,
          axeProjet,
          axeFonds,
          axeBailleur,
        ]
      );
    }

    const eq = await client.query(
      `SELECT verifier_equilibre_ecriture($1) AS ok`,
      [ec.rows[0].id]
    );
    if (!eq.rows[0]?.ok) throw new Error(`EQUILIBRE_KO:${piece}`);
  }

  // Neutralisation 462→702 pour charges cl.6 déjà saisies (solde 702 manquant)
  const charges = await client.query(
    `SELECT COALESCE(SUM(
        ROUND(l.debit * COALESCE(NULLIF(l.taux_cdf, 0), 1), 2) -
        ROUND(l.credit * COALESCE(NULLIF(l.taux_cdf, 0), 1), 2)
      ), 0)::text AS net
     FROM lignes_ecriture l
     JOIN ecritures e ON e.id = l.ecriture_id
     JOIN comptes c ON c.id = l.compte_id
     WHERE e.exercice_id = $1 AND c.classe = 6
       AND c.numero NOT LIKE '68%' AND c.numero NOT LIKE '69%'`,
    [exerciceId]
  );
  const chargesNet = roundMoney(Number(charges.rows[0]?.net || 0));
  const qp = await client.query(
    `SELECT id FROM comptes WHERE numero = '702000' LIMIT 1`
  );
  const solde462 = await client.query(
    `SELECT COALESCE(SUM(l.credit - l.debit), 0)::text AS solde
     FROM lignes_ecriture l
     JOIN ecritures e ON e.id = l.ecriture_id
     WHERE l.compte_id = $1 AND e.exercice_id = $2`,
    [ids["462000"], exerciceId]
  );
  const solde702 = await client.query(
    `SELECT COALESCE(SUM(l.credit - l.debit), 0)::text AS solde
     FROM lignes_ecriture l
     JOIN ecritures e ON e.id = l.ecriture_id
     WHERE l.compte_id = $1 AND e.exercice_id = $2`,
    [qp.rows[0].id, exerciceId]
  );
  const dispo462 = roundMoney(Number(solde462.rows[0]?.solde || 0));
  const deja702 = roundMoney(Number(solde702.rows[0]?.solde || 0));
  const besoin = roundMoney(
    Math.min(Math.max(0, chargesNet - deja702), Math.max(0, dispo462))
  );
  const pieceN = `MIG-SYCEBNL-N702-${ex.rows[0].code}`;
  const alreadyN = await client.query(
    `SELECT id FROM ecritures WHERE piece = $1 LIMIT 1`,
    [pieceN]
  );

  if (besoin > 0.009 && !alreadyN.rows[0]) {
    report.push({
      source: "462→702",
      montant: besoin,
      action: dry ? "dry_run" : "neutralise",
    });
    if (!dry) {
      const num = await client.query(
        `SELECT COALESCE(MAX(numero), 0) + 1 AS n
         FROM ecritures WHERE exercice_id = $1 AND journal_id = $2`,
        [exerciceId, odJ.rows[0].id]
      );
      const ec = await client.query(
        `INSERT INTO ecritures (
           exercice_id, journal_id, numero, date_ecriture, piece, libelle, cree_par,
           piece_justifiee_absence, motif_absence_piece
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE,$8)
         RETURNING id`,
        [
          exerciceId,
          odJ.rows[0].id,
          num.rows[0].n,
          dateOd,
          pieceN,
          "Neutralisation App. 8 post-migration (462→702)",
          userId,
          "Migration — rattrapage quote-part fonds admin",
        ]
      );
      await client.query(
        `INSERT INTO lignes_ecriture (
           ecriture_id, compte_id, libelle, debit, credit, devise, taux_cdf
         ) VALUES
           ($1,$2,'Quote-part fonds admin', $3, 0, 'CDF', 1),
           ($1,$4,'Quote-part fonds admin', 0, $3, 'CDF', 1)`,
        [ec.rows[0].id, ids["462000"], besoin, qp.rows[0].id]
      );
    }
  } else {
    report.push({
      source: "462→702",
      besoin,
      deja702,
      chargesNet,
      action: "skip",
    });
  }

  if (dry) {
    await client.query("ROLLBACK");
    console.log(JSON.stringify({ dry: true, report }, null, 2));
  } else {
    await client.query("COMMIT");
    console.log(JSON.stringify({ dry: false, report }, null, 2));
  }
} catch (e) {
  await client.query("ROLLBACK");
  console.error(e);
  process.exit(1);
} finally {
  await client.end();
}
