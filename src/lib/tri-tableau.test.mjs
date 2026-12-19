import test from "node:test";
import assert from "node:assert/strict";
import {
  comparerValeursTri,
  montantDeviseTri,
  prochainTriTableau,
  trierTableau,
} from "./tri-tableau.ts";

test("premier clic sur un montant part du plus grand ; second clic inverse", () => {
  const premier = prochainTriTableau(null, "montant", "desc");
  assert.deepEqual(premier, { cle: "montant", sens: "desc" });
  const inverse = prochainTriTableau(premier, "montant", "desc");
  assert.deepEqual(inverse, { cle: "montant", sens: "asc" });
});

test("montants CDF et USD se groupent par devise, puis par montant natif", () => {
  const lignes = [
    { id: "a", montant: 10, devise: "USD" },
    { id: "b", montant: 0, devise: "CDF" },
    { id: "c", montant: 150, devise: "CDF" },
  ];
  const lire = (l) => montantDeviseTri(l.montant, l.devise);
  const desc = trierTableau(lignes, { cle: "montant", sens: "desc" }, lire);
  assert.deepEqual(
    desc.map((l) => l.id),
    ["a", "c", "b"]
  );
  assert.equal(desc[0].devise, "USD");
  assert.equal(desc[2].montant, 0);
  const asc = trierTableau(lignes, { cle: "montant", sens: "asc" }, lire);
  assert.deepEqual(
    asc.map((l) => l.id),
    ["b", "c", "a"]
  );
});

test("1 000 USD ne passe pas avant 2 300 CDF par le seul nombre", () => {
  const lignes = [
    { id: "usd", montant: 1000, devise: "USD" },
    { id: "cdf", montant: 2300, devise: "CDF" },
    { id: "petit", montant: 0.3, devise: "CDF" },
  ];
  const lire = (l) => montantDeviseTri(l.montant, l.devise);
  const asc = trierTableau(lignes, { cle: "montant", sens: "asc" }, lire);
  assert.deepEqual(
    asc.map((l) => l.id),
    ["petit", "cdf", "usd"]
  );
  const desc = trierTableau(lignes, { cle: "montant", sens: "desc" }, lire);
  assert.deepEqual(
    desc.map((l) => l.id),
    ["usd", "cdf", "petit"]
  );
  assert.equal(comparerValeursTri("1 000,00 USD", "2 300,00 CDF") > 0, true);
  assert.equal(comparerValeursTri("0,00 CDF", "1 000,00 CDF") < 0, true);
});

test("zéro numérique reste avant un montant positif en ordre croissant", () => {
  assert.equal(comparerValeursTri(0, 12.5) < 0, true);
  assert.equal(comparerValeursTri("0,00 CDF", "1 000,00 CDF") < 0, true);
});

test("dates JJ/MM/AAAA et ISO se trient comme des dates", () => {
  assert.equal(comparerValeursTri("01/01/2026", "19/12/2026") < 0, true);
  assert.equal(comparerValeursTri("2026-01-01", "2026-12-19") < 0, true);
});
