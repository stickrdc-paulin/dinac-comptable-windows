import test from "node:test";
import assert from "node:assert/strict";
import { journalAutorise, journauxDepuisDroit, porteJournalDroit } from "./droits-journaux.ts";

test("les alias historiques restent lisibles", () => {
  assert.equal(porteJournalDroit("OI"), "TR");
  assert.equal(porteJournalDroit("ET"), "VE");
  assert.deepEqual(journauxDepuisDroit("TR"), ["BQ", "CA", "MM"]);
  assert.deepEqual(journauxDepuisDroit("BQ"), ["BQ"]);
});

test("sans restriction, le préparateur ouvre les journaux réels", () => {
  assert.equal(journalAutorise("saisie", null, "BQ"), true);
  assert.equal(journalAutorise("saisie", [], "OD"), true);
  assert.equal(journalAutorise("saisie", null, "SA"), true);
  assert.equal(journalAutorise("saisie", null, "AN"), false);
});

test("une restriction n’ouvre que les journaux cochés", () => {
  assert.equal(journalAutorise("saisie", ["BQ", "OD"], "BQ"), true);
  assert.equal(journalAutorise("saisie", ["BQ", "OD"], "CA"), false);
  assert.equal(journalAutorise("saisie", ["TR"], "BQ"), true);
  assert.equal(journalAutorise("saisie", ["OD"], "SA"), false);
});

test("l’ordonnateur n’est pas limité par journal", () => {
  assert.equal(journalAutorise("administrateur", ["BQ"], "OD"), true);
  assert.equal(journalAutorise("validateur", null, "AN"), true);
});
