import test from "node:test";
import assert from "node:assert/strict";
import {
  disponibleApresLignes,
  formatMontantDevise,
  soldeApresLignes,
} from "./currency.ts";

test("paiement 200 USD : USD baisse, CDF inchangé, 0,00 si zéro", () => {
  const apres = disponibleApresLignes({
    compteId: "bq",
    soldeCdf: 6900999750,
    soldeUsd: 300000,
    lignes: [
      { compteId: "401100", debit: 200, credit: 0, devise: "USD" },
      { compteId: "bq", debit: 0, credit: 200, devise: "USD" },
    ],
  });
  assert.equal(apres.cdf, 6900999750);
  assert.equal(apres.usd, 299800);
  assert.equal(
    formatMontantDevise(apres.usd, "USD"),
    formatMontantDevise(299800, "USD")
  );
  assert.match(formatMontantDevise(apres.usd, "USD"), /299.800,00 USD/);
  assert.equal(formatMontantDevise(0, "CDF"), "0,00 CDF");
});

test("encaissement USD augmente le disponible USD", () => {
  const apres = disponibleApresLignes({
    compteId: "bq",
    soldeCdf: 1000,
    soldeUsd: 50,
    lignes: [{ compteId: "bq", debit: 25, credit: 0, devise: "USD" }],
  });
  assert.equal(apres.cdf, 1000);
  assert.equal(apres.usd, 75);
});

test("change USD vers CDF met à jour les deux devises", () => {
  const apres = disponibleApresLignes({
    compteId: "bq",
    soldeCdf: 1000,
    soldeUsd: 100,
    lignes: [
      { compteId: "bq", debit: 0, credit: 10, devise: "USD" },
      { compteId: "bq", debit: 23000, credit: 0, devise: "CDF" },
    ],
  });
  assert.equal(apres.usd, 90);
  assert.equal(apres.cdf, 24000);
});

test("paiement qui vide l’USD laisse 0,00 USD", () => {
  const apres = disponibleApresLignes({
    compteId: "bq",
    soldeCdf: 0,
    soldeUsd: 200,
    lignes: [{ compteId: "bq", debit: 0, credit: 200, devise: "USD" }],
  });
  assert.equal(apres.cdf, 0);
  assert.equal(apres.usd, 0);
  assert.equal(
    `${formatMontantDevise(apres.cdf, "CDF")} · ${formatMontantDevise(apres.usd, "USD")}`,
    "0,00 CDF · 0,00 USD"
  );
});

test("16500 créditeur débité 100 USD : solde 300000 → 299900", () => {
  const apres = soldeApresLignes({
    compteId: "c16500",
    soldeCdf: 0,
    soldeUsd: 300000,
    sensSolde: "crediteur",
    lignes: [
      { compteId: "c16500", debit: 100, credit: 0, devise: "USD" },
      { compteId: "c101000", debit: 0, credit: 100, devise: "USD" },
    ],
  });
  assert.equal(apres.cdf, 0);
  assert.equal(apres.usd, 299900);
  assert.match(formatMontantDevise(apres.usd, "USD"), /299.900,00 USD/);
  assert.equal(formatMontantDevise(apres.cdf, "CDF"), "0,00 CDF");
});

test("101000 créditeur crédité 100 USD depuis 0 : solde 100, CDF inchangé", () => {
  const apres = soldeApresLignes({
    compteId: "c101000",
    soldeCdf: 0,
    soldeUsd: 0,
    sensSolde: "crediteur",
    lignes: [
      { compteId: "c16500", debit: 100, credit: 0, devise: "USD" },
      { compteId: "c101000", debit: 0, credit: 100, devise: "USD" },
    ],
  });
  assert.equal(apres.cdf, 0);
  assert.equal(apres.usd, 100);
  assert.equal(formatMontantDevise(apres.usd, "USD"), "100,00 USD");
});

test("compte débiteur (charge) au débit augmente le solde", () => {
  const apres = soldeApresLignes({
    compteId: "c601",
    soldeCdf: 0,
    soldeUsd: 0,
    sensSolde: "debiteur",
    lignes: [{ compteId: "c601", debit: 50, credit: 0, devise: "CDF" }],
  });
  assert.equal(apres.cdf, 50);
  assert.equal(apres.usd, 0);
});
