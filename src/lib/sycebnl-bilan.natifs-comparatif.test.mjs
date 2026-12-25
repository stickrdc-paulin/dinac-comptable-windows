/**
 * Bilan : natifs USD/CDF, 401000 débiteur CDF / créditeur USD, comparatif N−1.
 * Run: node --test src/lib/sycebnl-bilan.natifs-comparatif.test.mjs
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  appliquerComparatifN1,
  bilanToCsv,
  computeBilanSycebnl,
} from "./sycebnl-bilan.js";

function findLignes(bilan, numero) {
  const out = [];
  for (const cote of [
    ["actif", bilan.actif],
    ["passif", bilan.passif],
  ]) {
    for (const p of cote[1].postes || []) {
      for (const l of p.lignes || []) {
        if (String(l.numero) === String(numero)) {
          out.push({ cote: cote[0], poste: p.code, ligne: l });
        }
      }
    }
  }
  return out;
}

const comptes = [
  {
    id: "c-401000",
    numero: "401000",
    libelle: "Fournisseurs",
    classe: 4,
    type_compte: "passif",
    sens_solde: "crediteur",
    actif: true,
    devise: "CDF",
  },
  {
    id: "c-401100",
    numero: "401100",
    libelle: "Fournisseurs USD",
    classe: 4,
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
  {
    id: "c-601000",
    numero: "601000",
    libelle: "Achats",
    classe: 6,
    type_compte: "charge",
    sens_solde: "debiteur",
    actif: true,
    devise: "CDF",
  },
  {
    id: "c-801000",
    numero: "801000",
    libelle: "Hors classes 1-7",
    classe: 8,
    type_compte: "hors_bilan",
    sens_solde: "debiteur",
    actif: true,
    devise: "CDF",
  },
];

/** Miroir des livres live 2026 : 401000 net débiteur CDF et crédit USD 25. */
const ecrituresN = [
  {
    id: "e-401-d",
    lignes: [
      {
        compte_id: "c-401000",
        debit: 500150,
        credit: 0,
        taux_cdf: 1,
        devise: "CDF",
      },
      {
        compte_id: "c-521000",
        debit: 0,
        credit: 500150,
        taux_cdf: 1,
        devise: "CDF",
      },
    ],
  },
  {
    id: "e-401-c-cdf",
    lignes: [
      {
        compte_id: "c-601000",
        debit: 1550,
        credit: 0,
        taux_cdf: 1,
        devise: "CDF",
      },
      {
        compte_id: "c-401000",
        debit: 0,
        credit: 1550,
        taux_cdf: 1,
        devise: "CDF",
      },
    ],
  },
  {
    id: "e-401-c-usd",
    lignes: [
      {
        compte_id: "c-601000",
        debit: 25,
        credit: 0,
        taux_cdf: 2300,
        devise: "USD",
      },
      {
        compte_id: "c-401000",
        debit: 0,
        credit: 25,
        taux_cdf: 2300,
        devise: "USD",
      },
    ],
  },
  {
    id: "e-401100",
    lignes: [
      {
        compte_id: "c-601000",
        debit: 200,
        credit: 0,
        taux_cdf: 2300,
        devise: "USD",
      },
      {
        compte_id: "c-401100",
        debit: 0,
        credit: 200,
        taux_cdf: 2300,
        devise: "USD",
      },
    ],
  },
  {
    id: "e-treso",
    lignes: [
      {
        compte_id: "c-521000",
        debit: 6900551350,
        credit: 0,
        taux_cdf: 1,
        devise: "CDF",
      },
      {
        compte_id: "c-521000",
        debit: 1301225,
        credit: 0,
        taux_cdf: 2300,
        devise: "USD",
      },
      {
        compte_id: "c-601000",
        debit: 0,
        credit: 6900551350,
        taux_cdf: 1,
        devise: "CDF",
      },
      {
        compte_id: "c-601000",
        debit: 0,
        credit: 1301225,
        taux_cdf: 2300,
        devise: "USD",
      },
    ],
  },
];

