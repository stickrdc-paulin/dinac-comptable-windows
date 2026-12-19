/**
 * Règlements croisés / mixtes au taux direction, sans 776.
 * Run: node --test src/lib/reglement-croise.test.mjs
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildLignesReglement,
  isBalancedNatifParDevise,
  isBalancedContrevaleurCdf,
  lignesPositionsChangeReglement,
  usdPourCouvrirCdf,
} from "./currency.ts";

const ids = {
  compteContrepartieId: "641",
  compteTresoId: "521",
  compteChangeUsdId: "478100",
  compteChangeCdfId: "478200",
  tauxDirectionUsd: 2300,
};

describe("règlement même devise", () => {
  it("salaire CDF payé en CDF : 2 lignes, pas de 478", () => {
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

describe("règlement croisé salaire / fournisseur", () => {
  it("salaire CDF payé en USD : 4 lignes, natif + CV, sans 776", () => {
    const { montantUsd, residuCdf } = usdPourCouvrirCdf(150000, 2300);
    const built = buildLignesReglement({
      ...ids,
      sens: "PAIEMENT",
      montantObligation: 150000,
      deviseObligation: "CDF",
      montantCdf: residuCdf > 0.009 ? residuCdf : 0,
      montantUsd,
    });
    assert.ok(built.lignes.length >= 4);
    assert.equal(
      built.lignes.some((l) => l.compteId === "776000" || l.compteId === "676000"),
      false
    );
    assert.equal(isBalancedNatifParDevise(built.lignes), true);
    assert.equal(isBalancedContrevaleurCdf(built.lignes), true);
    const charge = built.lignes.find((l) => l.compteId === "641");
    assert.equal(charge.debit, 150000);
    assert.equal(charge.devise, "CDF");
  });

  it("dette USD fournisseur payée en CDF", () => {
    const built = buildLignesReglement({
      ...ids,
      compteContrepartieId: "401",
      sens: "PAIEMENT",
      montantObligation: 100,
      deviseObligation: "USD",
      montantCdf: 230000,
      montantUsd: 0,
    });
    assert.equal(built.mixteOuCroise, true);
    assert.equal(isBalancedNatifParDevise(built.lignes), true);
    assert.equal(isBalancedContrevaleurCdf(built.lignes), true);
    const dette = built.lignes.find((l) => l.compteId === "401");
    assert.equal(dette.debit, 100);
    assert.equal(dette.devise, "USD");
    const banque = built.lignes.find(
      (l) => l.compteId === "521" && l.devise === "CDF"
    );
    assert.equal(banque.credit, 230000);
  });

  it("paiement mixte CDF + USD d’une obligation CDF", () => {
    const built = buildLignesReglement({
      ...ids,
      compteContrepartieId: "401",
      sens: "PAIEMENT",
      montantObligation: 230000,
      deviseObligation: "CDF",
      montantCdf: 115000,
      montantUsd: 50,
    });
    assert.equal(built.lignes.length, 5);
    assert.equal(isBalancedNatifParDevise(built.lignes), true);
    assert.equal(isBalancedContrevaleurCdf(built.lignes), true);
  });

  it("encaissement vente USD reçu en CDF", () => {
    const built = buildLignesReglement({
      ...ids,
      compteContrepartieId: "701",
      sens: "ENCAISSEMENT",
      montantObligation: 100,
      deviseObligation: "USD",
      montantCdf: 230000,
      montantUsd: 0,
    });
    assert.equal(isBalancedNatifParDevise(built.lignes), true);
    const produit = built.lignes.find((l) => l.compteId === "701");
    assert.equal(produit.credit, 100);
    assert.equal(produit.devise, "USD");
  });

  it("positions 478 des montants ajoutés croisés, vides si même devise", () => {
    assert.deepEqual(
      lignesPositionsChangeReglement({
        ...ids,
        sens: "PAIEMENT",
        montantObligation: 100,
        deviseObligation: "USD",
        montantCdf: 0,
        montantUsd: 100,
      }),
      []
    );
    const positions = lignesPositionsChangeReglement({
      ...ids,
      sens: "PAIEMENT",
      montantObligation: 100,
      deviseObligation: "USD",
      montantCdf: 230000,
      montantUsd: 0,
    });
    assert.equal(positions?.length, 2);
    assert.equal(positions?.[0].compteId, "478100");
    assert.equal(positions?.[0].credit, 100);
    assert.equal(positions?.[1].compteId, "478200");
    assert.equal(positions?.[1].debit, 230000);
  });

  it("refuse un mixte qui ne couvre pas l’obligation", () => {
    assert.throws(
      () =>
        buildLignesReglement({
          ...ids,
          sens: "PAIEMENT",
          montantObligation: 230000,
          deviseObligation: "CDF",
          montantCdf: 1000,
          montantUsd: 10,
        }),
      /REGLEMENT_MONTANTS_INCOHERENTS/
    );
  });
});
