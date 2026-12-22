import test from "node:test";
import assert from "node:assert/strict";
import {
  modificationExigeAvenant,
  REFUS_AVENANT_DEPENSE,
  REFUS_VALIDATION_AVENANT,
  valideParAvenant,
} from "./budget-avenant-regles.ts";

const depense = {
  typeLigne: "depense",
  comptePrefixe: "601",
  montantPrevisionnel: 1000,
  montantPrevisionnelUsd: 10,
  phaseProjet: "execution",
  axeProjetId: "p1",
  axeFondsId: null,
  axeBailleurId: null,
};

test("une dépense enregistrée ne change pas de montant, phase, projet ou préfixe sans avenant", () => {
  assert.equal(modificationExigeAvenant(depense, { ...depense }), false);
  assert.equal(
    modificationExigeAvenant(depense, { ...depense, montantPrevisionnel: 1200 }),
    true
  );
  assert.equal(
    modificationExigeAvenant(depense, {
      ...depense,
      montantPrevisionnelUsd: 12,
    }),
    true
  );
  assert.equal(
    modificationExigeAvenant(depense, { ...depense, phaseProjet: "preparation" }),
    true
  );
  assert.equal(
    modificationExigeAvenant(depense, { ...depense, axeProjetId: "p2" }),
    true
  );
  assert.equal(
    modificationExigeAvenant(depense, { ...depense, comptePrefixe: "602" }),
    true
  );
});

test("une ligne de ressource se modifie sans avenant, sauf si elle devient une dépense", () => {
  const ressource = {
    typeLigne: "ressource",
    comptePrefixe: "702",
    montantPrevisionnel: 500,
    montantPrevisionnelUsd: 5,
    phaseProjet: null,
    axeProjetId: "p1",
  };
  assert.equal(
    modificationExigeAvenant(ressource, {
      ...ressource,
      montantPrevisionnel: 800,
    }),
    false
  );
  assert.equal(
    modificationExigeAvenant(ressource, {
      ...ressource,
      typeLigne: "depense",
      comptePrefixe: "601",
      phaseProjet: "execution",
    }),
    true
  );
  assert.equal(
    modificationExigeAvenant(depense, { ...depense, typeLigne: "ressource" }),
    true
  );
});

test("seul le bailleur ou l’ordonnateur est une validation d’avenant", () => {
  assert.equal(valideParAvenant("bailleur"), "bailleur");
  assert.equal(valideParAvenant("ordonnateur"), "ordonnateur");
  assert.equal(valideParAvenant("validateur"), null);
  assert.equal(valideParAvenant("saisie"), null);
  assert.match(REFUS_AVENANT_DEPENSE, /avenant/);
  assert.match(REFUS_VALIDATION_AVENANT, /préparateur/);
});
