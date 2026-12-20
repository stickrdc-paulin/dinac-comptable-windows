import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { filtreAxesDepuis, idAxeFiltre } from "./filtre-axes.ts";

describe("filtres analytiques", () => {
  it("ignore les valeurs vides", () => {
    assert.equal(idAxeFiltre(""), null);
    assert.equal(idAxeFiltre("  "), null);
    assert.deepEqual(filtreAxesDepuis({}), {
      axeProjetId: null,
      axeFondsId: null,
      axeBailleurId: null,
    });
  });

  it("conserve projet, fonds et bailleur séparément", () => {
    assert.deepEqual(
      filtreAxesDepuis({
        axeProjetId: "p1",
        axeFondsId: "f1",
        axeBailleurId: "b1",
      }),
      { axeProjetId: "p1", axeFondsId: "f1", axeBailleurId: "b1" }
    );
  });
});
