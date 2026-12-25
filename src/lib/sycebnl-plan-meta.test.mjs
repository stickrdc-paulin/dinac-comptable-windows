/**
 * Nature des comptes officiels et liste d’installation.
 * Run: node --import ./scripts/register-ts-resolve.mjs --test src/lib/sycebnl-plan-meta.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  metaCompteOfficiel,
  officielADesEnfants,
  parentOfficielNumero,
} from "./sycebnl-plan-meta.ts";
import { listePlanOfficiel, compteOfficielExact } from "./sycebnl-plan-lock.ts";

test("le plan officiel compte 1132 numéros uniques", () => {
  const liste = listePlanOfficiel();
  assert.equal(liste.length, 1132);
  assert.equal(new Set(liste.map((c) => c.numero)).size, 1132);
});

test("la nature suit l’annexe et le SYSCOHADA", () => {
  assert.deepEqual(metaCompteOfficiel("162", 1), {
    type_compte: "passif",
    sens_solde: "crediteur",
  });
  assert.deepEqual(metaCompteOfficiel("129", 1), {
    type_compte: "actif",
    sens_solde: "debiteur",
  });
  assert.deepEqual(metaCompteOfficiel("28", 2), {
    type_compte: "passif",
    sens_solde: "crediteur",
  });
  assert.deepEqual(metaCompteOfficiel("409", 4), {
    type_compte: "actif",
    sens_solde: "debiteur",
  });
  assert.deepEqual(metaCompteOfficiel("419", 4), {
    type_compte: "passif",
    sens_solde: "crediteur",
  });
  assert.deepEqual(metaCompteOfficiel("521", 5), {
    type_compte: "actif",
    sens_solde: "debiteur",
  });
  assert.deepEqual(metaCompteOfficiel("59", 5), {
    type_compte: "passif",
    sens_solde: "crediteur",
  });
  assert.deepEqual(metaCompteOfficiel("601", 6), {
    type_compte: "charge",
    sens_solde: "debiteur",
  });
  assert.deepEqual(metaCompteOfficiel("701", 7), {
    type_compte: "produit",
    sens_solde: "crediteur",
  });
  assert.deepEqual(metaCompteOfficiel("90", 9), {
    type_compte: "hors_bilan",
    sens_solde: "debiteur",
  });
  assert.deepEqual(metaCompteOfficiel("91", 9), {
    type_compte: "hors_bilan",
    sens_solde: "crediteur",
  });
});

test("chaque compte officiel a un type et un sens admis", () => {
  const types = new Set(["actif", "passif", "charge", "produit", "hors_bilan"]);
  const sens = new Set(["debiteur", "crediteur"]);
  for (const c of listePlanOfficiel()) {
    const meta = metaCompteOfficiel(c.numero, c.classe);
    assert.equal(types.has(meta.type_compte), true, c.numero);
    assert.equal(sens.has(meta.sens_solde), true, c.numero);
  }
});

test("un compte officiel qui a des enfants n’est pas une feuille", () => {
  const numeros = listePlanOfficiel().map((c) => c.numero);
  assert.equal(officielADesEnfants("52", numeros), true);
  assert.equal(parentOfficielNumero("521", new Set(numeros)), "52");
  assert.ok(compteOfficielExact("521"));
  assert.equal(compteOfficielExact("521000"), null);
});
