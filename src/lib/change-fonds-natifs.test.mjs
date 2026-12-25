/**
 * Change automatique 478 et plafond des fonds projet en devises natives.
 * Run: node --import ./scripts/register-ts-resolve.mjs --test src/lib/change-fonds-natifs.test.mjs
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  montantsReglementAuto,
  ouvrirChangeSurPiece,
} from "./change-auto.ts";
import { controlerFondsPrealables } from "./fonds-prealables.ts";
import {
  controlerFondsProjetApresPiece,
  impactPieceFondsProjet,
  imputerMouvementsPiece,
} from "./projet-fonds-regles.ts";
import { usdPourCouvrirCdf } from "./currency.ts";

const comptes = new Map([
  ["641", { id: "641", numero: "641000", classe: 6 }],
  ["521", { id: "521", numero: "521000", classe: 5 }],
  ["478100", { id: "478100", numero: "478100", classe: 4 }],
  ["478200", { id: "478200", numero: "478200", classe: 4 }],
  ["462", { id: "462", numero: "462000", classe: 4 }],
]);

const comptesImpact = new Map(
  [...comptes.values()].map((c) => [c.id, { numero: c.numero, classe: c.classe }])
);

function soldesProjet(natif) {
  return {
    prj: {
      axeId: "prj",
      fondsDecaisses: natif.recusCdf,
      fondsUtilises: natif.utilisesCdf,
      fondsDisponible: natif.disponibleCdf,
      sourceDecaisses: "ecritures",
      devise: "CDF",
      natif,
    },
  };
}

describe("plafond fonds projet natif", () => {
  it("refuse une dépense CDF tant que seuls des fonds USD sont reçus", () => {
    const lignes = [
      { compteId: "641", debit: 230000, credit: 0, devise: "CDF" },
      { compteId: "521", debit: 0, credit: 230000, devise: "CDF" },
    ];
    const impact = impactPieceFondsProjet(lignes, comptesImpact, "prj");
    const check = controlerFondsProjetApresPiece({
      soldesAvant: soldesProjet({
        recusCdf: 0,
        recusUsd: 1000,
        utilisesCdf: 0,
        utilisesUsd: 0,
        disponibleCdf: 0,
        disponibleUsd: 1000,
      }),
      impact,
    });
    assert.equal(check.ok, false);
    assert.equal(check.detail.devise, "CDF");
    assert.equal(impact.prj.deltaUtilisesCdf, 230000);
    assert.equal(impact.prj.deltaUtilisesUsd, 0);
  });

  it("accepte la même dépense quand le change sort l’USD et que l’USD décaissé suffit", () => {
    const { montantUsd, residuCdf } = usdPourCouvrirCdf(230000, 2300);
    const ouvert = ouvrirChangeSurPiece({
      lignes: [
        { compteId: "641", debit: 230000, credit: 0, devise: "CDF" },
        { compteId: "521", debit: 0, credit: 230000, devise: "CDF" },
      ],
      comptesById: comptes,
      compteChangeUsdId: "478100",
      compteChangeCdfId: "478200",
      tauxDirectionUsd: 2300,
      soldeTresoCdf: 0,
      soldeTresoUsd: 1000,
      disponibleProjetCdf: 0,
      disponibleProjetUsd: 1000,
    });
    assert.equal(ouvert.ouvert, true);
    assert.equal(
      ouvert.lignes.some((l) => l.compteId === "478100" || l.compteId === "478200"),
      false
    );
    assert.equal(
      ouvert.lignes.some((l) => l.compteId === "521" && l.devise === "USD"),
      true
    );
    const impact = impactPieceFondsProjet(ouvert.lignes, comptesImpact, "prj");
    assert.equal(impact.prj.deltaUtilisesCdf, residuCdf > 0.009 ? residuCdf : 0);
    assert.equal(impact.prj.deltaUtilisesUsd, montantUsd);
    const check = controlerFondsProjetApresPiece({
      soldesAvant: soldesProjet({
        recusCdf: 0,
        recusUsd: 1000,
        utilisesCdf: 0,
        utilisesUsd: 0,
        disponibleCdf: 0,
        disponibleUsd: 1000,
      }),
      impact,
    });
    assert.equal(check.ok, true);
  });

  it("refuse si la trésorerie de la devise décaissée est insuffisante", () => {
    const { montantUsd } = usdPourCouvrirCdf(150000, 2300);
    const check = controlerFondsPrealables({
      lignes: [
        { compteId: "521", debit: 0, credit: montantUsd, devise: "USD" },
      ],
      comptes: [
        {
          id: "521",
          numero: "521000",
          libelle: "Banque",
          classe: 5,
          sens_solde: "debiteur",
        },
      ],
      soldesAvant: new Map([
        ["521:USD", 10],
        ["521:CDF", 0],
      ]),
    });
    assert.equal(check.ok, false);
    assert.equal(check.detail.devise, "USD");
  });
});

describe("ouverture automatique du change", () => {
  it("bascule vers l’autre devise sans choix de mode si la trésorerie CDF manque", () => {
    const choisi = montantsReglementAuto({
      sens: "PAIEMENT",
      deviseObligation: "CDF",
      montantObligation: 230000,
      tauxDirectionUsd: 2300,
      soldeTresoCdf: 0,
      soldeTresoUsd: 200,
      disponibleProjetCdf: 0,
      disponibleProjetUsd: 200,
      controlerFondsProjet: true,
    });
    assert.equal(choisi.ouvertAuto, true);
    assert.ok(choisi.montantUsd > 0);
  });

  it("n’impute pas une contrevaleur : utilisés USD natifs après change", () => {
    const impact = imputerMouvementsPiece([
      {
        axeProjetId: "prj",
        numero: "641000",
        classe: 6,
        devise: "CDF",
        debit: 230000,
        credit: 0,
      },
      {
        axeProjetId: "prj",
        numero: "521000",
        classe: 5,
        devise: "USD",
        debit: 0,
        credit: 100,
      },
      {
        axeProjetId: "prj",
        numero: "478100",
        classe: 4,
        devise: "USD",
        debit: 100,
        credit: 0,
      },
      {
        axeProjetId: "prj",
        numero: "478200",
        classe: 4,
        devise: "CDF",
        debit: 0,
        credit: 230000,
      },
    ]);
    assert.equal(impact.deltaUtilisesUsd, 100);
    assert.equal(impact.deltaUtilisesCdf, 0);
  });
});
