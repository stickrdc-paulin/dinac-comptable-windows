import test from "node:test";
import assert from "node:assert/strict";
import {
  construirePiecesChoixFonds,
  construireRapportExecutionCloture,
  csvRapportExecutionCloture,
  lignesCsvRapportExecutionCloture,
  refusProjetCibleTransfert,
  reliquatDepuisFonds,
  validerChoixFondsCloture,
} from "./cloture-projet.ts";

const fondsZero = [
  { compte: "162000", usd: 0, cdf: 0 },
  { compte: "462000", usd: 0, cdf: 0 },
];
const fondsReliquat = [
  { compte: "162000", usd: 0, cdf: 0 },
  { compte: "462000", usd: 250, cdf: 0 },
];
const treso = [{ numero: "521000", libelle: "Banque", usd: 250, cdf: 0 }];

test("rapport de clôture : dépenses et produits, 0,00 USD puis CDF", () => {
  const rapport = construireRapportExecutionCloture({
    projetCode: "PRJ-ESSAI",
    projetLibelle: "Essai",
    dateCloture: "2026-12-29",
    depenses: [
      {
        code: "ACH",
        libelle: "Achat",
        nature: "depense",
        budgetUsd: 2500,
        budgetCdf: 0,
        realiseUsd: 2500,
        realiseCdf: 0,
      },
    ],
    produits: [
      {
        code: "RES",
        libelle: "Ressource",
        nature: "produit",
        budgetUsd: 5000,
        budgetCdf: 0,
        realiseUsd: 5000,
        realiseCdf: 0,
      },
    ],
    fondsNonUtilisesUsd: 0,
    fondsNonUtilisesCdf: 0,
  });
  assert.equal(rapport.titre, "Rapport d’exécution en dépenses et produits");
  assert.equal(rapport.totalDepensesUsd, 2500);
  assert.equal(rapport.totalProduitsUsd, 5000);
  assert.equal(rapport.totalDepensesCdf, 0);
  assert.equal(rapport.totalProduitsCdf, 0);
  const csv = csvRapportExecutionCloture(rapport);
  assert.match(csv, /0,00 USD/);
  assert.match(csv, /0,00 CDF/);
  const iUsd = csv.indexOf("budget_usd");
  const iCdf = csv.indexOf("budget_cdf");
  assert.ok(iUsd >= 0 && iCdf > iUsd);
});

test("rapport vide : totaux 0,00, rapport quand même produit", () => {
  const rapport = construireRapportExecutionCloture({
    projetCode: "PRJ-VIDE",
    projetLibelle: "Vide",
    dateCloture: "2026-12-29",
    depenses: [],
    produits: [],
    fondsNonUtilisesUsd: 0,
    fondsNonUtilisesCdf: 0,
  });
  assert.equal(rapport.depenses.length, 1);
  assert.equal(rapport.produits.length, 1);
  assert.equal(rapport.totalDepensesUsd, 0);
  assert.equal(rapport.totalProduitsCdf, 0);
  const csv = csvRapportExecutionCloture(rapport);
  assert.match(csv, /0,00 USD/);
  assert.match(csv, /0,00 CDF/);
});

test("sans reliquat : aucun choix exigé, aucune pièce", () => {
  const reliquat = reliquatDepuisFonds(fondsZero);
  assert.equal(reliquat.aReliquat, false);
  assert.equal(reliquat.usd, 0);
  assert.equal(reliquat.cdf, 0);
  const v = validerChoixFondsCloture({ reliquat, choix: "" });
  assert.equal(v.ok, true);
  if (v.ok) assert.equal(v.choix, null);
  const pieces = construirePiecesChoixFonds({
    choix: null,
    fondsNonConsommes: fondsZero,
    tresorerie: treso,
    projetSourceId: "src",
  });
  assert.equal(pieces.erreur, null);
  assert.equal(pieces.pieces.length, 0);
});

test("avec reliquat : choix obligatoire", () => {
  const reliquat = reliquatDepuisFonds(fondsReliquat);
  assert.equal(reliquat.aReliquat, true);
  assert.equal(reliquat.usd, 250);
  const v = validerChoixFondsCloture({ reliquat, choix: "" });
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.erreur, "CHOIX_FONDS_REQUIS");
});

test("retour au bailleur : débit fonds, crédit trésorerie native", () => {
  const reliquat = reliquatDepuisFonds(fondsReliquat);
  const v = validerChoixFondsCloture({
    reliquat,
    choix: "retour_bailleur",
  });
  assert.equal(v.ok, true);
  const pieces = construirePiecesChoixFonds({
    choix: "retour_bailleur",
    fondsNonConsommes: fondsReliquat,
    tresorerie: treso,
    projetSourceId: "src",
  });
  assert.equal(pieces.erreur, null);
  assert.equal(pieces.pieces.length, 1);
  assert.equal(pieces.pieces[0].debitNumero, "462000");
  assert.equal(pieces.pieces[0].creditNumero, "521000");
  assert.equal(pieces.pieces[0].montant, 250);
  assert.equal(pieces.pieces[0].devise, "USD");
  assert.equal(
    pieces.pieces.some((p) => p.creditNumero === "165000"),
    false
  );
});

