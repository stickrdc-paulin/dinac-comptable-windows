import test from "node:test";
import assert from "node:assert/strict";
import {
  choisirLigneBudgetPourPiece,
  lignesBudgetManquantesPourPiece,
} from "./budget-rattachement-regles.ts";

const lignes = [
  {
    id: "ach",
    code: "ACH",
    compte_prefixe: "601",
    axe_projet_id: "prj-a",
    actif: true,
  },
  {
    id: "rh",
    code: "RH",
    compte_prefixe: "641",
    axe_projet_id: "prj-a",
    actif: true,
  },
  {
    id: "sub",
    code: "SUB",
    compte_prefixe: "462",
    axe_projet_id: "prj-a",
    actif: true,
  },
  {
    id: "ach-b",
    code: "ACH",
    compte_prefixe: "601",
    axe_projet_id: "prj-b",
    actif: true,
  },
];

test("une pièce 601 se rattache à ACH du même projet", () => {
  const choix = choisirLigneBudgetPourPiece({
    projetId: "prj-a",
    comptes: ["521000", "601000"],
    lignesBudget: lignes,
  });
  assert.equal(choix.ok, true);
  if (choix.ok) assert.equal(choix.code, "ACH");
});

test("la pièce 290888 demande une ligne 164 à 0,00 puis s’y rattache", () => {
  const avant = choisirLigneBudgetPourPiece({
    projetId: "prj-a",
    comptes: ["164000", "5710000"],
    lignesBudget: lignes,
  });
  assert.equal(avant.ok, false);
  const manquantes = lignesBudgetManquantesPourPiece({
    projetId: "prj-a",
    comptes: ["164000", "5710000"],
    lignesBudget: lignes,
  });
  assert.equal(manquantes.length, 1);
  assert.equal(manquantes[0].comptePrefixe, "164");
  assert.equal(manquantes[0].montantPrevisionnel, 0);
  const apres = choisirLigneBudgetPourPiece({
    projetId: "prj-a",
    comptes: ["164000", "5710000"],
    lignesBudget: [
      ...lignes,
      {
        id: "f164",
        code: "164",
        compte_prefixe: "164",
        axe_projet_id: "prj-a",
        actif: true,
      },
    ],
  });
  assert.equal(apres.ok, true);
  if (apres.ok) assert.equal(apres.code, "164");
});

test("deux comptes hors trésorerie choisissent la ligne du compte crédité à montant égal", () => {
  const choix = choisirLigneBudgetPourPiece({
    projetId: "prj-a",
    comptes: ["601000", "641000"],
    mouvements: [
      { compte: "601000", debit: 23, credit: 0 },
      { compte: "641000", debit: 0, credit: 23 },
    ],
    lignesBudget: lignes,
  });
  assert.equal(choix.ok, true);
  if (choix.ok) assert.equal(choix.code, "RH");
});

test("ACH d’un autre projet n’est pas utilisé", () => {
  const choix = choisirLigneBudgetPourPiece({
    projetId: "prj-b",
    comptes: ["601000", "521000"],
    lignesBudget: lignes,
  });
  assert.equal(choix.ok, true);
  if (choix.ok) assert.equal(choix.ligneId, "ach-b");
});

test("une pièce de trésorerie seule ne crée pas de ligne budget", () => {
  const manquantes = lignesBudgetManquantesPourPiece({
    projetId: "prj-a",
    comptes: ["521000", "531000"],
    lignesBudget: lignes,
  });
  assert.equal(manquantes.length, 0);
});

test("un fournisseur 401 ne crée pas de ligne budget", () => {
  const manquantes = lignesBudgetManquantesPourPiece({
    projetId: "prj-a",
    comptes: ["401000", "521000"],
    lignesBudget: lignes,
  });
  assert.equal(manquantes.length, 0);
});
