import test from "node:test";
import assert from "node:assert/strict";
import {
  comparerValeursTri,
  prochainTriTableau,
  trierTableau,
} from "./tri-tableau.ts";

test("premier clic sur un montant part du plus grand ; second clic inverse", () => {
  const premier = prochainTriTableau(null, "montant", "desc");
  assert.deepEqual(premier, { cle: "montant", sens: "desc" });
  const inverse = prochainTriTableau(premier, "montant", "desc");
  assert.deepEqual(inverse, { cle: "montant", sens: "asc" });
});

test("montants CDF et USD se trient sans perdre la devise affichée", () => {
  const lignes = [
    { id: "a", montant: 10, devise: "USD" },
    { id: "b", montant: 0, devise: "CDF" },
    { id: "c", montant: 150, devise: "CDF" },
  ];
  const desc = trierTableau(lignes, { cle: "montant", sens: "desc" }, (l) => l.montant);
  assert.deepEqual(
    desc.map((l) => l.id),
    ["c", "a", "b"]
  );
  assert.equal(desc[1].devise, "USD");
  assert.equal(desc[2].montant, 0);
});

test("zéro numérique reste avant un montant positif en ordre croissant", () => {
  assert.equal(comparerValeursTri(0, 12.5) < 0, true);
  assert.equal(comparerValeursTri("0,00 CDF", "1 000,00 CDF") < 0, true);
});

test("dates JJ/MM/AAAA et ISO se trient comme des dates", () => {
  assert.equal(comparerValeursTri("01/01/2026", "19/12/2026") < 0, true);
  assert.equal(comparerValeursTri("2026-01-01", "2026-12-19") < 0, true);
});