describe("401000 au bilan : CDF débiteur et USD créditeur", () => {
  it("montre 498 600,00 CDF à l’actif et 25,00 USD au passif, sans contrevaleur", () => {
    const bilan = computeBilanSycebnl(ecrituresN, comptes, {
      date: "2026-12-31",
      libelleEntite: "DINAC",
      exercice: "2026",
    });
    const hits = findLignes(bilan, "401000");
    const actif = hits.find((h) => h.cote === "actif");
    const passif = hits.find((h) => h.cote === "passif");
    assert.ok(actif, "401000 débiteur CDF doit être à l’actif");
    assert.ok(passif, "401000 créditeur USD doit rester au passif");
    assert.equal(Number(actif.ligne.montantCdf), 498600);
    assert.equal(Number(actif.ligne.montantUsd), 0);
    assert.equal(Number(passif.ligne.montantUsd), 25);
    assert.equal(Number(passif.ligne.montantCdf), 0);
    assert.notEqual(Number(actif.ligne.montantCdf), 441100);
  });

  it("garde 200,00 USD natifs sur 401100, pas 460 000,00 CDF", () => {
    const bilan = computeBilanSycebnl(ecrituresN, comptes, {
      date: "2026-12-31",
      libelleEntite: "DINAC",
      exercice: "2026",
    });
    const hits = findLignes(bilan, "401100");
    assert.equal(hits.length, 1);
    assert.equal(hits[0].cote, "passif");
    assert.equal(Number(hits[0].ligne.montantUsd), 200);
    assert.equal(Number(hits[0].ligne.montantCdf), 0);
  });

  it("n’envoie pas un compte de classe 8 au bilan", () => {
    const bilan = computeBilanSycebnl(
      [
        ...ecrituresN,
        {
          id: "e-hors",
          lignes: [
            {
              compte_id: "c-801000",
              debit: 10,
              credit: 0,
              taux_cdf: 1,
              devise: "CDF",
            },
            {
              compte_id: "c-521000",
              debit: 0,
              credit: 10,
              taux_cdf: 1,
              devise: "CDF",
            },
          ],
        },
      ],
      comptes,
      { date: "2026-12-31", libelleEntite: "DINAC", exercice: "2026" }
    );
    assert.equal(findLignes(bilan, "801000").length, 0);
  });
});

describe("comparatif N−1 : natifs, pas la contrevaleur", () => {
  const ecrituresN1 = [
    {
      id: "e-n1",
      lignes: [
        {
          compte_id: "c-521000",
          debit: 1000,
          credit: 0,
          taux_cdf: 1,
          devise: "CDF",
        },
        {
          compte_id: "c-401100",
          debit: 0,
          credit: 50,
          taux_cdf: 2300,
          devise: "USD",
        },
        {
          compte_id: "c-601000",
          debit: 50,
          credit: 0,
          taux_cdf: 2300,
          devise: "USD",
        },
        {
          compte_id: "c-401000",
          debit: 0,
          credit: 1000,
          taux_cdf: 1,
          devise: "CDF",
        },
      ],
    },
  ];

  it("conserve USD N et CDF N, plus USD N−1 et CDF N−1", () => {
    const bilanN = computeBilanSycebnl(ecrituresN, comptes, {
      date: "2026-12-31",
      libelleEntite: "DINAC",
      exercice: "2026",
    });
    const bilanN1 = computeBilanSycebnl(ecrituresN1, comptes, {
      date: "2025-12-31",
      libelleEntite: "DINAC",
      exercice: "2025",
    });
    const bilan = appliquerComparatifN1(bilanN, bilanN1);
    assert.equal(bilan.comparatif, true);
    const passif401100 = findLignes(bilan, "401100").find(
      (h) => h.cote === "passif"
    );
    assert.ok(passif401100);
    assert.equal(Number(passif401100.ligne.montantUsd), 200);
    assert.equal(Number(passif401100.ligne.montantCdf), 0);
    assert.equal(Number(passif401100.ligne.montantUsdN1), 50);
    assert.equal(Number(passif401100.ligne.montantCdfN1), 0);
    assert.notEqual(Number(passif401100.ligne.montantUsd), 0);

    const csv = bilanToCsv(bilan);
    assert.match(csv, /montant_usd;montant_cdf;montant_usd_n1;montant_cdf_n1/);
    assert.match(csv, /401100;Fournisseurs USD;200,00;0,00;50,00;0,00/);
    assert.doesNotMatch(csv, /460000/);
  });

  it("garde au comparatif un 401000 N−1 resté au passif", () => {
    const bilanN = computeBilanSycebnl(ecrituresN, comptes, {
      date: "2026-12-31",
      libelleEntite: "DINAC",
      exercice: "2026",
    });
    const bilanN1 = computeBilanSycebnl(ecrituresN1, comptes, {
      date: "2025-12-31",
      libelleEntite: "DINAC",
      exercice: "2025",
    });
    const bilan = appliquerComparatifN1(bilanN, bilanN1);
    const passifN1 = findLignes(bilan, "401000").find((h) => h.cote === "passif");
    assert.ok(passifN1, "le 401000 N−1 créditeur doit rester visible au passif");
    assert.equal(Number(passifN1.ligne.montantCdfN1), 1000);
    assert.equal(Number(passifN1.ligne.montantCdf), 0);
    assert.equal(Number(passifN1.ligne.montantUsd), 25);
  });
});
