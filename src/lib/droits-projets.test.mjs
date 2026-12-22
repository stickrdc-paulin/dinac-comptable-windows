import test from "node:test";
import assert from "node:assert/strict";
import {
  ecritureVisiblePourProjets,
  filtrerAxesProjet,
  filtrerBrouillardPourProjets,
  pieceSalaireOrganisationVisible,
  projetAutorise,
  roleLimiteAuxProjets,
  salaireSuiviVisible,
} from "./droits-projets-regles.ts";

test("tout rôle sauf l’administrateur est limité aux projets affectés", () => {
  assert.equal(roleLimiteAuxProjets("administrateur"), false);
  assert.equal(roleLimiteAuxProjets("consultation"), true);
  assert.equal(roleLimiteAuxProjets("validateur"), true);
  assert.equal(roleLimiteAuxProjets("saisie"), true);
  assert.equal(roleLimiteAuxProjets("tresorerie"), true);
  assert.equal(roleLimiteAuxProjets("autre"), true);
});

test("une restriction vide ne montre aucun projet", () => {
  assert.equal(projetAutorise([], "p1"), false);
  assert.equal(filtrerAxesProjet([{ id: "p1", type_axe: "projet" }], []).length, 0);
  assert.equal(ecritureVisiblePourProjets([{ axe_projet_id: "p1" }], []), false);
});

test("un projet non affecté reste invisible, même par identifiant", () => {
  const ids = ["p1"];
  assert.equal(projetAutorise(ids, "p1"), true);
  assert.equal(projetAutorise(ids, "p2"), false);
  assert.equal(projetAutorise(ids, ""), false);
  assert.equal(projetAutorise(null, "p2"), true);
  assert.equal(projetAutorise([], "p1"), false);
});

test("la liste des axes ne garde que les projets affectés", () => {
  const axes = [
    { id: "p1", type_axe: "projet" },
    { id: "p2", type_axe: "projet" },
    { id: "f1", type_axe: "fonds" },
  ];
  assert.deepEqual(
    filtrerAxesProjet(axes, ["p1"]).map((a) => a.id),
    ["p1", "f1"]
  );
  assert.equal(filtrerAxesProjet(axes, null).length, 3);
});

test("le personnel d’organisation reste visible, un autre projet non", () => {
  assert.equal(salaireSuiviVisible(null, null), true);
  assert.equal(salaireSuiviVisible(["p1"], null), true);
  assert.equal(salaireSuiviVisible(["p1"], "p1"), true);
  assert.equal(salaireSuiviVisible(["p1"], "p2"), false);
  assert.equal(salaireSuiviVisible([], null), false);
});

test("une pièce qui touche un projet non affecté ne fuit pas", () => {
  assert.equal(
    ecritureVisiblePourProjets([{ axe_projet_id: "p1" }], ["p1"]),
    true
  );
  assert.equal(
    ecritureVisiblePourProjets(
      [{ axe_projet_id: "p1" }, { axe_projet_id: "p2" }],
      ["p1"]
    ),
    false
  );
  assert.equal(ecritureVisiblePourProjets([{ axe_projet_id: null }], ["p1"]), false);
  assert.equal(ecritureVisiblePourProjets([{ axe_projet_id: "p2" }], null), true);
});

test("le salaire d’organisation sans projet reste visible, une autre pièce sans projet non", () => {
  const salaire = [
    { axe_projet_id: null, numero: "641000", classe: 6 },
    { axe_projet_id: null, numero: "521000", classe: 5 },
  ];
  assert.equal(pieceSalaireOrganisationVisible(salaire, ["p1"]), true);
  assert.equal(ecritureVisiblePourProjets(salaire, ["p1"]), true);
  assert.equal(pieceSalaireOrganisationVisible(salaire, []), false);
  assert.equal(
    filtrerBrouillardPourProjets([{ lignes: salaire }], ["p1"]).length,
    1
  );
  assert.equal(
    ecritureVisiblePourProjets(
      [
        { axe_projet_id: null, numero: "601000", classe: 6 },
        { axe_projet_id: null, numero: "521000", classe: 5 },
      ],
      ["p1"]
    ),
    false
  );
});
