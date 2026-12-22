/**
 * Recoupements et détail du solde d’exploitation.
 * Run: node --test src/lib/etats-alignes.test.mjs
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calculerSoldeOperationsExploitation,
  estSubventionLegacyHorsSolde,
  expliquerSoldeExploitation,
  resultatBilanPourSoldeOperations,
} from "./etats-detail.ts";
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

describe("PRJ-ESSAI-LOGICIEL — 701 et 702 ne se cumulent pas", () => {
  const charges = [
    { numero: "601000", montantCdf: 0, montantUsd: 2500 },
    { numero: "641000", montantCdf: 0, montantUsd: 1500 },
    { numero: "651000", montantCdf: 0, montantUsd: 1000 },
  ];
  const ressourcesOperations = [
    { numero: "702000", montantCdf: 0, montantUsd: 5000 },
  ];
  const legacy = [{ numero: "701000", montantCdf: 0, montantUsd: 5000 }];

  it("reconnaît 701 et 751 comme fonds reçus hors solde", () => {
    assert.equal(estSubventionLegacyHorsSolde("701000"), true);
    assert.equal(estSubventionLegacyHorsSolde("751000"), true);
    assert.equal(estSubventionLegacyHorsSolde("702000"), false);
    assert.equal(estSubventionLegacyHorsSolde("707000"), false);
  });

  it("équilibre ressources et charges à 5 000,00 USD, solde nul", () => {
    const avant = calculerSoldeOperationsExploitation({
      charges,
      ressources: [...ressourcesOperations, ...legacy],
    });
    assert.equal(avant.chargesUsd, 5000);
    assert.equal(avant.ressourcesUsd, 5000);
    assert.equal(avant.soldeUsd, 0);
    assert.equal(avant.equilibre, true);
  });

  it("retient 5 000,00 USD de ressources, hors cumul 701 + 702", () => {
    const cumul = [...ressourcesOperations, ...legacy].reduce(
      (s, l) => s + l.montantUsd,
      0
    );
    assert.equal(cumul, 10000);
    const corrige = calculerSoldeOperationsExploitation({
      charges,
      ressources: [...ressourcesOperations, ...legacy],
    });
    assert.equal(corrige.ressourcesUsd, 5000);
  });

  it("aligne le résultat du bilan sur le solde d’opérations", () => {
    const bilan = resultatBilanPourSoldeOperations({
      resultatCdf: 0,
      resultatUsd: 5000,
      amortCdf: 0,
      amortUsd: 0,
      changeCdf: 0,
      changeUsd: 0,
      subventionsLegacyCdf: 0,
      subventionsLegacyUsd: 5000,
    });
    assert.equal(bilan.usd, 0);
    assert.equal(bilan.cdf, 0);
  });

  it("laisse un écart réel bloquant si la quote-part 702 manque", () => {
    const operations = calculerSoldeOperationsExploitation({
      charges,
      ressources: legacy,
    });
    const bilan = resultatBilanPourSoldeOperations({
      resultatCdf: 0,
      resultatUsd: 0,
      amortCdf: 0,
      amortUsd: 0,
      changeCdf: 0,
      changeUsd: 0,
      subventionsLegacyCdf: 0,
      subventionsLegacyUsd: 5000,
    });
    assert.equal(operations.soldeUsd, -5000);
    assert.equal(operations.equilibre, false);
    assert.equal(bilan.usd, -5000);
  });

  it("garde le schéma officiel 462 → 702 à solde nul, sans 701", () => {
    const operations = calculerSoldeOperationsExploitation({
      charges,
      ressources: ressourcesOperations,
    });
    assert.equal(operations.ressourcesUsd, 5000);
    assert.equal(operations.soldeUsd, 0);
    assert.equal(operations.equilibre, true);
  });
});
