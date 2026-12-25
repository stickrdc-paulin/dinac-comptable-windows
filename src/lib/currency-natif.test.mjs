/**
 * Équilibre natif par devise + pas de conversion auto à la saisie.
 * Run: node --test src/lib/currency-natif.test.mjs
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildLignesChange,
  buildLignesSommeUnique,
  isBalancedContrevaleurCdf,
  isBalancedNatifParDevise,
} from "./currency.ts";

describe("saisie sans conversion auto", () => {
  it("refuse un mixte USD/CDF même si le CV équilibre", () => {
    assert.throws(
      () =>
        buildLignesSommeUnique({
          compteDebitId: "bq",
          compteCreditId: "fond",
          deviseDebit: "CDF",
          deviseCredit: "USD",
          montant: 100000,
          deviseSaisie: "USD",
          tauxAchatUsd: 2300,
        }),
      /DEVISES_MIXTES_INTERDITES/
    );
  });

  it("dépôt USD : même montant natif des deux côtés", () => {
    const built = buildLignesSommeUnique({
      compteDebitId: "bq",
      compteCreditId: "fond",
      deviseDebit: "USD",
      deviseCredit: "USD",
      montant: 100000,
      deviseSaisie: "USD",
      tauxAchatUsd: 2300,
    });
    assert.equal(built.conversion.appliquee, false);
    assert.equal(built.lignes[0].debit, 100000);
    assert.equal(built.lignes[0].devise, "USD");
    assert.equal(built.lignes[1].credit, 100000);
    assert.equal(built.lignes[1].devise, "USD");
    assert.equal(isBalancedNatifParDevise(built.lignes), true);
  });

  it("pièce historique convertie : natif déséquilibré", () => {
    assert.equal(
      isBalancedNatifParDevise([
        { debit: 230000000, credit: 0, devise: "CDF" },
        { debit: 0, credit: 100000, devise: "USD" },
      ]),
      false
    );
  });
});

describe("écriture de change", () => {
  const ids = {
    compteTresoId: "bq",
    tauxDirectionUsd: 2300,
  };

  it("USD → CDF : deux lignes de trésorerie, équilibre en contrevaleur", () => {
    const built = buildLignesChange({
      ...ids,
      sens: "USD_VERS_CDF",
      montantSource: 100,
    });
    assert.equal(built.lignes.length, 2);
    assert.equal(built.montantCdf, 230000);
    assert.equal(built.ecartCdf, 0);
    assert.equal(built.tauxApplique, 2300);
    assert.equal(built.lignes[0].credit, 100);
    assert.equal(built.lignes[0].devise, "USD");
    assert.equal(built.lignes[1].debit, 230000);
    assert.equal(built.lignes[1].devise, "CDF");
    assert.equal(
      built.lignes.some((l) => l.compteId === "478100" || l.compteId === "478200"),
      false
    );
    assert.equal(isBalancedNatifParDevise(built.lignes), false);
    assert.equal(isBalancedContrevaleurCdf(built.lignes), true);
  });

  it("CDF → USD : même cours du jour, sans position", () => {
    const built = buildLignesChange({
      ...ids,
      sens: "CDF_VERS_USD",
      montantSource: 230000,
    });
    assert.equal(built.montantUsd, 100);
    assert.equal(built.lignes.length, 2);
    assert.equal(built.ecartCdf, 0);
    assert.equal(isBalancedNatifParDevise(built.lignes), false);
  });
});
