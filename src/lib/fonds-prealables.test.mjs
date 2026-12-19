import test from "node:test";
import assert from "node:assert/strict";
import {
  controlerFondsPrealables,
  isCompteTresorerieDisponible,
} from "./fonds-prealables.ts";

const treso = {
  id: "bq",
  numero: "521000",
  libelle: "Banque locale",
  classe: 5,
  sens_solde: "debiteur",
};
const fondsAffecte = {
  id: "c16500",
  numero: "16500",
  libelle: "Fond affecté",
  classe: 1,
  sens_solde: "crediteur",
};
const fondsPropres = {
  id: "c101000",
  numero: "101000",
  libelle: "Fonds propres",
  classe: 1,
  sens_solde: "crediteur",
};
const charge = {
  id: "c601",
  numero: "601000",
  libelle: "Achats",
  classe: 6,
  sens_solde: "debiteur",
};
const fournisseur = {
  id: "c401",
  numero: "401100",
  libelle: "Fournisseurs",
  classe: 4,
  sens_solde: "crediteur",
};

test("trésorerie = classe 5 / 52-58 ; fonds, charges, tiers hors périmètre", () => {
  assert.equal(isCompteTresorerieDisponible(treso), true);
  assert.equal(isCompteTresorerieDisponible(fondsAffecte), false);
  assert.equal(isCompteTresorerieDisponible(fondsPropres), false);
  assert.equal(isCompteTresorerieDisponible(charge), false);
  assert.equal(isCompteTresorerieDisponible(fournisseur), false);
});

test("banque à 0 ne peut pas sortir des fonds", () => {
  const r = controlerFondsPrealables({
    lignes: [
      { compteId: "c601", debit: 100, credit: 0, devise: "USD" },
      { compteId: "bq", debit: 0, credit: 100, devise: "USD" },
    ],
    comptes: [charge, treso],
    soldesAvant: new Map([
      ["bq:USD", 0],
      ["bq:CDF", 0],
    ]),
  });
  assert.equal(r.ok, false);
  if (!r.ok) {
    assert.equal(r.detail.numero, "521000");
    assert.equal(r.detail.devise, "USD");
  }
});

test("16500 / 101000 à 0 : débit/crédit 100 USD n’est pas une sortie de caisse", () => {
  const r = controlerFondsPrealables({
    lignes: [
      { compteId: "c16500", debit: 100, credit: 0, devise: "USD" },
      { compteId: "c101000", debit: 0, credit: 100, devise: "USD" },
    ],
    comptes: [fondsAffecte, fondsPropres],
    soldesAvant: new Map([
      ["c16500:USD", 0],
      ["c16500:CDF", 0],
      ["c101000:USD", 0],
      ["c101000:CDF", 0],
    ]),
  });
  assert.equal(r.ok, true);
});

test("charge au débit depuis 0 n’est pas bloquée comme une caisse", () => {
  const r = controlerFondsPrealables({
    lignes: [
      { compteId: "c601", debit: 250, credit: 0, devise: "CDF" },
      { compteId: "c401", debit: 0, credit: 250, devise: "CDF" },
    ],
    comptes: [charge, fournisseur],
    soldesAvant: new Map([
      ["c601:CDF", 0],
      ["c401:CDF", 0],
    ]),
  });
  assert.equal(r.ok, true);
});
