/**
 * Règlement dans la devise de l’obligation. La conversion est une pièce de change séparée.
 * Run: node --test src/lib/reglement-croise.test.mjs
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildLignesReglement,
  estCompteEmpruntOuPret,
  estCompteReglementAvecEcartChange,
  isBalancedNatifParDevise,
  isBalancedContrevaleurCdf,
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

  it("dette fournisseur USD : perte sur 676, coût historique soldé", () => {
    const built = buildLignesReglement({
      compteContrepartieId: "401",
      compteTresoId: "521",
      comptePerteChangeId: "676",
      compteGainChangeId: "776",
      numeroContrepartie: "401000",
      soldeUsdDebitMoinsCredit: -100,
      contrevaleurDebitMoinsCredit: -230000,
      sens: "PAIEMENT",
      montantObligation: 100,
      deviseObligation: "USD",
      montantCdf: 0,
      montantUsd: 100,
      tauxDirectionUsd: 2400,
    });
    assert.equal(built.lignes.length, 4);
    assert.equal(built.ecartChangeCdf, 10000);
    const perte = built.lignes.find((l) => l.compteId === "676");
    const ajustement = built.lignes.find(
      (l) => l.compteId === "401" && l.devise === "CDF"
    );
    assert.equal(perte?.debit, 10000);
    assert.equal(ajustement?.credit, 10000);
    assert.equal(
      built.lignes.some((l) => l.compteId === "656" || l.compteId === "756"),
      false
    );
    assert.equal(isBalancedNatifParDevise(built.lignes), true);
    assert.equal(isBalancedContrevaleurCdf(built.lignes), true);
  });

  it("créance client USD : gain sur 776", () => {
    const built = buildLignesReglement({
      compteContrepartieId: "412",
      compteTresoId: "521",
      comptePerteChangeId: "676",
      compteGainChangeId: "776",
      numeroContrepartie: "412000",
      soldeUsdDebitMoinsCredit: 100,
      contrevaleurDebitMoinsCredit: 230000,
      sens: "ENCAISSEMENT",
      montantObligation: 100,
      deviseObligation: "USD",
      montantCdf: 0,
      montantUsd: 100,
      tauxDirectionUsd: 2400,
    });
    const gain = built.lignes.find((l) => l.compteId === "776");
    assert.equal(built.lignes.length, 4);
    assert.equal(gain?.credit, 10000);
    assert.equal(isBalancedNatifParDevise(built.lignes), true);
  });

  it("fonds 462 : règlement sans 676 ni 776", () => {
    assert.equal(estCompteReglementAvecEcartChange("462000"), false);
    const built = buildLignesReglement({
      compteContrepartieId: "462",
      compteTresoId: "521",
      comptePerteChangeId: "676",
      compteGainChangeId: "776",
      numeroContrepartie: "462000",
      soldeUsdDebitMoinsCredit: -100,
      contrevaleurDebitMoinsCredit: -230000,
      sens: "PAIEMENT",
      montantObligation: 100,
      deviseObligation: "USD",
      montantCdf: 0,
      montantUsd: 100,
      tauxDirectionUsd: 2400,
    });
    assert.equal(built.lignes.length, 2);
    assert.equal(built.ecartChangeCdf, 0);
  });
});

describe("règlement d’emprunt ou de prêt en devises", () => {
  it("reconnaît les emprunts et les prêts de l’annexe", () => {
    assert.equal(estCompteEmpruntOuPret("188000"), true);
    assert.equal(estCompteEmpruntOuPret("182000"), true);
    assert.equal(estCompteEmpruntOuPret("271000"), true);
    assert.equal(estCompteEmpruntOuPret("272100"), true);
    assert.equal(estCompteEmpruntOuPret("401000"), false);
    assert.equal(estCompteEmpruntOuPret("162000"), false);
    assert.equal(estCompteEmpruntOuPret("412000"), false);
    assert.equal(estCompteReglementAvecEcartChange("401000"), true);
    assert.equal(estCompteReglementAvecEcartChange("412000"), true);
    assert.equal(estCompteReglementAvecEcartChange("422000"), true);
    assert.equal(estCompteReglementAvecEcartChange("188000"), true);
    assert.equal(estCompteReglementAvecEcartChange("162000"), false);
    assert.equal(estCompteReglementAvecEcartChange("478110"), false);
  });

  it("remboursement d’emprunt USD : perte sur 676, coût historique soldé", () => {
    const built = buildLignesReglement({
      compteContrepartieId: "188",
      compteTresoId: "521",
      comptePerteChangeId: "676",
      compteGainChangeId: "776",
      numeroContrepartie: "188000",
      soldeUsdDebitMoinsCredit: -100,
      contrevaleurDebitMoinsCredit: -230000,
      sens: "PAIEMENT",
      montantObligation: 100,
      deviseObligation: "USD",
      montantCdf: 0,
      montantUsd: 100,
      tauxDirectionUsd: 2400,
    });
    assert.equal(built.lignes.length, 4);
    assert.equal(built.ecartChangeCdf, 10000);
    const perte = built.lignes.find((l) => l.compteId === "676");
    const ajustement = built.lignes.find(
      (l) => l.compteId === "188" && l.devise === "CDF"
    );
    assert.equal(perte?.debit, 10000);
    assert.equal(ajustement?.credit, 10000);
    assert.equal(isBalancedNatifParDevise(built.lignes), true);
    assert.equal(isBalancedContrevaleurCdf(built.lignes), true);
  });

  it("remboursement d’emprunt USD : gain sur 776", () => {
    const built = buildLignesReglement({
      compteContrepartieId: "188",
      compteTresoId: "521",
      comptePerteChangeId: "676",
      compteGainChangeId: "776",
      numeroContrepartie: "182000",
      soldeUsdDebitMoinsCredit: -100,
      contrevaleurDebitMoinsCredit: -230000,
      sens: "PAIEMENT",
      montantObligation: 100,
      deviseObligation: "USD",
      montantCdf: 0,
      montantUsd: 100,
      tauxDirectionUsd: 2200,
    });
    const gain = built.lignes.find((l) => l.compteId === "776");
    const ajustement = built.lignes.find(
      (l) => l.compteId === "188" && l.devise === "CDF"
    );
    assert.equal(gain?.credit, 10000);
    assert.equal(ajustement?.debit, 10000);
    assert.equal(isBalancedNatifParDevise(built.lignes), true);
  });

  it("encaissement d’un prêt USD : gain sur 776", () => {
    const built = buildLignesReglement({
      compteContrepartieId: "271",
      compteTresoId: "521",
      comptePerteChangeId: "676",
      compteGainChangeId: "776",
      numeroContrepartie: "271000",
      soldeUsdDebitMoinsCredit: 100,
      contrevaleurDebitMoinsCredit: 230000,
      sens: "ENCAISSEMENT",
      montantObligation: 100,
      deviseObligation: "USD",
      montantCdf: 0,
      montantUsd: 100,
      tauxDirectionUsd: 2400,
    });
    const gain = built.lignes.find((l) => l.compteId === "776");
    assert.equal(built.lignes.length, 4);
    assert.equal(gain?.credit, 10000);
    assert.equal(isBalancedNatifParDevise(built.lignes), true);
  });

  it("même cours : pas de ligne 676 ni 776", () => {
    const built = buildLignesReglement({
      compteContrepartieId: "188",
      compteTresoId: "521",
      comptePerteChangeId: "676",
      compteGainChangeId: "776",
      numeroContrepartie: "188000",
      soldeUsdDebitMoinsCredit: -100,
      contrevaleurDebitMoinsCredit: -230000,
      sens: "PAIEMENT",
      montantObligation: 100,
      deviseObligation: "USD",
      montantCdf: 0,
      montantUsd: 100,
      tauxDirectionUsd: 2300,
    });
    assert.equal(built.lignes.length, 2);
    assert.equal(built.ecartChangeCdf, 0);
  });

  it("tirage d’emprunt : pas d’écart, le coût naît au cours du jour", () => {
    const built = buildLignesReglement({
      compteContrepartieId: "188",
      compteTresoId: "521",
      comptePerteChangeId: "676",
      compteGainChangeId: "776",
      numeroContrepartie: "188000",
      soldeUsdDebitMoinsCredit: 0,
      contrevaleurDebitMoinsCredit: 0,
      sens: "ENCAISSEMENT",
      montantObligation: 100,
      deviseObligation: "USD",
      montantCdf: 0,
      montantUsd: 100,
      tauxDirectionUsd: 2400,
    });
    assert.equal(built.lignes.length, 2);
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
