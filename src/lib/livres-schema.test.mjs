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
  assert.match(source, /INSERT INTO exercices \(code, libelle, date_debut, date_fin, cloture, livre\)/);
  assert.match(source, /SELECT dinac_activer_rls_livre\('exercices'\)/);
  assert.match(source, /SELECT dinac_activer_rls_livre\('taux_change'\)|dinac_activer_rls_livre\('taux_change'\)/);
  assert.match(source, /dinac_activer_rls_livre\('rh_parametres'\)/);
  assert.match(source, /dinac_activer_rls_livre\('rh_bareme'\)/);
  assert.match(source, /FORCE ROW LEVEL SECURITY/);
  assert.match(source, /CREATE OR REPLACE VIEW exercices_livre/);
  assert.doesNotMatch(source, /WITH \(security_invoker/);
  assert.match(source, /OR e\.livre = dinac_livre_courant\(\)/);
  assert.match(source, /livre_declare/);
  assert.match(source, /LIVRE_REEL_REFUSE/);
  assert.match(source, /client_categorie IN \('windows', 'android'\)/);
  assert.match(source, /SELECT dinac_activer_rls_livre\('axes_analytiques'\)/);
  assert.match(source, /SELECT dinac_activer_rls_livre\('comptes'\)/);
  assert.match(source, /SELECT dinac_activer_rls_livre\('journaux'\)/);
  assert.match(source, /SELECT dinac_activer_rls_livre\('tiers'\)/);
  assert.match(source, /PERFORM dinac_activer_rls_livre\('rh_agents'\)/);
  assert.doesNotMatch(source, /type_axe <> 'projet'/);
  assert.doesNotMatch(source, /mot_de_passe/);
  assert.doesNotMatch(source, /UPDATE utilisateurs/);
  assert.doesNotMatch(source, /utilisateur_projets/);
});
