import test from "node:test";
import assert from "node:assert/strict";
import {
  ecritureVisiblePourProjets,
  filtrerAxesProjet,
  lecteurLimiteAuxProjets,
  projetAutorise,
} from "./droits-projets-regles.ts";

test("seul le lecteur est limité aux projets affectés", () => {
  assert.equal(lecteurLimiteAuxProjets("consultation"), true);
  assert.equal(lecteurLimiteAuxProjets("administrateur"), false);
  assert.equal(lecteurLimiteAuxProjets("validateur"), false);
  assert.equal(lecteurLimiteAuxProjets("saisie"), false);
  assert.equal(lecteurLimiteAuxProjets("tresorerie"), false);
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
