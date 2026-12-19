import test from "node:test";
import assert from "node:assert/strict";
import {
  afficherBadgeContrepassation,
  estEcritureContrepassation,
  formatDateListe,
  listeMixteDevises,
  listeUsdSeul,
  totauxListeDepuisRow,
} from "./ecritures-liste.ts";

test("date liste JJ/MM/AAAA", () => {
  assert.equal(formatDateListe("2026-12-19"), "19/12/2026");
  assert.equal(formatDateListe("2026-01-01T00:00:00"), "01/01/2026");
});

test("contrepassation visible via libellé ou pièce", () => {
  assert.equal(
    estEcritureContrepassation(
      "Contrepassation quote-part 702 orpheline",
      "CP-N702-ORPHELINE-2026-12-19"
    ),
    true
  );
  assert.equal(
    estEcritureContrepassation("Annulation AC n°2 pièce 88", "CP-88-BRIQUE"),
    true
  );
  assert.equal(
    estEcritureContrepassation("achat brique", "88"),
    false
  );
  assert.equal(
    estEcritureContrepassation("dépôt USD", "008-CP"),
    true
  );
  assert.equal(
    afficherBadgeContrepassation(
      "Contrepassation quote-part 702 orpheline",
      "CP-N702"
    ),
    false
  );
  assert.equal(afficherBadgeContrepassation("dépôt USD", "008-CP"), true);
});

test("pièce mixte : CDF et USD séparés, jamais additionnés", () => {
  const t = totauxListeDepuisRow({
    debit_cdf: "460000000",
    credit_cdf: "0",
    debit_usd: "0",
    credit_usd: "200000",
    total_debit: "460200000",
    total_credit: "200000",
    devise: "CDF",
  });
  assert.equal(t.debitCdf, 460000000);
  assert.equal(t.creditUsd, 200000);
  assert.equal(listeMixteDevises(t), true);
  assert.equal(listeUsdSeul(t), false);
});

test("pièce USD seule", () => {
  const t = totauxListeDepuisRow({
    debit_cdf: "0",
    credit_cdf: "0",
    debit_usd: "200000",
    credit_usd: "200000",
  });
  assert.equal(listeUsdSeul(t), true);
  assert.equal(listeMixteDevises(t), false);
});
