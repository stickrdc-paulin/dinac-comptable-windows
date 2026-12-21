/**
 * Recoupements et détail du solde d’exploitation.
 * Run: node --test src/lib/etats-alignes.test.mjs
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { expliquerSoldeExploitation } from "./etats-detail.ts";
import { isPrefixeRessourceEmploisRessources } from "./sycebnl-projet.ts";

describe("fonds reçus alignés ER / projets", () => {
  it("inclut 165 (dépôts USD UNESCO) et exclut 702", () => {
    assert.equal(isPrefixeRessourceEmploisRessources("16500"), true);
    assert.equal(isPrefixeRessourceEmploisRessources("101000"), true);
    assert.equal(isPrefixeRessourceEmploisRessources("702000"), false);
    assert.equal(isPrefixeRessourceEmploisRessources("462000"), true);
    assert.equal(isPrefixeRessourceEmploisRessources("707000"), true);
    assert.equal(isPrefixeRessourceEmploisRessources("776000"), false);
  });
});

describe("solde exploitation non nul", () => {
  it("détaille une 702 sans charge restante", () => {
    const d = expliquerSoldeExploitation({
      soldeCdf: 115000000,
      soldeUsd: 0,
      charges: [],
      ressources: [
        {
          numero: "702000",
          libelle: "Quote-part",
          montant: 115000000,
          montantCdf: 115000000,
          montantUsd: 0,
        },
      ],
    });
    assert.ok(d.messages.some((m) => /702/.test(m)));
    assert.ok(d.messages.some((m) => /contrepass/i.test(m)));
    assert.equal(d.quotePart702Cdf, 115000000);
  });

  it("signale des charges sans neutralisation", () => {
    const d = expliquerSoldeExploitation({
      soldeCdf: -5000,
      soldeUsd: 0,
      charges: [
        {
          numero: "601000",
          libelle: "Achats",
          montant: 5000,
          montantCdf: 5000,
          montantUsd: 0,
        },
      ],
      ressources: [],
    });
    assert.ok(d.messages.some((m) => /neutralisation/i.test(m)));
  });
});
