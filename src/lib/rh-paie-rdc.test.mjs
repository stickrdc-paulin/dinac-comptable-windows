import test from "node:test";
import assert from "node:assert/strict";
import {
  RH_TAUX_DEFAUT,
  calculerBulletinRdc,
  calculerIrppAnnuel,
  calculerIrppMensuel,
  controlerOrdrePaiement,
  modeleEcriturePaie,
  motifsFondsOrdre,
  motifsFondsPersonnel,
  refusLiaisonSalaire,
  refusPieceSalaireUsd,
  refusSmigControle,
  ficheSousSmig,
  equivalentUsdAuTauxVente,
  montantFicheEnCdf,
} from "./rh-paie-rdc.ts";
import {
  buildLignesReglement,
  isBalancedNatifParDevise,
} from "./currency.ts";

test("IRPP annuel DGI : première tranche 3 %", () => {
  const impot = calculerIrppAnnuel(1_944_000, RH_TAUX_DEFAUT.irppBaremeAnnuel, 0.3);
  assert.equal(impot, 58_320);
});

test("IRPP annuel plafonné à 30 %", () => {
  const impot = calculerIrppAnnuel(100_000_000, RH_TAUX_DEFAUT.irppBaremeAnnuel, 0.3);
  assert.ok(impot <= 30_000_000 + 0.01);
});

test("IRPP mensuel CDF : barème annuel / 12", () => {
  const r = calculerIrppMensuel({
    baseMensuelle: 200_000,
    devise: "CDF",
    tauxDirectionFcParUsd: null,
    taux: RH_TAUX_DEFAUT,
  });
  // 200 000 × 12 = 2 400 000 → 3 % × 1 944 000 + 15 % × 456 000 = 126 720 / 12
  assert.equal(r.irpp, 10_560);
});

test("CNSS hors logement et transport", () => {
  const b = calculerBulletinRdc({
    agent: {
      salaire_base_mois: 1_000_000,
      indemnite_logement: 200_000,
      indemnite_transport: 50_000,
      jours_ouvrables_defaut: 26,
      devise: "CDF",
    },
    periode: "2026-12",
    joursPointes: 26,
    taux: RH_TAUX_DEFAUT,
  });
  assert.equal(b.brut, 1_250_000);
  assert.equal(b.assietteSociale, 1_000_000);
  assert.equal(b.cnssSalarie, 50_000);
  assert.equal(b.cnssEmployeur, 130_000);
  assert.equal(b.onem, 5_000);
  assert.ok(b.netAPayer < b.brut);
});

test("ordre bloqué si bulletin non validé ou montant ≠ net", () => {
  const r = controlerOrdrePaiement({
    agentsActifs: [
      { id: "a1", code: "A1", sousSmig: false },
      { id: "a2", code: "A2", sousSmig: true },
    ],
    bulletins: [
      { agentId: "a1", statut: "prepare", netAPayer: 100, montantPaiement: 90 },
    ],
  });
  assert.equal(r.ok, false);
  assert.ok(r.motifs.some((m) => /SMIG/.test(m)));
  assert.ok(r.motifs.some((m) => /non validé/.test(m)));
});

test("modèle d’écriture : charges, dettes, net, sans poster", () => {
  const lignes = modeleEcriturePaie({
    brut: 1000,
    cnssSalarie: 50,
    irpp: 30,
    net: 920,
    cnssEmployeur: 130,
    inpp: 20,
    onem: 5,
    devise: "CDF",
  });
  const debit = lignes.reduce((s, l) => s + l.debit, 0);
  const credit = lignes.reduce((s, l) => s + l.credit, 0);
  assert.equal(Math.round(debit * 100), Math.round(credit * 100));
  assert.ok(lignes.some((l) => l.compte === "422000" && l.credit === 920));
});

test("modèle d’écriture avec acompte reste équilibré", () => {
  const lignes = modeleEcriturePaie({
    brut: 1000,
    cnssSalarie: 50,
    irpp: 30,
    net: 820,
    cnssEmployeur: 130,
    inpp: 20,
    onem: 5,
    acomptes: 100,
    devise: "CDF",
  });
  const debit = lignes.reduce((s, l) => s + l.debit, 0);
  const credit = lignes.reduce((s, l) => s + l.credit, 0);
  assert.equal(Math.round(debit * 100), Math.round(credit * 100));
  assert.ok(lignes.some((l) => l.libelle === "Acomptes déjà versés" && l.credit === 100));
});

test("une fiche à salaire de base nul est sous le SMIG", () => {
  assert.equal(ficheSousSmig(0, 100_000), true);
  assert.equal(ficheSousSmig(Number.NaN, 100_000), true);
  assert.equal(ficheSousSmig(99_000, 100_000), true);
  assert.equal(ficheSousSmig(100_000, 100_000), false);
});

