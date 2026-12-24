import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const source = fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), "livres-schema.ts"),
  "utf8"
);

test("le schéma laisse le livre réel vierge et garde les données en exercice", () => {
  assert.match(source, /LIVRES_REEL_VIERGE_SQL/);
  assert.match(source, /UPDATE ecritures SET livre = 'exercice'/);
  assert.match(source, /UPDATE axes_analytiques SET livre = 'exercice'/);
  assert.doesNotMatch(source, /SET livre = 'reel'/);
  assert.match(source, /FORCE ROW LEVEL SECURITY/);
  assert.match(source, /CREATE OR REPLACE VIEW exercices_livre/);
  assert.match(source, /livre_declare/);
  assert.match(source, /LIVRE_REEL_REFUSE/);
  assert.match(source, /client_categorie IN \('windows', 'android'\)/);
  assert.doesNotMatch(source, /mot_de_passe/);
  assert.doesNotMatch(source, /UPDATE utilisateurs/);
  assert.doesNotMatch(source, /utilisateur_projets/);
});
