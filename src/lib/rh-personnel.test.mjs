import test from "node:test";
import assert from "node:assert/strict";
import {
  LIBELLE_PERSONNEL_ORGANISATION,
  libelleAffectationPersonnel,
  personnelVisible,
  pieceSalaireOrganisation,
  refusPaiementPersonnel,
  refusPaiementsMelanges,
  REFUS_POSE_PAIEMENT_ORGANISATION,
} from "./rh-personnel.ts";

test("sans projet, l’affectation est le personnel de l’organisation", () => {
  assert.equal(libelleAffectationPersonnel(null), LIBELLE_PERSONNEL_ORGANISATION);
  assert.equal(libelleAffectationPersonnel("P1 — Santé"), "P1 — Santé");
});

test("le personnel d’organisation reste visible, un autre projet non", () => {
  assert.equal(personnelVisible(["p1"], null), true);
  assert.equal(personnelVisible(["p1"], "p1"), true);
  assert.equal(personnelVisible(["p1"], "p2"), false);
  assert.equal(personnelVisible(null, "p2"), true);
  assert.equal(personnelVisible([], null), false);
  assert.equal(personnelVisible([], "p1"), false);
});

test("une pièce de salaire sans projet se reconnaît à la trésorerie et au 641", () => {
  assert.equal(
    pieceSalaireOrganisation({
      axeProjetId: null,
      lignes: [
        { numero: "661000", classe: 6 },
        { numero: "521000", classe: 5 },
      ],
    }),
    true
  );
  assert.equal(
    pieceSalaireOrganisation({
      axeProjetId: "p1",
      lignes: [
        { numero: "661000", classe: 6 },
        { numero: "521000", classe: 5 },
      ],
    }),
    false
  );
  assert.equal(
    pieceSalaireOrganisation({
      axeProjetId: null,
      lignes: [
        { numero: "601000", classe: 6 },
        { numero: "521000", classe: 5 },
      ],
    }),
    false
  );
});

test("le paiement de projet exige le projet de la fiche", () => {
  assert.equal(
    refusPaiementPersonnel({
      projetFiche: "p1",
      lignes: [{ axeProjetId: "p1" }, { axeProjetId: "p1" }],
    }),
    null
  );
  assert.match(
    String(
      refusPaiementPersonnel({
        projetFiche: "p1",
        lignes: [{ axeProjetId: "p2" }],
      })
    ),
    /projet de la fiche/
  );
});

test("le paiement d’organisation n’est pas imputé à un projet", () => {
  assert.equal(
    refusPaiementPersonnel({
      projetFiche: null,
      lignes: [{ axeProjetId: null }],
    }),
    null
  );
  assert.match(
    String(
      refusPaiementPersonnel({
        projetFiche: null,
        lignes: [{ axeProjetId: "p1" }],
      })
    ),
    /organisation/
  );
});

test("le refus de pose du personnel d’organisation nomme l’ordonnateur et le validateur", () => {
  assert.match(REFUS_POSE_PAIEMENT_ORGANISATION, /ordonnateur/);
  assert.match(REFUS_POSE_PAIEMENT_ORGANISATION, /validateur/);
  assert.match(REFUS_POSE_PAIEMENT_ORGANISATION, /préparateur/);
});

test("un paiement ne mélange pas deux affectations", () => {
  assert.equal(refusPaiementsMelanges([null, null]), null);
  assert.equal(refusPaiementsMelanges(["p1", "p1"]), null);
  assert.match(String(refusPaiementsMelanges(["p1", null])), /mélange/);
  assert.match(String(refusPaiementsMelanges(["p1", "p2"])), /mélange/);
});
