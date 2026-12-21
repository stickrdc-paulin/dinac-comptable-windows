import test from "node:test";
import assert from "node:assert/strict";
import {
  CODE_RESSOURCE_BAILLEUR,
  CODE_RESSOURCE_PROPRE,
  estLigneRessourceEntree,
  planDeuxRessources,
  roleRessourceBudget,
} from "./budget-deux-ressources.ts";

const projet78958 = [
  {
    id: "ach",
    code: "ACH",
    libelle: "Achats",
    compte_prefixe: "601",
    type_ligne: "depense",
    montant_previsionnel: 0,
    montant_previsionnel_usd: 0,
    actif: true,
  },
  {
    id: "ares",
    code: "ARES",
    libelle: "Autres ressources / produits accessoires (707)",
    compte_prefixe: "707",
    type_ligne: "ressource",
    montant_previsionnel: 0,
    montant_previsionnel_usd: 0,
    actif: true,
  },
  {
    id: "fadm",
    code: "FADM",
    libelle: "Fonds d’administration (462)",
    compte_prefixe: "462",
    type_ligne: "ressource",
    montant_previsionnel: 2500,
    montant_previsionnel_usd: 0,
    actif: true,
  },
  {
    id: "finv",
    code: "FINV",
    libelle: "Fonds affectés aux investissements (162)",
    compte_prefixe: "162",
    type_ligne: "ressource",
    montant_previsionnel: 0,
    montant_previsionnel_usd: 0,
    actif: true,
  },
  {
    id: "qpad",
    code: "QPAD",
    libelle: "Quote-part fonds admin transférés (702)",
    compte_prefixe: "702",
    type_ligne: "ressource",
    montant_previsionnel: 0,
    montant_previsionnel_usd: 0,
    actif: true,
  },
  {
    id: "cnst",
    code: "CNST",
    libelle: "CONSTRUCTION ECOLE",
    compte_prefixe: "888",
    type_ligne: null,
    montant_previsionnel: 140000000,
    montant_previsionnel_usd: 0,
    actif: true,
  },
];

test("les deux ressources manquantes sont à créer ; ARES, FADM, FINV, QPAD et CNST passent en dépense", () => {
  const plan = planDeuxRessources(projet78958);
  assert.equal(plan.creerBailleur, true);
  assert.equal(plan.creerPropre, true);
  assert.equal(plan.bailleur, null);
  assert.equal(plan.propre, null);
  assert.deepEqual(
    plan.passerEnDepense.map((l) => l.code).sort(),
    ["ARES", "CNST", "FADM", "FINV", "QPAD"]
  );
  const fadm = plan.passerEnDepense.find((l) => l.code === "FADM");
  assert.equal(fadm?.montant_previsionnel, 2500);
  assert.equal(fadm?.montant_previsionnel_usd, 0);
  const cnst = plan.passerEnDepense.find((l) => l.code === "CNST");
  assert.equal(cnst?.montant_previsionnel, 140000000);
});

test("si les deux lignes existent déjà, elles restent et rien n’est recréé", () => {
  const plan = planDeuxRessources([
    ...projet78958,
    {
      id: "rbail",
      code: "RBAIL",
      libelle: "Ressources reçues du bailleur",
      compte_prefixe: "462",
      type_ligne: "ressource",
      montant_previsionnel: 10,
      montant_previsionnel_usd: 0,
      actif: true,
    },
    {
      id: "rprop",
      code: "RPROP",
      libelle: "Ressources propres de l’organisation",
      compte_prefixe: "101",
      type_ligne: "ressource",
      montant_previsionnel: 4,
      montant_previsionnel_usd: 0,
      actif: true,
    },
  ]);
  assert.equal(plan.creerBailleur, false);
  assert.equal(plan.creerPropre, false);
  assert.equal(plan.bailleur?.montant_previsionnel, 10);
  assert.equal(plan.propre?.montant_previsionnel, 4);
  assert.equal(
    plan.passerEnDepense.some((l) => l.code === "RBAIL" || l.code === "RPROP"),
    false
  );
});

test("seules les deux lignes canoniques sont des ressources d’entrée", () => {
  assert.equal(
    roleRessourceBudget({ code: CODE_RESSOURCE_BAILLEUR }),
    "bailleur"
  );
  assert.equal(roleRessourceBudget({ code: CODE_RESSOURCE_PROPRE }), "propre");
  assert.equal(
    estLigneRessourceEntree({
      code: "RBAIL",
      type_ligne: "ressource",
    }),
    true
  );
  assert.equal(
    estLigneRessourceEntree({
      code: "FADM",
      libelle: "Fonds d’administration (462)",
      type_ligne: "ressource",
    }),
    false
  );
});
