/**
 * Bilans observables, bilan légal en francs, export complet.
 * Run: node --test src/lib/sycebnl-bilan.legal-export.test.mjs
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bilanToCsv,
  bilanToCsvComplet,
  bilanToCsvLegal,
  computeBilanSycebnl,
} from "./sycebnl-bilan.js";

const comptes = [
  {
    id: "c-521000",
    numero: "521000",
    libelle: "Banques locales",
    classe: 5,
    type_compte: "actif",
    sens_solde: "debiteur",
    actif: true,
  },
  {
    id: "c-162000",
    numero: "162000",
    libelle: "Fonds d’investissement reçus",
    classe: 1,
    type_compte: "passif",
    sens_solde: "crediteur",
    actif: true,
  },
];

const ecritures = [
  {
    id: "e1",
    date_ecriture: "2026-01-15",
    libelle: "Réception USD",
    journal_code: "BQ",
    numero: 1,
    lignes: [
      {
        compte_id: "c-521000",
        debit: 100,
        credit: 0,
        taux_cdf: 2300,
        devise: "USD",
      },
      {
        compte_id: "c-162000",
        debit: 0,
        credit: 100,
        taux_cdf: 2300,
        devise: "USD",
      },
    ],
  },
];

describe("bilan légal et export complet", () => {
  const bilan = computeBilanSycebnl(ecritures, comptes, {
    date: "2026-12-31",
    libelleEntite: "DINAC",
    exercice: "2026",
  });

  it("garde le CSV observable actuel, USD avant CDF", () => {
    const csv = bilanToCsv(bilan);
    assert.match(csv, /^cote;poste;numero;libelle;montant;montant_usd;montant_cdf/);
    assert.match(csv, /521000/);
  });

  it("exporte le bilan légal : origine USD puis CDF, puis contrevaleur", () => {
    const csv = bilanToCsvLegal(bilan);
    assert.match(
      csv,
      /^cote;poste;numero;libelle;montant_usd_origine;montant_cdf_origine;contrevaleur_cdf/
    );
    assert.match(csv, /521000;Banques locales;100,00;0,00;230000,00/);
    assert.doesNotMatch(csv, /;0;/);
    assert.match(csv, /0,00/);
    assert.ok(csv.indexOf("montant_usd_origine") < csv.indexOf("montant_cdf_origine"));
  });

  it("exporte le bilan complet dans la devise choisie, sans retirer la forme actuelle", () => {
    const cdf = bilanToCsvComplet(bilan, { devise: "CDF" });
    assert.match(cdf, /devise;montant;cours_fc_par_usd;mention/);
    assert.match(cdf, /CDF;230000,00/);
    const usd = bilanToCsvComplet(bilan, { devise: "USD", tauxFcParUsd: 2300 });
    assert.match(usd, /USD;100,00/);
    assert.match(usd, /Ne remplace pas le bilan légal en francs/);
    const deux = bilanToCsvComplet(bilan, { devise: "DEUX", tauxFcParUsd: 2300 });
    assert.match(deux, /montant_usd;montant_cdf/);
    assert.throws(
      () => bilanToCsvComplet(bilan, { devise: "USD" }),
      /TAUX_EXPORT_BILAN_REQUIS/
    );
  });
});
