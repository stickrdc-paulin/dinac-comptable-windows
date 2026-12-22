import test from "node:test";
import assert from "node:assert/strict";
import {
  prochainCodeTiers,
  refusTypeTiersEcriture,
  TIERS_TYPES_AJOUT,
} from "./tiers.ts";

const fiches = [
  { code: "F001", type_tiers: "fournisseur" },
  { code: "ECO-F32", type_tiers: "fournisseur" },
  { code: "A003", type_tiers: "fournisseur" },
  { code: "C001", type_tiers: "client" },
  { code: "A001", type_tiers: "agent" },
  { code: "A002", type_tiers: "agent" },
  { code: "P001", type_tiers: "prestataire" },
  { code: "P002", type_tiers: "prestataire" },
];

test("chaque type a sa propre suite", () => {
  assert.equal(prochainCodeTiers("fournisseur", fiches), "F002");
  assert.equal(prochainCodeTiers("client", fiches), "C002");
  assert.equal(prochainCodeTiers("prestataire", fiches), "P003");
  assert.equal(prochainCodeTiers("autre", fiches), "AU001");
});

test("un code déjà pris par un autre type est sauté", () => {
  assert.equal(prochainCodeTiers("agent", fiches), "A004");
});

test("une série vide commence à 001", () => {
  assert.equal(prochainCodeTiers("client", []), "C001");
});

test("l’ajout de tiers ne propose plus le type Agent", () => {
  assert.equal(TIERS_TYPES_AJOUT.includes("agent"), false);
  assert.deepEqual([...TIERS_TYPES_AJOUT], [
    "fournisseur",
    "client",
    "prestataire",
    "autre",
  ]);
});

test("un nouveau tiers Agent est refusé, un Agent déjà enregistré reste accepté", () => {
  assert.match(refusTypeTiersEcriture("agent") || "", /Paramètres RH/);
  assert.equal(refusTypeTiersEcriture("agent", "fournisseur"), refusTypeTiersEcriture("agent"));
  assert.equal(refusTypeTiersEcriture("agent", "agent"), null);
  assert.equal(refusTypeTiersEcriture("fournisseur"), null);
});