test("fonds propres : accord du bailleur obligatoire", () => {
  const reliquat = reliquatDepuisFonds(fondsReliquat);
  const refuse = validerChoixFondsCloture({
    reliquat,
    choix: "fonds_propres",
    accordBailleur: "  ",
  });
  assert.equal(refuse.ok, false);
  if (!refuse.ok) assert.equal(refuse.erreur, "ACCORD_BAILLEUR_REQUIS");
  const accepte = validerChoixFondsCloture({
    reliquat,
    choix: "fonds_propres",
    accordBailleur: "ACC-UNESCO-2026-12",
  });
  assert.equal(accepte.ok, true);
  const pieces = construirePiecesChoixFonds({
    choix: "fonds_propres",
    fondsNonConsommes: fondsReliquat,
    tresorerie: treso,
    projetSourceId: "src",
  });
  assert.equal(pieces.pieces[0].debitNumero, "462000");
  assert.equal(pieces.pieces[0].creditNumero, "101000");
  assert.equal(pieces.pieces[0].montant, 250);
});

test("transfert : projet destinataire obligatoire, deux pièces natives", () => {
  const reliquat = reliquatDepuisFonds(fondsReliquat);
  const refuse = validerChoixFondsCloture({
    reliquat,
    choix: "transfert_projet",
    projetCibleId: "",
    projetSourceId: "src",
    projetsCiblesIds: ["dst"],
  });
  assert.equal(refuse.ok, false);
  if (!refuse.ok) assert.equal(refuse.erreur, "PROJET_CIBLE_REQUIS");
  const accepte = validerChoixFondsCloture({
    reliquat,
    choix: "transfert_projet",
    projetCibleId: "dst",
    projetSourceId: "src",
    projetsCiblesIds: ["dst"],
  });
  assert.equal(accepte.ok, true);
  const pieces = construirePiecesChoixFonds({
    choix: "transfert_projet",
    fondsNonConsommes: fondsReliquat,
    tresorerie: treso,
    projetSourceId: "src",
    projetCibleId: "dst",
  });
  assert.equal(pieces.erreur, null);
  assert.equal(pieces.pieces.length, 2);
  assert.equal(pieces.pieces[0].axeProjetId, "src");
  assert.equal(pieces.pieces[0].creditNumero, "521000");
  assert.equal(pieces.pieces[1].axeProjetId, "dst");
  assert.equal(pieces.pieces[1].debitNumero, "521000");
  assert.equal(pieces.pieces[1].creditNumero, "462000");
});

test("retour sans trésorerie native : refus, pas de conversion", () => {
  const pieces = construirePiecesChoixFonds({
    choix: "retour_bailleur",
    fondsNonConsommes: fondsReliquat,
    tresorerie: [{ numero: "521000", libelle: "Banque", usd: 0, cdf: 250 }],
    projetSourceId: "src",
  });
  assert.equal(pieces.erreur, "TRESORERIE_RELIQUAT_INSUFFISANTE");
});

test("CSV : un libellé avec point-virgule reste une seule cellule", () => {
  const rapport = construireRapportExecutionCloture({
    projetCode: "PRJ-CSV",
    projetLibelle: "CSV",
    dateCloture: "2026-12-29",
    depenses: [
      {
        code: "ACH",
        libelle: "Achat; panneaux\nLumumba",
        nature: "depense",
        budgetUsd: 0,
        budgetCdf: 0,
        realiseUsd: 0,
        realiseCdf: 0,
      },
    ],
    produits: [],
    fondsNonUtilisesUsd: 0,
    fondsNonUtilisesCdf: 0,
  });
  const brut = lignesCsvRapportExecutionCloture(rapport);
  const depense = brut.lignes.find((l) => l[0] === "depense");
  assert.ok(depense);
  assert.equal(depense[2], "Achat; panneaux\nLumumba");
  assert.equal(depense.length, 7);
  const csv = csvRapportExecutionCloture(rapport);
  assert.match(csv, /"Achat; panneaux\nLumumba"/);
});

test("transfert : projet cible hors période ou clos est refusé avant écriture", () => {
  const ouvert = {
    code: "PRJ-CIBLE",
    dateOuverture: "2026-01-01",
    dateDebutPreparation: "2026-01-15",
    dateDebutExecution: "2026-03-01",
    dateFin: "2026-12-31",
    clos: false,
  };
  assert.equal(
    refusProjetCibleTransfert({
      projet: ouvert,
      dateCloture: "2026-12-29",
      aujourdhui: "2026-12-22",
    }),
    null
  );
  assert.equal(
    refusProjetCibleTransfert({
      projet: { ...ouvert, dateFin: "2026-12-20" },
      dateCloture: "2026-12-29",
      aujourdhui: "2026-12-22",
    })?.startsWith("DATE_HORS_PERIODE_PROJET") ||
      refusProjetCibleTransfert({
        projet: { ...ouvert, dateFin: "2026-12-20" },
        dateCloture: "2026-12-29",
        aujourdhui: "2026-12-22",
      })?.startsWith("PROJET_PERIODE_TERMINEE"),
    true
  );
  assert.equal(
    refusProjetCibleTransfert({
      projet: { ...ouvert, clos: true },
      dateCloture: "2026-12-29",
      aujourdhui: "2026-12-22",
    }),
    "PROJET_CIBLE_INVALIDE"
  );
});
