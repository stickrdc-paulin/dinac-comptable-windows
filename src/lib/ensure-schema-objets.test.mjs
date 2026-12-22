import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const source = fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), "ensure-sycebnl-schema.ts"),
  "utf8"
);

function bloc(nom) {
  const debut = source.indexOf(`const ${nom} = \``);
  assert.ok(debut >= 0, `${nom} introuvable`);
  const sqlDebut = source.indexOf("`", debut) + 1;
  const sqlFin = source.indexOf("`;", sqlDebut);
  assert.ok(sqlFin > sqlDebut, `${nom} non terminé`);
  return source.slice(sqlDebut, sqlFin);
}

const ensure = bloc("ENSURE_SQL");
const ajout = ensure.slice(ensure.indexOf("CREATE INDEX IF NOT EXISTS idx_relances_finalisees_origine"));

test("le SQL toujours joué crée les objets manquants sans rien effacer", () => {
  assert.match(ajout, /CREATE TABLE IF NOT EXISTS projet_engagements_autorises/);
  assert.match(ajout, /CREATE TABLE IF NOT EXISTS budget_avenants/);
  assert.match(ajout, /CREATE TABLE IF NOT EXISTS rh_ordres_paiement/);
  assert.match(
    ajout,
    /ALTER TABLE rh_ordres_paiement\s+ADD COLUMN IF NOT EXISTS axe_projet_id/
  );
  assert.match(ajout, /CREATE TABLE IF NOT EXISTS projet_clotures/);
  assert.match(
    ajout,
    /ALTER TABLE projet_clotures\s+ADD COLUMN IF NOT EXISTS rapport JSONB/
  );
  assert.match(
    ajout,
    /ALTER TABLE projet_clotures\s+ADD COLUMN IF NOT EXISTS choix_fonds TEXT/
  );
  assert.match(
    ajout,
    /ALTER TABLE projet_clotures\s+ADD COLUMN IF NOT EXISTS accord_bailleur TEXT/
  );
  assert.match(
    ajout,
    /ALTER TABLE projet_clotures\s+ADD COLUMN IF NOT EXISTS projet_cible_id UUID REFERENCES axes_analytiques/
  );
  assert.doesNotMatch(ajout, /\bDROP\b/);
  assert.doesNotMatch(ajout, /\bDELETE\b/);
  assert.doesNotMatch(ajout, /\bUPDATE\b/);
  assert.doesNotMatch(ajout, /\bTRUNCATE\b/);
});

test("ces objets ne restent pas seulement dans le SQL joué une fois", () => {
  const backfill = bloc("BACKFILL_PROJET_BAILLEURS_SQL");
  assert.match(backfill, /CREATE TABLE IF NOT EXISTS projet_engagements_autorises/);
  assert.match(ensure, /CREATE TABLE IF NOT EXISTS projet_engagements_autorises/);
  assert.match(ensure, /CREATE TABLE IF NOT EXISTS budget_avenants/);
  assert.match(ensure, /ADD COLUMN IF NOT EXISTS axe_projet_id UUID REFERENCES axes_analytiques/);
  assert.match(backfill, /ALTER TABLE projet_clotures\s+ADD COLUMN IF NOT EXISTS choix_fonds TEXT/);
  assert.match(ensure, /ALTER TABLE projet_clotures\s+ADD COLUMN IF NOT EXISTS choix_fonds TEXT/);
  assert.match(ensure, /ALTER TABLE projet_clotures\s+ADD COLUMN IF NOT EXISTS rapport JSONB/);
  assert.match(ensure, /ALTER TABLE projet_clotures\s+ADD COLUMN IF NOT EXISTS accord_bailleur TEXT/);
  assert.match(ensure, /ALTER TABLE projet_clotures\s+ADD COLUMN IF NOT EXISTS projet_cible_id UUID REFERENCES axes_analytiques/);
});
