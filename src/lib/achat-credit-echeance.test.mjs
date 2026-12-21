import test from "node:test";
import assert from "node:assert/strict";
import {
  MSG_ECHEANCE_ACHAT,
  dateEcheanceAchatValide,
  deviseAchatCredit,
  montantAchatCredit,
  nomFournisseurDepuisLibelle,
  pieceEstAchatCredit,
  pieceEstPaiementFournisseur,
  refusDateEcheanceAchat,
} from "./achat-credit-echeance.ts";

const comptes = [
  { id: "c606", numero: "606000", classe: 6 },
  { id: "c244", numero: "244000", classe: 2 },
  { id: "c401", numero: "401000", classe: 4 },
  { id: "c571", numero: "571000", classe: 5 },
];

const achatUsd = [
  { compteId: "c606", debit: 250, credit: 0, devise: "USD" },
  { compteId: "c401", debit: 0, credit: 250, devise: "USD", libelle: "Achat — Papeterie" },
];

test("date d’échéance obligatoire et au format jour", () => {
  assert.equal(dateEcheanceAchatValide("2026-12-31"), true);
  assert.equal(dateEcheanceAchatValide(""), false);
  assert.equal(refusDateEcheanceAchat(""), MSG_ECHEANCE_ACHAT);
  assert.equal(refusDateEcheanceAchat("2026-12-31"), null);
});

test("achat à crédit : charge contre fournisseur, sans trésorerie", () => {
  assert.equal(pieceEstAchatCredit(achatUsd, comptes), true);
  assert.equal(
    pieceEstAchatCredit(
      [
        { compteId: "c244", debit: 1000, credit: 0, devise: "CDF" },
        { compteId: "c401", debit: 0, credit: 1000, devise: "CDF" },
      ],
      comptes
    ),
    true
  );
  assert.equal(
    pieceEstAchatCredit(
      [
        { compteId: "c606", debit: 250, credit: 0, devise: "USD" },
        { compteId: "c571", debit: 0, credit: 250, devise: "USD" },
      ],
      comptes
    ),
    false
  );
});

test("montant et devise restent natifs", () => {
  assert.equal(montantAchatCredit(achatUsd), 250);
  assert.equal(deviseAchatCredit(achatUsd), "USD");
  assert.equal(
    deviseAchatCredit([
      { compteId: "c606", debit: 1000, credit: 0, devise: "CDF" },
      { compteId: "c401", debit: 0, credit: 1000, devise: "CDF" },
    ]),
    "CDF"
  );
});

test("paiement fournisseur : débit 401 et crédit trésorerie", () => {
  assert.equal(
    pieceEstPaiementFournisseur(
      [
        { compteId: "c401", debit: 250, credit: 0, devise: "USD" },
        { compteId: "c571", debit: 0, credit: 250, devise: "USD" },
      ],
      comptes
    ),
    true
  );
  assert.equal(pieceEstPaiementFournisseur(achatUsd, comptes), false);
  assert.equal(nomFournisseurDepuisLibelle("Achat fournitures — Papeterie"), "Papeterie");
});
