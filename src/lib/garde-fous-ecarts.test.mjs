/**
 * Garde-fous 0.1.14 : 702 lié à 462, axe projet, comptes du plan.
 * Run: node --test src/lib/garde-fous-ecarts.test.mjs
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isExtourneQuotePart702,
  validateEcritureSycebnl,
} from "./sycebnl-rules.js";

const comptes = [
  {
    id: "c462",
    numero: "462000",
    classe: 4,
    type_compte: "passif",
    actif: true,
    autorise_saisie: true,
  },
  {
    id: "c702",
    numero: "702000",
    classe: 7,
    type_compte: "produit",
    actif: true,
    autorise_saisie: true,
  },
  {
    id: "c521",
    numero: "521000",
    classe: 5,
    type_compte: "actif",
    actif: true,
    autorise_saisie: true,
  },
  {
    id: "c601",
    numero: "601000",
    classe: 6,
    type_compte: "charge",
    actif: true,
    autorise_saisie: true,
  },
];

const journaux = [{ code: "OD", tresorerie: false }];

function base(over = {}) {
  return {
    journalCode: "OD",
    journaux,
    comptes,
    axeProjetId: "prj",
    piece: "P1",
    acceptPieceTexte: true,
    ...over,
  };
}

describe("plan comptable centralisé", () => {
  it("refuse un compte absent du plan", () => {
    const r = validateEcritureSycebnl(
      base({
        lignes: [
          { compteId: "fantome", debit: 100, credit: 0 },
          { compteId: "c521", debit: 0, credit: 100 },
        ],
      })
    );
    assert.equal(r.ok, false);
    assert.equal(r.code, "COMPTE_HORS_PLAN");
  });

  it("refuse un règlement ou une conversion dont une ligne n’est pas au plan", () => {
    const r = validateEcritureSycebnl(
      base({
        lignes: [
          { compteId: "c601", debit: 100, credit: 0 },
          { compteId: "hors-plan-478", debit: 0, credit: 100 },
        ],
      })
    );
    assert.equal(r.ok, false);
    assert.equal(r.code, "COMPTE_HORS_PLAN");
  });
});

describe("axe projet obligatoire", () => {
  it("refuse une pièce sans axe", () => {
    const r = validateEcritureSycebnl(
      base({
        axeProjetId: "",
        lignes: [
          { compteId: "c601", debit: 100, credit: 0 },
          { compteId: "c521", debit: 0, credit: 100 },
        ],
      })
    );
    assert.equal(r.ok, false);
    assert.equal(r.code, "AXE_PROJET_REQUIS");
  });
});

describe("702 lié à 462 / emplois", () => {
  it("refuse 702 sans 462", () => {
    const r = validateEcritureSycebnl(
      base({
        lignes: [
          { compteId: "c521", debit: 100, credit: 0 },
          { compteId: "c702", debit: 0, credit: 100 },
        ],
      })
    );
    assert.equal(r.ok, false);
    assert.equal(r.code, "QUOTE_PART_SANS_462");
  });

  it("accepte D 462 / C 702 avec axe", () => {
    const r = validateEcritureSycebnl(
      base({
        lignes: [
          { compteId: "c462", debit: 100, credit: 0 },
          { compteId: "c702", debit: 0, credit: 100 },
        ],
      })
    );
    assert.equal(r.ok, true);
  });

  it("accepte l’extourne D 702 / C 462", () => {
    const lignes = [
      { compteId: "c702", debit: 100, credit: 0 },
      { compteId: "c462", debit: 0, credit: 100 },
    ];
    assert.equal(isExtourneQuotePart702(lignes, comptes), true);
    const r = validateEcritureSycebnl(base({ lignes }));
    assert.equal(r.ok, true);
  });

  it("refuse encore 701 au débit", () => {
    const r = validateEcritureSycebnl(
      base({
        comptes: [
          ...comptes,
          {
            id: "c701",
            numero: "701000",
            classe: 7,
            type_compte: "produit",
            actif: true,
            autorise_saisie: true,
          },
        ],
        lignes: [
          { compteId: "c701", debit: 100, credit: 0 },
          { compteId: "c521", debit: 0, credit: 100 },
        ],
      })
    );
    assert.equal(r.ok, false);
    assert.equal(r.code, "RESSOURCE_AU_DEBIT");
  });
});