test("le SMIG bloque s’il n’est pas saisi, ou si le taux manque", () => {
  assert.match(
    String(
      refusSmigControle({
        smigDefini: false,
        deviseSmig: "CDF",
        devisePaie: "CDF",
        tauxDirectionFcParUsd: 2300,
      })
    ),
    /SMIG non saisi/
  );
  assert.match(
    String(
      refusSmigControle({
        smigDefini: true,
        deviseSmig: "CDF",
        devisePaie: "USD",
        tauxDirectionFcParUsd: null,
      })
    ),
    /Taux de vente USD/
  );
  assert.equal(
    refusSmigControle({
      smigDefini: true,
      deviseSmig: "CDF",
      devisePaie: "USD",
      tauxDirectionFcParUsd: 2300,
    }),
    null
  );
  assert.equal(
    refusSmigControle({
      smigDefini: true,
      deviseSmig: "CDF",
      devisePaie: "CDF",
      tauxDirectionFcParUsd: null,
    }),
    null
  );
});

test("l’ordre est bloqué si les fonds de la devise sont insuffisants", () => {
  assert.deepEqual(
    motifsFondsOrdre({ totalUsd: 100, totalCdf: 0, fondsUsd: 100, fondsCdf: 0 }),
    []
  );
  const motifs = motifsFondsOrdre({
    totalUsd: 120,
    totalCdf: 50,
    fondsUsd: 100,
    fondsCdf: 40,
  });
  assert.equal(motifs.length, 2);
  assert.match(motifs[0], /USD/);
  assert.match(motifs[1], /CDF/);
});

test("marquer payé exige trésorerie, devise, projet de la fiche et ligne", () => {
  const ligne = {
    numero: "641000",
    classe: 6,
    devise: "CDF",
    axeProjetId: "p1",
    budgetLigneId: "l1",
  };
  assert.match(
    String(
      refusLiaisonSalaire({
        devisePaiement: "CDF",
        projetFiche: "p1",
        lignes: [ligne],
      })
    ),
    /trésorerie/
  );
  assert.equal(
    refusLiaisonSalaire({
      devisePaiement: "CDF",
      projetFiche: "p1",
      lignes: [
        { ...ligne, numero: "521000", classe: 5 },
        ligne,
      ],
    }),
    null
  );
  assert.match(
    String(
      refusLiaisonSalaire({
        devisePaiement: "USD",
        projetFiche: "p1",
        lignes: [
          { ...ligne, numero: "521000", classe: 5, devise: "CDF" },
          ligne,
        ],
      })
    ),
    /devise/
  );
  assert.equal(
    refusLiaisonSalaire({
      devisePaiement: "CDF",
      projetFiche: "p1",
      lignes: [
        { ...ligne, numero: "521000", classe: 5, devise: "USD" },
        { ...ligne, devise: "CDF" },
      ],
    }),
    null
  );
  assert.match(
    String(
      refusLiaisonSalaire({
        devisePaiement: "CDF",
        projetFiche: "p1",
        lignes: [{ ...ligne, numero: "521000", classe: 5, budgetLigneId: null }],
      })
    ),
    /ligne/
  );
});

test("le salaire d’organisation n’est pas imputé à un projet, celui de projet suit la fiche", () => {
  const tresorerie = {
    numero: "521000",
    classe: 5,
    devise: "CDF",
    axeProjetId: null,
    budgetLigneId: "l1",
  };
  const chargeOrg = {
    numero: "641000",
    classe: 6,
    devise: "CDF",
    axeProjetId: null,
    budgetLigneId: "l1",
  };
  assert.equal(
    refusLiaisonSalaire({
      devisePaiement: "CDF",
      projetFiche: null,
      lignes: [tresorerie, chargeOrg],
    }),
    null
  );
  assert.match(
    String(
      refusLiaisonSalaire({
        devisePaiement: "CDF",
        projetFiche: null,
        lignes: [tresorerie, { ...chargeOrg, axeProjetId: "p1" }],
      })
    ),
    /organisation/
  );
  assert.match(
    String(
      refusLiaisonSalaire({
        devisePaiement: "CDF",
        projetFiche: "p1",
        lignes: [
          { ...tresorerie, axeProjetId: "p2" },
          { ...chargeOrg, axeProjetId: "p2" },
        ],
      })
    ),
    /projet de la fiche/
  );
});

