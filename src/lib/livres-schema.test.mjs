import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const source = fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), "livres-schema.ts"),
  "utf8"
);

test("le schéma des livres classe PRJ-DN03 en réel et les exercices en démo", () => {
  assert.match(source, /PRJ-DN03/);
  assert.match(source, /PRJ-ESSAI-LOGICIEL/);
  assert.match(source, /PRJ-ESSAI-CLOTURE/);
  assert.match(source, /PRJ-PANNEAUX-2026/);
  assert.match(source, /PRJ-ECOLES-2025/);
  assert.match(source, /PADI/);
  assert.match(source, /'001'/);
  assert.match(source, /78958/);
  assert.match(source, /TAS/);
  assert.match(source, /8999PEQ/);
  assert.match(source, /FORCE ROW LEVEL SECURITY/);
  assert.match(source, /CREATE OR REPLACE VIEW exercices_livre/);
  assert.doesNotMatch(source, /mot_de_passe/);
  assert.doesNotMatch(source, /UPDATE utilisateurs/);
  assert.doesNotMatch(source, /utilisateur_projets/);
});
