import test from "node:test";
import assert from "node:assert/strict";
import { choisirLigneBudgetPourPiece } from "./budget-rattachement-regles.ts";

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

test("la pièce 290888 en 164 n’est pas forcée sur une ligne inventée", () => {
  const choix = choisirLigneBudgetPourPiece({
    projetId: "prj-a",
    comptes: ["164000", "5710000"],
    lignesBudget: lignes,
  });
  assert.equal(choix.ok, false);
});

test("deux lignes correspondantes ne sont pas tranchées au hasard", () => {
  const choix = choisirLigneBudgetPourPiece({
    projetId: "prj-a",
    comptes: ["601000", "641000"],
    lignesBudget: lignes,
  });
  assert.equal(choix.ok, false);
  if (!choix.ok) assert.match(choix.raison, /Plusieurs lignes/);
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
