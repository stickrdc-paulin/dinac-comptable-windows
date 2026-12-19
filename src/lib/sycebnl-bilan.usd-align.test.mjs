/**
 * Garde-fou : soldes USD natifs du bilan alignés sur la logique Balance
 * (même écritures, pas « trésorerie only », pas de contrevaleur en colonne USD).
 * Run: node --test src/lib/sycebnl-bilan.usd-align.test.mjs
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeBilanSycebnl } from "./sycebnl-bilan.js";

function findLigne(bilan, numero) {
  for (const cote of [bilan.actif, bilan.passif]) {
    for (const p of cote.postes || []) {
      for (const l of p.lignes || []) {
        if (String(l.numero) === String(numero)) return l;
      }
    }
  }
  return null;
}

/** Miroir Balance : solde natif USD = débit_usd − crédit_usd (signe brut). */
function balanceUsdNatif(compte, lignesUsd) {
  let d = 0;
  let c = 0;
  for (const l of lignesUsd) {
    d += Number(l.debit || 0);
    c += Number(l.credit || 0);
  }
  return Math.round((d - c) * 100) / 100;
}

describe("bilan USD natifs alignés Balance (16500)", () => {
  const comptes = [
    {
      id: "c-16500",
      numero: "16500",
      libelle: "Fond affecté à un projet specique",
      classe: 1,
      type_compte: "passif",
      sens_solde: "crediteur",
      actif: true,
      devise: "USD",
    },
    {
      id: "c-521000",
      numero: "521000",
      libelle: "Banque locale",
      classe: 5,
      type_compte: "actif",
      sens_solde: "debiteur",
      actif: true,
      devise: "CDF",
    },
  ];

  // Live DINAC : 100k + 200k USD @ 2300 → banque CDF 230M + 460M
  const ecritures = [
    {
      id: "e2",
      date_ecriture: "2026-01-01",
      libelle: "depot fond unesco",
      journal_code: "OD",
      numero: 2,
      lignes: [
        {
          compte_id: "c-16500",
          debit: 0,
          credit: 100000,
          taux_cdf: 2300,
          devise: "USD",
        },
        {
          compte_id: "c-521000",
          debit: 230000000,
          credit: 0,
          taux_cdf: 1,
          devise: "CDF",
        },
      ],
    },
    {
      id: "e4",
      date_ecriture: "2026-01-01",
      libelle: "Depot travaux",
      journal_code: "OD",
      numero: 4,
      lignes: [
        {
          compte_id: "c-16500",
          debit: 0,
          credit: 200000,
          taux_cdf: 2300,
          devise: "USD",
        },
        {
          compte_id: "c-521000",
          debit: 460000000,
          credit: 0,
          taux_cdf: 1,
          devise: "CDF",
        },
      ],
    },
  ];

  it("expose 300000 USD natifs sur 16500 (pas 0) et 0 CDF natif", () => {
    const bilan = computeBilanSycebnl(ecritures, comptes, {
      date: "2026-12-31",
      libelleEntite: "DINAC",
      exercice: "2026",
    });
    const l = findLigne(bilan, "16500");
    assert.ok(l, "16500 doit apparaître au bilan");
    assert.equal(l.libelle, "Fond affecté à un projet specique");
    assert.doesNotMatch(String(l.libelle), /\(USD\)|\(CDF\)/);
    assert.equal(Number(l.montantUsd), 300000);
    assert.equal(Number(l.montantCdf), 0);
    // Contrevaleur d’équilibre (pas affichée comme CDF natif) : 300000 * 2300
    assert.equal(Number(l.montant), 690000000);
  });

  it("garde-fou Balance USD ↔ bilan USD (même comptes)", () => {
    const bilan = computeBilanSycebnl(ecritures, comptes, {
      date: "2026-12-31",
      libelleEntite: "DINAC",
      exercice: "2026",
    });
    const lignesUsd16500 = ecritures.flatMap((e) =>
      e.lignes.filter((l) => l.compte_id === "c-16500" && l.devise === "USD")
    );
    const soldeBalance = balanceUsdNatif(comptes[0], lignesUsd16500);
    const l = findLigne(bilan, "16500");
    // Balance solde brut D−C = −300000 ; bilan passif affiche le solde comptable +300000
    assert.equal(Math.abs(Number(l.montantUsd)), Math.abs(soldeBalance));
    assert.equal(Math.abs(soldeBalance), 300000);
  });

  it("identité CV CDF tenue, mais USD natif déséquilibré → alerte", () => {
    const bilan = computeBilanSycebnl(ecritures, comptes, {
      date: "2026-12-31",
      libelleEntite: "DINAC",
      exercice: "2026",
    });
    assert.equal(bilan.equilibreCv, true);
    assert.equal(bilan.actif.total, bilan.passif.total);
    assert.equal(bilan.equilibreUsd, false);
    assert.equal(bilan.equilibre, false);
    assert.equal(Number(bilan.actif.totalUsd), 0);
    assert.equal(Number(bilan.passif.totalUsd), 300000);
  });

  it("banque CDF native en colonne CDF, USD 0 (pas de fill)", () => {
    const bilan = computeBilanSycebnl(ecritures, comptes, {
      date: "2026-12-31",
      libelleEntite: "DINAC",
      exercice: "2026",
    });
    const banque = findLigne(bilan, "521000");
    assert.ok(banque);
    assert.equal(Number(banque.montantCdf), 690000000);
    assert.equal(Number(banque.montantUsd), 0);
  });
});

describe("bilan équilibré après dépôt USD natif", () => {
  const comptes = [
    {
      id: "c-16500",
      numero: "16500",
      libelle: "Fond affecté à un projet specique",
      classe: 1,
      type_compte: "passif",
      sens_solde: "crediteur",
      actif: true,
      devise: "USD",
    },
    {
      id: "c-521000",
      numero: "521000",
      libelle: "Banque locale",
      classe: 5,
      type_compte: "actif",
      sens_solde: "debiteur",
      actif: true,
      devise: "CDF",
    },
  ];
  const ecritures = [
    {
      id: "e2",
      lignes: [
        {
          compte_id: "c-521000",
          debit: 100000,
          credit: 0,
          taux_cdf: 2300,
          devise: "USD",
        },
        {
          compte_id: "c-16500",
          debit: 0,
          credit: 100000,
          taux_cdf: 2300,
          devise: "USD",
        },
      ],
    },
    {
      id: "e4",
      lignes: [
        {
          compte_id: "c-521000",
          debit: 200000,
          credit: 0,
          taux_cdf: 2300,
          devise: "USD",
        },
        {
          compte_id: "c-16500",
          debit: 0,
          credit: 200000,
          taux_cdf: 2300,
          devise: "USD",
        },
      ],
    },
  ];

  it("Actif USD = Passif USD = 300000 et bilan équilibré", () => {
    const bilan = computeBilanSycebnl(ecritures, comptes, {
      date: "2026-12-31",
      libelleEntite: "DINAC",
      exercice: "2026",
    });
    const banque = findLigne(bilan, "521000");
    const fonds = findLigne(bilan, "16500");
    assert.equal(Number(banque.montantUsd), 300000);
    assert.equal(Number(fonds.montantUsd), 300000);
    assert.equal(Number(bilan.actif.totalUsd), 300000);
    assert.equal(Number(bilan.passif.totalUsd), 300000);
    assert.equal(bilan.equilibreUsd, true);
    assert.equal(bilan.equilibreCdf, true);
    assert.equal(bilan.equilibre, true);
  });
});
