/**
 * Factures impayées avant fonds : bilan natif équilibré, paiement seulement validé.
 * Run: node --import ./scripts/register-ts-resolve.mjs --test src/lib/factures-impayees-bilan.test.mjs
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  factureResteImpayee,
  paiementSoldeLaFacture,
} from "./factures-impayees.ts";
import { pieceEstAchatCredit, pieceEstPaiementFournisseur } from "./achat-credit-echeance.ts";
import { pieceCorrespondPrefixeLigne } from "./budget-saisie-regles.ts";
import { ouvrirChangeSurPiece, piecePortePositionsChange } from "./change-auto.ts";
import {
  controlerFondsProjetApresPiece,
  impactPieceFondsProjet,
} from "./projet-fonds-regles.ts";
import { controleReglement } from "./relances-suivi.ts";
import { soldesRelance } from "./relances-tiers.ts";
import { computeBilanSycebnl } from "./sycebnl-bilan.js";

const comptes = [
  { id: "601", numero: "601000", classe: 6 },
  { id: "641", numero: "641000", classe: 6 },
  { id: "401", numero: "401000", classe: 4 },
  { id: "421", numero: "421000", classe: 4 },
  { id: "408", numero: "408000", classe: 4 },
  { id: "701", numero: "701000", classe: 7 },
  { id: "521", numero: "521000", classe: 5 },
  { id: "478100", numero: "478100", classe: 4 },
  { id: "478200", numero: "478200", classe: 4 },
];

const comptesImpact = new Map(
  comptes.map((c) => [c.id, { numero: c.numero, classe: c.classe }])
);
const comptesChange = new Map(
  comptes.map((c) => [c.id, { id: c.id, numero: c.numero, classe: c.classe }])
);

const planBilan = [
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
    id: "641",
    numero: "641000",
    libelle: "Rémunérations",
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
    id: "421",
    numero: "421000",
    libelle: "Personnel dû",
    classe: 4,
    type_compte: "passif",
    sens_solde: "crediteur",
    actif: true,
    devise: "CDF",
  },
  {
    id: "408",
    numero: "408000",
    libelle: "Bailleurs à recevoir",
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
    id: "521",
    numero: "521000",
    libelle: "Banque",
    classe: 5,
    type_compte: "actif",
    sens_solde: "debiteur",
    actif: true,
    devise: "CDF",
  },
  {
    id: "c-401-usd",
    numero: "401100",
    libelle: "Fournisseurs USD",
    classe: 4,
    type_compte: "passif",
    sens_solde: "crediteur",
    actif: true,
    devise: "USD",
  },
  {
    id: "c-601-usd",
    numero: "601100",
    libelle: "Achats USD",
    classe: 6,
    type_compte: "charge",
    sens_solde: "debiteur",
    actif: true,
    devise: "USD",
  },
  {
    id: "c-521-usd",
    numero: "521100",
    libelle: "Banque USD",
    classe: 5,
    type_compte: "actif",
    sens_solde: "debiteur",
    actif: true,
    devise: "USD",
  },
];

function soldesProjet(natif) {
  return {
    prj: {
      axeId: "prj",
      fondsDecaisses: natif.recusCdf,
      fondsUtilises: natif.utilisesCdf,
      fondsDisponible: natif.disponibleCdf,
      sourceDecaisses: natif.recusCdf || natif.recusUsd ? "ecritures" : "aucun",
      devise: "CDF",
      natif,
    },
  };
}

function ligneBilan(compteId, debit, credit, devise, taux) {
  return {
    compte_id: compteId,
    debit,
    credit,
    devise,
    taux_cdf: taux,
  };
}

function assertBilanEquilibre(ecritures) {
  const bilan = computeBilanSycebnl(ecritures, planBilan, {
    date: "2026-12-22",
    libelleEntite: "DINAC",
    exercice: "2026",
  });
  assert.equal(bilan.equilibreCdf, true);
  assert.equal(bilan.equilibreUsd, true);
  assert.equal(bilan.actif.totalCdf, bilan.passif.totalCdf);
  assert.equal(bilan.actif.totalUsd, bilan.passif.totalUsd);
  return bilan;
}

const achatCdf = [
  { compteId: "601", debit: 230000, credit: 0, devise: "CDF" },
  { compteId: "401", debit: 0, credit: 230000, devise: "CDF" },
];
const agentCdf = [
  { compteId: "641", debit: 150000, credit: 0, devise: "CDF" },
  { compteId: "421", debit: 0, credit: 150000, devise: "CDF" },
];
const factureBailleur = [
  { compteId: "408", debit: 500000, credit: 0, devise: "CDF" },
  { compteId: "701", debit: 0, credit: 500000, devise: "CDF" },
];
const paiementFournisseur = [
  { compteId: "401", debit: 230000, credit: 0, devise: "CDF" },
  { compteId: "521", debit: 0, credit: 230000, devise: "CDF" },
];

describe("constatation avant fonds", () => {
  it("passe au bilan en créance ou dette, sans trésorerie fictive, Actif = Passif", () => {
    const bilan = assertBilanEquilibre([
      {
        id: "e-fournisseur",
        lignes: [
          ligneBilan("601", 230000, 0, "CDF", 1),
          ligneBilan("401", 0, 230000, "CDF", 1),
        ],
      },
      {
        id: "e-agent",
        lignes: [
          ligneBilan("641", 150000, 0, "CDF", 1),
          ligneBilan("421", 0, 150000, "CDF", 1),
        ],
      },
      {
        id: "e-bailleur",
        lignes: [
          ligneBilan("408", 500000, 0, "CDF", 1),
          ligneBilan("701", 0, 500000, "CDF", 1),
        ],
      },
      {
        id: "e-usd",
        lignes: [
          ligneBilan("c-601-usd", 100, 0, "USD", 2300),
          ligneBilan("c-401-usd", 0, 100, "USD", 2300),
        ],
      },
    ]);
    assert.equal(bilan.parDevise.CDF.tresorerie, 0);
    assert.equal(bilan.parDevise.USD.tresorerie, 0);
    const hits401 = [];
    for (const poste of bilan.passif.postes || []) {
      for (const l of poste.lignes || []) {
        if (l.numero === "401000" || l.numero === "421000") hits401.push(l);
      }
    }
    assert.ok(hits401.length >= 1);
    const hits408 = [];
    for (const poste of bilan.actif.postes || []) {
      for (const l of poste.lignes || []) {
        if (l.numero === "408000") hits408.push(l);
      }
    }
    assert.equal(hits408.length, 1);
    assert.equal(Number(hits408[0].montantCdf), 500000);
  });

  it("n’augmente pas les fonds disponibles et n’ouvre pas de change", () => {
    for (const piece of [achatCdf, agentCdf, factureBailleur]) {
      const impact = impactPieceFondsProjet(piece, comptesImpact, "prj");
      assert.equal(impact.prj.deltaRecusCdf, 0);
      assert.equal(impact.prj.deltaUtilisesCdf, 0);
      const check = controlerFondsProjetApresPiece({
        soldesAvant: soldesProjet({
          recusCdf: 0,
          recusUsd: 0,
          utilisesCdf: 0,
          utilisesUsd: 0,
          disponibleCdf: 0,
          disponibleUsd: 0,
        }),
        impact,
      });
      assert.equal(check.ok, true);
    }
    assert.equal(pieceEstAchatCredit(achatCdf, comptes), true);
    const ouvert = ouvrirChangeSurPiece({
      lignes: achatCdf,
      comptesById: comptesChange,
      compteChangeUsdId: "478100",
      compteChangeCdfId: "478200",
      tauxDirectionUsd: 2300,
      soldeTresoCdf: 0,
      soldeTresoUsd: 1000,
      disponibleProjetCdf: 0,
      disponibleProjetUsd: 1000,
    });
    assert.equal(ouvert.ouvert, false);
    assert.equal(piecePortePositionsChange(ouvert.lignes, comptesChange), false);
    assert.equal(pieceCorrespondPrefixeLigne(["601000", "401000"], "601"), true);
    assert.equal(pieceCorrespondPrefixeLigne(["641000", "421000"], "641"), true);
    assert.equal(pieceCorrespondPrefixeLigne(["408000", "701000"], "701"), true);
  });
});

describe("impayé, paiement non validé, paiement validé", () => {
  it("la facture reste impayée tant que le paiement n’est pas dans les livres", () => {
    assert.equal(
      factureResteImpayee({
        constatationDansLesLivres: true,
        paiementDansLesLivres: false,
      }),
      true
    );
    assert.equal(paiementSoldeLaFacture(false), false);
    const ouverts = soldesRelance(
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
    assert.equal(ouverts.length, 1);
    assert.equal(ouverts[0].solde, -230000);
    assert.equal(ouverts[0].devise, "CDF");
  });

  it("un paiement encore au brouillard ne solde pas le crédit", () => {
    assert.equal(pieceEstPaiementFournisseur(paiementFournisseur, comptes), true);
    assert.equal(
      factureResteImpayee({
        constatationDansLesLivres: true,
        paiementDansLesLivres: false,
      }),
      true
    );
    const encoreOuvert = soldesRelance(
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
    assert.equal(encoreOuvert[0].solde, -230000);
  });

  it("le paiement validé solde la facture et le bilan reste équilibré", () => {
    assert.equal(paiementSoldeLaFacture(true), true);
    assert.equal(
      factureResteImpayee({
        constatationDansLesLivres: true,
        paiementDansLesLivres: true,
      }),
      false
    );
    const soldes = soldesRelance(
      [
        {
          tiersId: "four",
          date: "2026-11-01",
          debit: 0,
          credit: 230000,
          devise: "CDF",
        },
        {
          tiersId: "four",
          date: "2026-12-10",
          debit: 230000,
          credit: 0,
          devise: "CDF",
        },
      ],
      "2026-12-22"
    );
    assert.equal(soldes.length, 0);

    const impactPaiement = impactPieceFondsProjet(
      paiementFournisseur,
      comptesImpact,
      "prj"
    );
    assert.equal(impactPaiement.prj.deltaUtilisesCdf, 230000);
    const bloque = controlerFondsProjetApresPiece({
      soldesAvant: soldesProjet({
        recusCdf: 0,
        recusUsd: 1000,
        utilisesCdf: 0,
        utilisesUsd: 0,
        disponibleCdf: 0,
        disponibleUsd: 1000,
      }),
      impact: impactPaiement,
    });
    assert.equal(bloque.ok, false);
    const accepte = controlerFondsProjetApresPiece({
      soldesAvant: soldesProjet({
        recusCdf: 230000,
        recusUsd: 0,
        utilisesCdf: 0,
        utilisesUsd: 0,
        disponibleCdf: 230000,
        disponibleUsd: 0,
      }),
      impact: impactPaiement,
    });
    assert.equal(accepte.ok, true);

    const treso = controleReglement({
      montant: 230000,
      soldeOuvert: 230000,
      devise: "CDF",
      tresorerieDisponible: 0,
      projetDisponible: 230000,
      consommeFondsProjet: true,
    });
    assert.equal(treso.ok, false);

    const bilan = assertBilanEquilibre([
      {
        id: "e-achat",
        lignes: [
          ligneBilan("601", 230000, 0, "CDF", 1),
          ligneBilan("401", 0, 230000, "CDF", 1),
        ],
      },
      {
        id: "e-fonds",
        lignes: [
          ligneBilan("521", 230000, 0, "CDF", 1),
          ligneBilan("701", 0, 230000, "CDF", 1),
        ],
      },
      {
        id: "e-paiement",
        lignes: [
          ligneBilan("401", 230000, 0, "CDF", 1),
          ligneBilan("521", 0, 230000, "CDF", 1),
        ],
      },
    ]);
    assert.equal(bilan.parDevise.CDF.tresorerie, 0);
  });

  it("l’encaissement de la créance bailleur fait entrer les fonds, sans trésorerie fictive avant", () => {
    const encaissement = [
      { compteId: "521", debit: 500000, credit: 0, devise: "CDF" },
      { compteId: "408", debit: 0, credit: 500000, devise: "CDF" },
    ];
    const impact = impactPieceFondsProjet(encaissement, comptesImpact, "prj");
    assert.equal(impact.prj.deltaRecusCdf, 500000);
    assert.equal(impact.prj.deltaUtilisesCdf, 0);
    assert.equal(pieceCorrespondPrefixeLigne(["521000", "408000"], "701"), true);
    assertBilanEquilibre([
      {
        id: "e-facture",
        lignes: [
          ligneBilan("408", 500000, 0, "CDF", 1),
          ligneBilan("701", 0, 500000, "CDF", 1),
        ],
      },
      {
        id: "e-encaisse",
        lignes: [
          ligneBilan("521", 500000, 0, "CDF", 1),
          ligneBilan("408", 0, 500000, "CDF", 1),
        ],
      },
    ]);
  });

  it("l’achat au comptant 601/521 continue d’exiger les fonds de la devise", () => {
    const impact = impactPieceFondsProjet(
      [
        { compteId: "601", debit: 230000, credit: 0, devise: "CDF" },
        { compteId: "521", debit: 0, credit: 230000, devise: "CDF" },
      ],
      comptesImpact,
      "prj"
    );
    assert.equal(impact.prj.deltaUtilisesCdf, 230000);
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
  });
});
