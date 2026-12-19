/**
 * Équilibre natif par devise + pas de conversion auto à la saisie.
 * Run: node --test src/lib/currency-natif.test.mjs
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildLignesChange,
  buildLignesSommeUnique,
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
    compteChangeUsdId: "478100",
    compteChangeCdfId: "478200",
    compteGainId: "776000",
    comptePerteId: "676000",
    tauxAchatUsd: 2300,
    tauxVenteUsd: 2280,
  };

  it("USD → CDF : une pièce, 4 lignes, natif équilibré", () => {
    const built = buildLignesChange({
      ...ids,
      sens: "USD_VERS_CDF",
      montantSource: 100,
    });
    assert.equal(built.lignes.length, 4);
    assert.equal(built.montantCdf, 230000);
    assert.equal(built.lignes[0].credit, 100);
    assert.equal(built.lignes[0].devise, "USD");
    assert.equal(built.lignes[1].debit, 230000);
    assert.equal(built.lignes[1].devise, "CDF");
    assert.equal(isBalancedNatifParDevise(built.lignes), true);
  });

  it("CDF → USD : 5e ligne 776 si écart vente vs contrevaleur achat", () => {
    const built = buildLignesChange({
      ...ids,
      sens: "CDF_VERS_USD",
      montantSource: 228000,
    });
    assert.equal(built.montantUsd, 100);
    assert.ok(built.lignes.length >= 4);
    assert.equal(isBalancedNatifParDevise(built.lignes), true);
    const gain = built.lignes.find((l) => l.compteId === "776000");
    assert.ok(gain, "écart vente/achat → gain 776");
    assert.equal(gain.credit, 2000);
  });
});
