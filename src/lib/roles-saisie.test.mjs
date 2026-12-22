import test from "node:test";
import assert from "node:assert/strict";
import {
  canEcrireDirectement,
  canPayerPersonnelOrganisation,
  canProposerAvenantDepense,
  canSaisirEcritures,
  canValiderAvenantDepense,
  canValiderBrouillard,
  canValiderPaie,
} from "./roles.ts";

test("le validateur et l’ordonnateur peuvent écrire dans les livres", () => {
  assert.equal(canEcrireDirectement("validateur"), true);
  assert.equal(canEcrireDirectement("administrateur"), true);
});

test("le préparateur saisit, sans écriture directe", () => {
  assert.equal(canSaisirEcritures("saisie"), true);
  assert.equal(canEcrireDirectement("saisie"), false);
});

test("seul l’ordonnateur et le validateur valident le brouillard et la paie", () => {
  assert.equal(canValiderBrouillard("administrateur"), true);
  assert.equal(canValiderBrouillard("validateur"), true);
  assert.equal(canValiderBrouillard("saisie"), false);
  assert.equal(canValiderPaie("saisie"), false);
  assert.equal(canValiderPaie("validateur"), true);
  assert.equal(canValiderPaie("consultation"), false);
});

test("l’ordonnateur et le validateur paient le personnel de l’organisation, pas le préparateur", () => {
  assert.equal(canPayerPersonnelOrganisation("administrateur"), true);
  assert.equal(canPayerPersonnelOrganisation("validateur"), true);
  assert.equal(canPayerPersonnelOrganisation("saisie"), false);
  assert.equal(canPayerPersonnelOrganisation("tresorerie"), false);
  assert.equal(canPayerPersonnelOrganisation("consultation"), false);
});

test("l’ordonnateur valide l’avenant de dépense, le préparateur ne valide pas", () => {
  assert.equal(canProposerAvenantDepense("administrateur"), true);
  assert.equal(canProposerAvenantDepense("validateur"), true);
  assert.equal(canProposerAvenantDepense("saisie"), false);
  assert.equal(canValiderAvenantDepense("administrateur"), true);
  assert.equal(canValiderAvenantDepense("validateur"), false);
  assert.equal(canValiderAvenantDepense("saisie"), false);
});

test("le lecteur et le vérificateur ne saisissent pas", () => {
  assert.equal(canSaisirEcritures("consultation"), false);
  assert.equal(canEcrireDirectement("consultation"), false);
  assert.equal(canSaisirEcritures("tresorerie"), false);
  assert.equal(canEcrireDirectement("tresorerie"), false);
});
