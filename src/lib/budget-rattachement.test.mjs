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

test("une réception 462 ne reste pas sur FADM devenu dépense", () => {
  const choix = choisirLigneBudgetPourPiece({
    projetId: "prj-a",
    comptes: ["462000", "521000"],
    mouvements: [
      { compte: "462000", debit: 0, credit: 2500 },
      { compte: "521000", debit: 2500, credit: 0 },
    ],
    lignesBudget: [
      ...lignes,
      {
        id: "fadm",
        code: "FADM",
        libelle: "Fonds d’administration (462)",
        compte_prefixe: "462",
        axe_projet_id: "prj-a",
        actif: true,
      },
      {
        id: "rbail",
        code: "RBAIL",
        libelle: "Ressources reçues du bailleur",
        compte_prefixe: "462",
        axe_projet_id: "prj-a",
        actif: true,
      },
    ],
  });
  assert.equal(choix.ok, true);
  if (choix.ok) assert.equal(choix.code, "RBAIL");
});

test("une réception 162 va sur la ressource bailleur, pas sur FINV devenu dépense", () => {
  const choix = choisirLigneBudgetPourPiece({
    projetId: "prj-a",
    comptes: ["162000", "521000"],
    mouvements: [
      { compte: "162000", debit: 0, credit: 300 },
      { compte: "521000", debit: 300, credit: 0 },
    ],
    lignesBudget: [
      ...lignes,
      {
        id: "finv",
        code: "FINV",
        libelle: "Fonds affectés aux investissements (162)",
        compte_prefixe: "162",
        axe_projet_id: "prj-a",
        actif: true,
      },
      {
        id: "rbail",
        code: "RBAIL",
        libelle: "Ressources reçues du bailleur",
        compte_prefixe: "462",
        axe_projet_id: "prj-a",
        actif: true,
      },
    ],
  });
  assert.equal(choix.ok, true);
  if (choix.ok) assert.equal(choix.code, "RBAIL");
});

test("une réception 164 se rattache à la ligne du bailleur, sans créer une troisième ressource", () => {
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
  assert.equal(manquantes.length, 0);
  const apres = choisirLigneBudgetPourPiece({
    projetId: "prj-a",
    comptes: ["164000", "5710000"],
    lignesBudget: [
      ...lignes,
      {
        id: "rbail",
        code: "RBAIL",
        libelle: "Ressources reçues du bailleur",
        compte_prefixe: "462",
        axe_projet_id: "prj-a",
        actif: true,
      },
    ],
  });
  assert.equal(apres.ok, true);
  if (apres.ok) assert.equal(apres.code, "RBAIL");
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
