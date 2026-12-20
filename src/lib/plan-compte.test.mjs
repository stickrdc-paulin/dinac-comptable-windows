import test from "node:test";
import assert from "node:assert/strict";
import { lettrableCompte, natureCompte, reportCompte } from "./plan-compte.ts";

test("nature SYCEBNL : banque, caisse, fournisseur, client", () => {
  assert.equal(natureCompte("521000", 5, "actif"), "Banque");
  assert.equal(natureCompte("5710000", 5, "actif"), "Caisse");
  assert.equal(natureCompte("401000", 4, "passif"), "Fournisseur");
  assert.equal(natureCompte("411000", 4, "actif"), "Client");
  assert.equal(natureCompte("601000", 6, "charge"), "Charge");
});

test("report classes 1 à 5, lettrable classe 4", () => {
  assert.equal(reportCompte(1), "Oui");
  assert.equal(reportCompte(6), "Non");
  assert.equal(lettrableCompte(4), "Oui");
  assert.equal(lettrableCompte(5), "Non");
});
