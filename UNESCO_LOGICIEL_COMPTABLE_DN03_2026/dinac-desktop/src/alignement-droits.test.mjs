import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  droitsJournauxCharges,
  journalPorteOuvert,
  journauxAutorisesSaisie,
  journauxVisiblesConsultation,
  journauxVisiblesSaisie,
} from "./alignement.ts";

const journaux = [
  { code: "VE", libelle: "Ventes" },
  { code: "AC", libelle: "Achats" },
  { code: "BQ", libelle: "Banque" },
  { code: "CA", libelle: "Caisse" },
  { code: "MM", libelle: "Mobile Money" },
  { code: "OD", libelle: "Opérations diverses" },
  { code: "AN", libelle: "Reports à-nouveaux" },
  { code: "SA", libelle: "Salaires" },
];

describe("droits de journal locaux", () => {
  it("ferme la saisie tant que les droits ne sont pas lus", () => {
    assert.equal(droitsJournauxCharges(null, "saisie"), false);
    assert.deepEqual(journauxAutorisesSaisie(journaux, null, "saisie"), []);
    assert.equal(journalPorteOuvert("OD", null, "saisie"), false);
  });

  it("liste les journaux réels et ajoute un journal créé ensuite", () => {
    assert.deepEqual(
      journauxVisiblesSaisie(journaux).map((j) => j.code),
      ["BQ", "CA", "MM", "OD", "AN", "SA"]
    );
  });

  it("garde en consultation les journaux historiques", () => {
    assert.deepEqual(
      journauxVisiblesConsultation(journaux).map((j) => j.code),
      ["BQ", "CA", "MM", "OD", "AN", "AC", "SA", "VE"]
    );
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
    const droits = { restreint: true, journaux: ["BQ"] };
    assert.deepEqual(
      journauxAutorisesSaisie(journaux, droits, "saisie").map((j) => j.code),
      ["BQ"]
    );
    assert.equal(journalPorteOuvert("OD", droits, "saisie"), false);
    assert.equal(journalPorteOuvert("BQ", droits, "saisie"), true);
  });

  it("rouvre les journaux réels si la lecture n’est pas restrictive", () => {
    const droits = { restreint: false, journaux: [] };
    assert.equal(journalPorteOuvert("CA", droits, "saisie"), true);
    assert.equal(
      journauxAutorisesSaisie(journaux, droits, "saisie").some((j) => j.code === "SA"),
      true
    );
  });
});
