import test from "node:test";
import assert from "node:assert/strict";
import { journalAutorise, porteJournalDroit } from "./droits-journaux.ts";

test("les codes banque caisse et mobile money ouvrent les opérations internes", () => {
  assert.equal(porteJournalDroit("BQ"), "TR");
  assert.equal(porteJournalDroit("OI"), "TR");
  assert.equal(porteJournalDroit("ET"), "VE");
  assert.equal(porteJournalDroit("ST"), "AC");
});

test("sans restriction, le préparateur garde tous les journaux de saisie", () => {
  assert.equal(journalAutorise("saisie", null, "VE"), true);
  assert.equal(journalAutorise("saisie", [], "OD"), true);
});

test("une restriction n’ouvre que les journaux cochés", () => {
  assert.equal(journalAutorise("saisie", ["VE", "OD"], "ET"), true);
  assert.equal(journalAutorise("saisie", ["VE", "OD"], "AC"), false);
  assert.equal(journalAutorise("saisie", ["TR"], "BQ"), true);
});

test("l’ordonnateur n’est pas limité par journal", () => {
  assert.equal(journalAutorise("administrateur", ["VE"], "OD"), true);
});
