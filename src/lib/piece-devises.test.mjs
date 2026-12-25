import test from "node:test";
import assert from "node:assert/strict";
import {
  contrevaleurPieceDepuisLignes,
  montantPieceAffiche,
  pieceEquilibreeParDevise,
  pieceEquilibreePourEcran,
  totauxPieceDepuisLignes,
} from "./piece-devises.ts";

test("une pièce CDF et USD reste équilibrée dans chaque devise", () => {
  const totaux = totauxPieceDepuisLignes([
    { debit: 230000000, credit: 0, devise: "CDF" },
    { debit: 0, credit: 100000, devise: "USD" },
  ]);
  assert.equal(pieceEquilibreeParDevise(totaux), false);
  assert.match(montantPieceAffiche(totaux), /230/);
  assert.match(montantPieceAffiche(totaux), /100/);
  assert.doesNotMatch(montantPieceAffiche(totaux), /· 0,00 USD/);
  const equilibree = totauxPieceDepuisLignes([
    { debit: 230000000, credit: 0, devise: "CDF" },
    { debit: 0, credit: 230000000, devise: "CDF" },
    { debit: 100000, credit: 0, devise: "USD" },
    { debit: 0, credit: 100000, devise: "USD" },
  ]);
  assert.equal(pieceEquilibreeParDevise(equilibree), true);
  assert.match(montantPieceAffiche(equilibree), /CDF/);
  assert.match(montantPieceAffiche(equilibree), /USD/);
});

test("une conversion juste en francs n’est pas déclarée non équilibrée", () => {
  const lignes = [
    { debit: 0, credit: 20, devise: "USD", taux_cdf: 2300 },
    { debit: 46000, credit: 0, devise: "CDF", taux_cdf: 1 },
  ];
  const totaux = totauxPieceDepuisLignes(lignes);
  assert.equal(pieceEquilibreeParDevise(totaux), false);
  const cv = contrevaleurPieceDepuisLignes(lignes);
  assert.equal(
    pieceEquilibreePourEcran(totaux, {
      ecritureChange: true,
      contrevaleurDebit: cv.debit,
      contrevaleurCredit: cv.credit,
    }),
    true
  );
  assert.match(montantPieceAffiche(totaux), /20,00 USD/);
  assert.match(montantPieceAffiche(totaux), /46/);
  assert.equal(
    pieceEquilibreePourEcran(totaux, {
      ecritureChange: false,
      contrevaleurDebit: cv.debit,
      contrevaleurCredit: cv.credit,
    }),
    false
  );
});
