import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { filtrerEcrituresParAxes, filtresActifs } = require("../electron/filtre-axes.cjs");

const fondsA = "fonds-a";
const fondsB = "fonds-b";
const ecritures = [
  {
    id: "e1",
    axe_fonds_id: fondsA,
    lignes: [
      { compte_id: "c1", debit: 100, credit: 0, axe_fonds_id: fondsA },
      { compte_id: "c2", debit: 0, credit: 100, axe_fonds_id: fondsA },
    ],
  },
  {
    id: "e2",
    lignes: [
      { compte_id: "c1", debit: 40, credit: 0, axe_fonds_id: fondsB },
      { compte_id: "c2", debit: 0, credit: 40, axe_fonds_id: fondsB },
    ],
  },
];

describe("filtres d’axes locaux", () => {
  it("laisse toutes les écritures sans filtre", () => {
    assert.equal(filtresActifs({}), false);
    assert.equal(filtrerEcrituresParAxes(ecritures, {}).length, 2);
  });

  it("ne garde que les lignes du fonds demandé", () => {
    const out = filtrerEcrituresParAxes(ecritures, { fonds: fondsA });
    assert.equal(out.length, 1);
    assert.equal(out[0].id, "e1");
    assert.equal(out[0].lignes.length, 2);
  });

  it("reprend le fonds de l’écriture si la ligne n’en a pas", () => {
    const out = filtrerEcrituresParAxes(
      [
        {
          id: "e3",
          axe_fonds_id: fondsA,
          lignes: [{ compte_id: "c1", debit: 10, credit: 0 }],
        },
      ],
      { fonds: fondsA }
    );
    assert.equal(out.length, 1);
  });
});