test("les fonds de l’ordre ne mélangent pas l’organisation et chaque projet", () => {
  assert.deepEqual(
    motifsFondsPersonnel({
      organisation: {
        totalUsd: 10,
        totalCdf: 0,
        fondsUsd: 10,
        fondsCdf: 0,
      },
      projets: [
        {
          libelle: "P1 — Santé",
          totalUsd: 20,
          totalCdf: 0,
          fondsUsd: 20,
          fondsCdf: 0,
        },
      ],
    }),
    []
  );
  const motifs = motifsFondsPersonnel({
    organisation: {
      totalUsd: 50,
      totalCdf: 0,
      fondsUsd: 10,
      fondsCdf: 0,
    },
    projets: [
      {
        libelle: "P1 — Santé",
        totalUsd: 0,
        totalCdf: 80,
        fondsUsd: 0,
        fondsCdf: 40,
      },
    ],
  });
  assert.equal(motifs.length, 2);
  assert.match(motifs[0], /organisation/);
  assert.match(motifs[1], /P1/);
});

test("taxes en CDF, paiement proposé en USD au taux de vente", () => {
  const b = calculerBulletinRdc({
    agent: {
      salaire_base_mois: 228_000,
      jours_ouvrables_defaut: 26,
      devise: "CDF",
    },
    periode: "2026-12",
    joursPointes: 26,
    taux: RH_TAUX_DEFAUT,
    tauxVenteUsd: 2280,
  });
  assert.equal(b.devise, "CDF");
  assert.equal(b.devisePaiement, "USD");
  assert.equal(b.tauxVenteUsd, 2280);
  assert.equal(b.brut, 228_000);
  assert.ok(b.cnssSalarie > 0);
  assert.equal(b.netPaiementUsd, equivalentUsdAuTauxVente(b.netAPayer, 2280));
  assert.ok(b.residuPaiementCdf != null && b.residuPaiementCdf >= 0);
  assert.equal(montantFicheEnCdf(100, "USD", 2280), 228_000);
});

test("une fiche USD calcule les taxes en CDF au taux de vente", () => {
  const b = calculerBulletinRdc({
    agent: {
      salaire_base_mois: 100,
      jours_ouvrables_defaut: 26,
      devise: "USD",
    },
    periode: "2026-12",
    joursPointes: 26,
    taux: RH_TAUX_DEFAUT,
    tauxVenteUsd: 2280,
  });
  assert.equal(b.devise, "CDF");
  assert.equal(b.brut, 228_000);
  assert.equal(b.devisePaiement, "USD");
});

test("un paiement seulement en USD arrondi ne couvre pas le net CDF", () => {
  const netCdf = 150_000;
  const netUsd = equivalentUsdAuTauxVente(netCdf, 2280);
  assert.throws(
    () =>
      buildLignesReglement({
        compteContrepartieId: "421",
        compteTresoId: "521",
        compteChangeUsdId: "478100",
        compteChangeCdfId: "478200",
        tauxDirectionUsd: 2280,
        sens: "PAIEMENT",
        montantObligation: netCdf,
        deviseObligation: "CDF",
        montantCdf: 0,
        montantUsd: netUsd ?? 0,
      }),
    /CONVERSION_CHANGE_SEPAREE|REGLEMENT_MONTANTS_INCOHERENTS/
  );
});

test("le règlement de salaire reste en CDF, sans conversion dans la pièce", () => {
  const netCdf = 150_000;
  assert.throws(
    () =>
      buildLignesReglement({
        compteContrepartieId: "421",
        compteTresoId: "521",
        tauxDirectionUsd: 2280,
        sens: "PAIEMENT",
        montantObligation: netCdf,
        deviseObligation: "CDF",
        montantCdf: 21.6,
        montantUsd: 65.78,
      }),
    /CONVERSION_CHANGE_SEPAREE/
  );
  const built = buildLignesReglement({
    compteContrepartieId: "421",
    compteTresoId: "521",
    tauxDirectionUsd: 2280,
    sens: "PAIEMENT",
    montantObligation: netCdf,
    deviseObligation: "CDF",
    montantCdf: netCdf,
    montantUsd: 0,
  });
  assert.equal(isBalancedNatifParDevise(built.lignes), true);
});

test("le lien accepte le paiement USD et le résidu CDF", () => {
  assert.equal(
    refusPieceSalaireUsd({
      netCdf: 150_000,
      montantUsd: 65.78,
      residuCdf: 21.6,
      debit421Cdf: 150_000,
      sortieTresoUsd: 65.78,
      sortieTresoCdf: 21.6,
    }),
    null
  );
  assert.match(
    String(
      refusPieceSalaireUsd({
        netCdf: 150_000,
        montantUsd: 65.78,
        residuCdf: 21.6,
        debit421Cdf: 65.78,
        sortieTresoUsd: 65.78,
        sortieTresoCdf: 0,
      })
    ),
    /421/
  );
});
