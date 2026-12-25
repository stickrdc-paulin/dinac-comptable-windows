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
  it("salaire CDF payé en USD : trésorerie USD, contrevaleur, sans 776 ni position", () => {
    const { montantUsd, residuCdf } = usdPourCouvrirCdf(150000, 2300);
    const built = buildLignesReglement({
      ...ids,
      sens: "PAIEMENT",
      montantObligation: 150000,
      deviseObligation: "CDF",
      montantCdf: residuCdf > 0.009 ? residuCdf : 0,
      montantUsd,
    });
    assert.equal(built.lignes.length, residuCdf > 0.009 ? 3 : 2);
    assert.equal(
      built.lignes.some((l) => l.compteId === "776000" || l.compteId === "676000"),
      false
    );
    assert.equal(
      built.lignes.some((l) => l.compteId === "478100" || l.compteId === "478200"),
      false
    );
    assert.equal(isBalancedNatifParDevise(built.lignes), false);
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
    assert.equal(isBalancedNatifParDevise(built.lignes), false);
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
    assert.equal(built.lignes.length, 3);
    assert.equal(isBalancedNatifParDevise(built.lignes), false);
    assert.equal(isBalancedContrevaleurCdf(built.lignes), true);
  });

  it("encaissement vente USD reçu en CDF", () => {
    const built = buildLignesReglement({
      ...ids,
      compteContrepartieId: "462",
      sens: "ENCAISSEMENT",
      montantObligation: 100,
      deviseObligation: "USD",
      montantCdf: 230000,
      montantUsd: 0,
    });
    assert.equal(isBalancedNatifParDevise(built.lignes), false);
    assert.equal(isBalancedContrevaleurCdf(built.lignes), true);
    const produit = built.lignes.find((l) => l.compteId === "462");
    assert.equal(produit.credit, 100);
    assert.equal(produit.devise, "USD");
  });

  it("un règlement croisé n’ajoute aucune position", () => {
    assert.deepEqual(
      lignesPositionsChangeReglement({
        ...ids,
        sens: "PAIEMENT",
        montantObligation: 100,
        deviseObligation: "USD",
        montantCdf: 230000,
        montantUsd: 0,
      }),
      []
    );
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
