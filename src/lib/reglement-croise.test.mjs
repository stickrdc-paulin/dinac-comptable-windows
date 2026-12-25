/**
 * Règlement dans la devise de l’obligation. La conversion est une pièce de change séparée.
 * Run: node --test src/lib/reglement-croise.test.mjs
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildLignesReglement,
  isBalancedNatifParDevise,
  usdPourCouvrirCdf,
} from "./currency.ts";

const ids = {
  compteContrepartieId: "641",
  compteTresoId: "521",
  tauxDirectionUsd: 2300,
};

describe("règlement même devise", () => {
  it("salaire CDF payé en CDF : 2 lignes, natif équilibré", () => {
    const built = buildLignesReglement({
      ...ids,
      sens: "PAIEMENT",
      montantObligation: 150000,
      deviseObligation: "CDF",
      montantCdf: 150000,
      montantUsd: 0,
    });
    assert.equal(built.lignes.length, 2);
    assert.equal(built.mixteOuCroise, false);
    assert.equal(isBalancedNatifParDevise(built.lignes), true);
  });
});

describe("conversion séparée", () => {
  it("refuse un salaire CDF payé en USD dans la pièce de règlement", () => {
    const { montantUsd, residuCdf } = usdPourCouvrirCdf(150000, 2300);
    assert.throws(
      () =>
        buildLignesReglement({
          ...ids,
          sens: "PAIEMENT",
          montantObligation: 150000,
          deviseObligation: "CDF",
          montantCdf: residuCdf > 0.009 ? residuCdf : 0,
          montantUsd,
        }),
      /CONVERSION_CHANGE_SEPAREE/
    );
  });

  it("refuse une dette USD payée en CDF dans la pièce de règlement", () => {
    assert.throws(
      () =>
        buildLignesReglement({
          ...ids,
          compteContrepartieId: "401",
          sens: "PAIEMENT",
          montantObligation: 100,
          deviseObligation: "USD",
          montantCdf: 230000,
          montantUsd: 0,
        }),
      /CONVERSION_CHANGE_SEPAREE/
    );
  });

  it("refuse un paiement mixte CDF + USD", () => {
    assert.throws(
      () =>
        buildLignesReglement({
          ...ids,
          compteContrepartieId: "401",
          sens: "PAIEMENT",
          montantObligation: 230000,
          deviseObligation: "CDF",
          montantCdf: 115000,
          montantUsd: 50,
        }),
      /CONVERSION_CHANGE_SEPAREE/
    );
  });
});
