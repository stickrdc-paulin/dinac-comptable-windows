/**
 * Plafond d’engagement avant fonds.
 * Run: node --import ./scripts/register-ts-resolve.mjs --test src/lib/engagement-avant-fonds.test.mjs
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  controlerEngagementAvantFonds,
  montantConstatationAvantFonds,
  pieceEstFactureBailleurAvantFonds,
  refusAutorisationEngagement,
} from "./engagement-avant-fonds-regles.ts";
import { canAutoriserEngagement } from "./roles.ts";
import {
  controlerFondsProjetApresPiece,
  impactPieceFondsProjet,
} from "./projet-fonds-regles.ts";
import { soldesRelance } from "./relances-tiers.ts";
import { computeBilanSycebnl } from "./sycebnl-bilan.js";
import { controleReglement } from "./relances-suivi.ts";
import { factureResteImpayee } from "./factures-impayees.ts";

const comptesImpact = new Map([
  ["601", { numero: "601000", classe: 6 }],
  ["401", { numero: "401000", classe: 4 }],
  ["641", { numero: "641000", classe: 6 }],
  ["421", { numero: "421000", classe: 4 }],
  ["408", { numero: "408000", classe: 4 }],
  ["701", { numero: "701000", classe: 7 }],
  ["521", { numero: "521000", classe: 5 }],
]);

function soldes(natif) {
  return {
    axeId: "prj",
    fondsDecaisses: natif.recusCdf,
    fondsUtilises: natif.utilisesCdf,
    fondsDisponible: natif.disponibleCdf,
    sourceDecaisses: "aucun",
    devise: "CDF",
    natif,
  };
}

const zero = {
  recusCdf: 0,
  recusUsd: 0,
  utilisesCdf: 0,
  utilisesUsd: 0,
  disponibleCdf: 0,
  disponibleUsd: 0,
};

const achat = [
  {
    axeProjetId: "prj",
    numero: "601000",
    classe: 6,
    devise: "CDF",
    debit: 230000,
    credit: 0,
  },
  {
    axeProjetId: "prj",
    numero: "401000",
    classe: 4,
    devise: "CDF",
    debit: 0,
    credit: 230000,
  },
];

describe("autorisation d’engagement", () => {
  it("réserve le plafond à l’ordonnateur et au validateur", () => {
    assert.equal(canAutoriserEngagement("administrateur"), true);
    assert.equal(canAutoriserEngagement("validateur"), true);
    assert.equal(canAutoriserEngagement("saisie"), false);
    assert.equal(canAutoriserEngagement("tresorerie"), false);
    assert.equal(canAutoriserEngagement("consultation"), false);
  });

  it("refuse un plafond sur facture bailleur s’il n’y a pas de créance ouverte", () => {
    assert.match(
      String(
        refusAutorisationEngagement({
          source: "facture_bailleur",
          montant: 500000,
          devise: "CDF",
          creanceOuverte: 0,
        })
      ),
      /Aucune facture bailleur impayée/
    );
    assert.equal(
      refusAutorisationEngagement({
        source: "facture_bailleur",
        montant: 500000,
        devise: "CDF",
        creanceOuverte: 500000,
      }),
      null
    );
    assert.equal(
      refusAutorisationEngagement({
        source: "somme_decidee",
        montant: 230000,
        devise: "CDF",
        creanceOuverte: 0,
      }),
      null
    );
  });
});

describe("constatation avant fonds", () => {
  it("refuse sans autorisation", () => {
    const piece = montantConstatationAvantFonds(achat);
    assert.equal(piece.cdf, 230000);
    const check = controlerEngagementAvantFonds({
      axeProjetId: "prj",
      piece,
      soldes: soldes(zero),
      plafond: { autoriseCdf: 0, autoriseUsd: 0 },
      engagements: {
        sansCaisseCdf: 0,
        sansCaisseUsd: 0,
        creanceOuverteCdf: 0,
        creanceOuverteUsd: 0,
      },
    });
    assert.equal(check.ok, false);
    assert.equal(check.detail.code, "ENGAGEMENT_SANS_AUTORISATION");
  });

  it("accepte tant que le plafond couvre la pièce, refuse au-delà", () => {
    const piece = montantConstatationAvantFonds(achat);
    const ok = controlerEngagementAvantFonds({
      axeProjetId: "prj",
      piece,
      soldes: soldes(zero),
      plafond: { autoriseCdf: 230000, autoriseUsd: 0 },
      engagements: {
        sansCaisseCdf: 0,
        sansCaisseUsd: 0,
        creanceOuverteCdf: 500000,
        creanceOuverteUsd: 0,
      },
    });
    assert.equal(ok.ok, true);
    const trop = controlerEngagementAvantFonds({
      axeProjetId: "prj",
      piece,
      soldes: soldes(zero),
      plafond: { autoriseCdf: 230000, autoriseUsd: 0 },
      engagements: {
        sansCaisseCdf: 100000,
        sansCaisseUsd: 0,
        creanceOuverteCdf: 500000,
        creanceOuverteUsd: 0,
      },
    });
    assert.equal(trop.ok, false);
    assert.equal(trop.detail.code, "ENGAGEMENT_AU_DELA_PLAFOND");
  });

  it("laisse l’achat à crédit si les fonds de la devise sont déjà reçus", () => {
    const check = controlerEngagementAvantFonds({
      axeProjetId: "prj",
      piece: { cdf: 230000, usd: 0 },
      soldes: soldes({
        recusCdf: 230000,
        recusUsd: 0,
        utilisesCdf: 0,
        utilisesUsd: 0,
        disponibleCdf: 230000,
        disponibleUsd: 0,
      }),
      plafond: { autoriseCdf: 0, autoriseUsd: 0 },
    });
    assert.equal(check.ok, true);
  });

  it("n’augmente pas les disponibles et ne solde pas la facture bailleur", () => {
    const impact = impactPieceFondsProjet(
      [
        { compteId: "601", debit: 230000, credit: 0, devise: "CDF" },
        { compteId: "401", debit: 0, credit: 230000, devise: "CDF" },
      ],
      comptesImpact,
      "prj"
    );
    assert.equal(impact.prj.deltaRecusCdf, 0);
    assert.equal(impact.prj.deltaUtilisesCdf, 0);
    const facture = [
      {
        axeProjetId: "prj",
        numero: "408000",
        classe: 4,
        devise: "CDF",
        debit: 500000,
        credit: 0,
      },
      {
        axeProjetId: "prj",
        numero: "701000",
        classe: 7,
        devise: "CDF",
        debit: 0,
        credit: 500000,
      },
    ];
    assert.equal(pieceEstFactureBailleurAvantFonds(facture), true);
    assert.equal(montantConstatationAvantFonds(facture).cdf, 0);
    const impactFacture = impactPieceFondsProjet(
      [
        { compteId: "408", debit: 500000, credit: 0, devise: "CDF" },
        { compteId: "701", debit: 0, credit: 500000, devise: "CDF" },
      ],
      comptesImpact,
      "prj"
    );
    assert.equal(impactFacture.prj.deltaRecusCdf, 0);
    assert.equal(
      factureResteImpayee({
        constatationDansLesLivres: true,
        paiementDansLesLivres: false,
      }),
      true
    );
  });
});

describe("réception, paiement, bilan", () => {
  it("la réception en trésorerie solde la facture bailleur et fait entrer les fonds", () => {
    const avant = soldesRelance(
      [
        {
          tiersId: "bailleur",
          date: "2026-11-01",
          debit: 500000,
          credit: 0,
          devise: "CDF",
        },
      ],
      "2026-12-22"
    );
    assert.equal(avant[0].solde, 500000);
    const apres = soldesRelance(
      [
        {
          tiersId: "bailleur",
          date: "2026-11-01",
          debit: 500000,
          credit: 0,
          devise: "CDF",
        },
        {
          tiersId: "bailleur",
          date: "2026-12-15",
          debit: 0,
          credit: 500000,
          devise: "CDF",
        },
      ],
      "2026-12-22"
    );
    assert.equal(apres.length, 0);
    const impact = impactPieceFondsProjet(
      [
        { compteId: "521", debit: 500000, credit: 0, devise: "CDF" },
        { compteId: "408", debit: 0, credit: 500000, devise: "CDF" },
      ],
      comptesImpact,
      "prj"
    );
    assert.equal(impact.prj.deltaRecusCdf, 500000);
  });

  it("le paiement reste bloqué sans fonds reçus, et le crédit reste ouvert sans validation", () => {
    const paiement = impactPieceFondsProjet(
      [
        { compteId: "401", debit: 230000, credit: 0, devise: "CDF" },
        { compteId: "521", debit: 0, credit: 230000, devise: "CDF" },
      ],
      comptesImpact,
      "prj"
    );
    const bloque = controlerFondsProjetApresPiece({
      soldesAvant: { prj: soldes(zero) },
      impact: paiement,
    });
    assert.equal(bloque.ok, false);
    const relance = soldesRelance(
      [
        {
          tiersId: "four",
          date: "2026-11-01",
          debit: 0,
          credit: 230000,
          devise: "CDF",
        },
      ],
      "2026-12-22"
    );
    assert.equal(relance[0].solde, -230000);
    const treso = controleReglement({
      montant: 230000,
      soldeOuvert: 230000,
      devise: "CDF",
      tresorerieDisponible: 0,
      projetDisponible: 0,
      consommeFondsProjet: true,
    });
    assert.equal(treso.ok, false);
  });

  it("le bilan reste équilibré, CDF et USD, sans trésorerie fictive", () => {
    const comptes = [
      {
        id: "601",
        numero: "601000",
        libelle: "Achats",
        classe: 6,
        type_compte: "charge",
        sens_solde: "debiteur",
        actif: true,
        devise: "CDF",
      },
      {
        id: "401",
        numero: "401000",
        libelle: "Fournisseurs",
        classe: 4,
        type_compte: "passif",
        sens_solde: "crediteur",
        actif: true,
        devise: "CDF",
      },
      {
        id: "408",
        numero: "408000",
        libelle: "Bailleurs",
        classe: 4,
        type_compte: "actif",
        sens_solde: "debiteur",
        actif: true,
        devise: "CDF",
      },
      {
        id: "701",
        numero: "701000",
        libelle: "Subventions",
        classe: 7,
        type_compte: "produit",
        sens_solde: "crediteur",
        actif: true,
        devise: "CDF",
      },
      {
        id: "601u",
        numero: "601100",
        libelle: "Achats USD",
        classe: 6,
        type_compte: "charge",
        sens_solde: "debiteur",
        actif: true,
        devise: "USD",
      },
      {
        id: "401u",
        numero: "401100",
        libelle: "Fournisseurs USD",
        classe: 4,
        type_compte: "passif",
        sens_solde: "crediteur",
        actif: true,
        devise: "USD",
      },
    ];
    const bilan = computeBilanSycebnl(
      [
        {
          id: "e1",
          lignes: [
            { compte_id: "601", debit: 230000, credit: 0, devise: "CDF", taux_cdf: 1 },
            { compte_id: "401", debit: 0, credit: 230000, devise: "CDF", taux_cdf: 1 },
          ],
        },
        {
          id: "e2",
          lignes: [
            { compte_id: "408", debit: 500000, credit: 0, devise: "CDF", taux_cdf: 1 },
            { compte_id: "701", debit: 0, credit: 500000, devise: "CDF", taux_cdf: 1 },
          ],
        },
        {
          id: "e3",
          lignes: [
            { compte_id: "601u", debit: 80, credit: 0, devise: "USD", taux_cdf: 2300 },
            { compte_id: "401u", debit: 0, credit: 80, devise: "USD", taux_cdf: 2300 },
          ],
        },
      ],
      comptes,
      { date: "2026-12-22", libelleEntite: "DINAC", exercice: "2026" }
    );
    assert.equal(bilan.equilibreCdf, true);
    assert.equal(bilan.equilibreUsd, true);
    assert.equal(bilan.actif.totalCdf, bilan.passif.totalCdf);
    assert.equal(bilan.actif.totalUsd, bilan.passif.totalUsd);
    assert.equal(bilan.parDevise.CDF.tresorerie, 0);
    assert.equal(bilan.parDevise.USD.tresorerie, 0);
  });
});
