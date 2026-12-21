import test from "node:test";
import assert from "node:assert/strict";
import {
  bailleurAppartientAuProjet,
  bailleursProposesPourProjet,
  idBailleurSiUniqueProjet,
  projetAUnBailleur,
  projetsOperationnels,
} from "./projet-bailleurs-regles.ts";

const liens = [
  { axe_projet_id: "p1", axe_bailleur_id: "unesco" },
  { axe_projet_id: "p1", axe_bailleur_id: "dinac" },
  { axe_projet_id: "p2", axe_bailleur_id: "dinac" },
];

test("un projet sans bailleur n’est pas opérationnel", () => {
  assert.equal(projetAUnBailleur(liens, "p3"), false);
  assert.deepEqual(
    projetsOperationnels([{ id: "p1" }, { id: "p3" }], liens).map((p) => p.id),
    ["p1"]
  );
});

test("le choix du projet ne propose que ses bailleurs", () => {
  const bailleurs = [
    { id: "unesco", code: "BAIL-UNESCO" },
    { id: "dinac", code: "BAIL-DINAC" },
    { id: "autre", code: "BAIL-AUTRE" },
  ];
  assert.deepEqual(
    bailleursProposesPourProjet(bailleurs, liens, "p2").map((b) => b.id),
    ["dinac"]
  );
  assert.deepEqual(
    bailleursProposesPourProjet(bailleurs, liens, "p1").map((b) => b.id),
    ["unesco", "dinac"]
  );
  assert.deepEqual(bailleursProposesPourProjet(bailleurs, liens, ""), []);
});

test("un seul bailleur du projet se préremplit, plusieurs non", () => {
  assert.equal(idBailleurSiUniqueProjet([{ id: "dinac" }]), "dinac");
  assert.equal(
    idBailleurSiUniqueProjet([{ id: "unesco" }, { id: "dinac" }]),
    ""
  );
  assert.equal(idBailleurSiUniqueProjet([]), "");
});

test("un bailleur hors projet est refusé", () => {
  assert.equal(bailleurAppartientAuProjet(liens, "p2", "dinac"), true);
  assert.equal(bailleurAppartientAuProjet(liens, "p2", "unesco"), false);
});
