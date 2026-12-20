import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  droitsJournauxCharges,
  journalPorteOuvert,
  journauxAutorisesSaisie,
  journauxVisiblesSaisie,
} from "./alignement.ts";

const journaux = [
  { code: "VE", libelle: "Entrées" },
  { code: "AC", libelle: "Sorties" },
  { code: "OI", libelle: "Internes" },
  { code: "OD", libelle: "Diverses" },
];

describe("droits de journal locaux", () => {
  it("ferme la saisie tant que les droits ne sont pas lus", () => {
    assert.equal(droitsJournauxCharges(null, "saisie"), false);
    assert.deepEqual(journauxAutorisesSaisie(journaux, null, "saisie"), []);
    assert.equal(journalPorteOuvert("OD", null, "saisie"), false);
  });

  it("laisse l’ordonnateur hors restriction même sans lecture", () => {
    assert.equal(droitsJournauxCharges(null, "administrateur"), true);
    assert.equal(
      journauxAutorisesSaisie(journaux, null, "administrateur").length,
      journauxVisiblesSaisie(journaux).length
    );
    assert.equal(journalPorteOuvert("OD", null, "administrateur"), true);
  });

  it("applique une restriction déjà lue", () => {
    const droits = { restreint: true, journaux: ["VE"] };
    assert.deepEqual(
      journauxAutorisesSaisie(journaux, droits, "saisie").map((j) => j.code),
      ["VE"]
    );
    assert.equal(journalPorteOuvert("OD", droits, "saisie"), false);
    assert.equal(journalPorteOuvert("VE", droits, "saisie"), true);
  });

  it("rouvre les quatre journaux si la lecture n’est pas restrictive", () => {
    const droits = { restreint: false, journaux: [] };
    assert.equal(
      journauxAutorisesSaisie(journaux, droits, "saisie").length,
      journauxVisiblesSaisie(journaux).length
    );
    assert.equal(journalPorteOuvert("AC", droits, "saisie"), true);
  });
});
