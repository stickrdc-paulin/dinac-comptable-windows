import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { filtrerEcrituresParAxes, filtresActifs } from "./filtre-axes.ts";

const bailleurA = "bail-a";
const bailleurB = "bail-b";
const ecritures = [
  {
    id: "e1",
    lignes: [
      { compte_id: "c1", debit: 80, credit: 0, axe_bailleur_id: bailleurA },
      { compte_id: "c2", debit: 0, credit: 80, axe_bailleur_id: bailleurA },
    ],
  },
  {
    id: "e2",
    lignes: [
      { compte_id: "c1", debit: 15, credit: 0, axe_bailleur_id: bailleurB },
      { compte_id: "c2", debit: 0, credit: 15, axe_bailleur_id: bailleurB },
    ],
  },
];

describe("filtres d’axes locaux", () => {
  it("laisse toutes les écritures sans filtre", () => {
    assert.equal(filtresActifs({}), false);
    assert.equal(filtrerEcrituresParAxes(ecritures, {}).length, 2);
  });

  it("ne garde que les lignes du bailleur demandé", () => {
    const out = filtrerEcrituresParAxes(ecritures, { bailleur: bailleurA });
    assert.equal(out.length, 1);
    assert.equal(out[0].id, "e1");
  });
});
