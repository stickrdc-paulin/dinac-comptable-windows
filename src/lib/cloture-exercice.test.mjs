import test from "node:test";
import assert from "node:assert/strict";
import {
  construireAssistantReports,
  construireReevaluationDevises,
  lignesEcritureReevaluation,
  datesExerciceSuivant,
  journauxPourCloture,
  ligneDepuisSolde,
  messageConfirmationReports,
} from "./cloture-exercice.ts";

const banque = {
  compteId: "bq",
  numero: "521000",
  libelle: "Banque",
  classe: 5,
  typeCompte: "actif",
  devise: "USD",
  debit: 1000,
  credit: 0,
};
const fonds = {
  compteId: "fd",
  numero: "162000",
  libelle: "Fonds affectés",
  classe: 1,
  typeCompte: "passif",
  devise: "USD",
  debit: 0,
  credit: 1000,
};
const caisseCdf = {
  compteId: "ca",
  numero: "531000",
  libelle: "Caisse",
  classe: 5,
  typeCompte: "actif",
  devise: "CDF",
  debit: 2300,
  credit: 0,
};
const fondsCdf = {
  compteId: "fp",
  numero: "101000",
  libelle: "Fonds propres",
  classe: 1,
  typeCompte: "passif",
  devise: "CDF",
  debit: 0,
  credit: 2300,
};
const charge = {
  compteId: "ch",
  numero: "601000",
  libelle: "Achats",
  classe: 6,
  typeCompte: "charge",
  devise: "CDF",
  debit: 500,
  credit: 0,
};
const produit = {
  compteId: "pr",
  numero: "702000",
  libelle: "Quote-part",
  classe: 7,
  typeCompte: "produit",
  devise: "CDF",
  debit: 0,
  credit: 500,
};

test("un solde débiteur se reporte au débit, un créditeur au crédit", () => {
  assert.deepEqual(ligneDepuisSolde(1000), { debit: 1000, credit: 0 });
  assert.deepEqual(ligneDepuisSolde(-250.5), { debit: 0, credit: 250.5 });
  assert.equal(ligneDepuisSolde(0), null);
});

test("reports USD et CDF séparés, sans conversion, pièce Stick 1000 USD", () => {
  const assistant = construireAssistantReports({
    soldes: [banque, fonds, caisseCdf, fondsCdf],
    compteResultat: { id: "r", numero: "165000", libelle: "Fonds non consommés" },
  });
  assert.equal(assistant.pret, true);
  assert.equal(assistant.pieces.length, 2);
  const usd = assistant.pieces.find((p) => p.devise === "USD");
  const cdf = assistant.pieces.find((p) => p.devise === "CDF");
  assert.ok(usd);
  assert.ok(cdf);
  assert.equal(assistant.pieces[0].devise, "USD");
  assert.equal(assistant.pieces[1].devise, "CDF");
  assert.equal(usd.equilibre, true);
  assert.equal(cdf.equilibre, true);
  assert.equal(usd.totalDebit, 1000);
  assert.equal(cdf.totalDebit, 2300);
  const ligneUsd = usd.lignes.find((l) => l.numero === "521000");
  assert.equal(ligneUsd.devise, "USD");
  assert.equal(ligneUsd.debit, 1000);
  assert.equal(
    usd.lignes.some((l) => l.devise === "CDF"),
    false
  );
});

test("charges et produits ne sont pas reportés ; le résultat équilibre la pièce", () => {
  const assistant = construireAssistantReports({
    soldes: [
      { ...caisseCdf, debit: 1800 },
      fondsCdf,
      charge,
    ],
    compteResultat: { id: "r", numero: "165000", libelle: "Fonds non consommés" },
  });
  assert.equal(assistant.resultatCdf, -500);
  assert.equal(
    assistant.lignesBilan.some((l) => l.classe === 6 || l.classe === 7),
    false
  );
  const cdf = assistant.pieces.find((p) => p.devise === "CDF");
  assert.ok(cdf);
  const res = cdf.lignes.find((l) => l.resultat);
  assert.ok(res);
  assert.equal(res.debit, 500);
  assert.equal(cdf.equilibre, true);
});

test("un résultat non nul est porté au compte SYCEBNL, dans la même devise", () => {
  const assistant = construireAssistantReports({
    soldes: [
      { ...caisseCdf, debit: 2800 },
      fondsCdf,
      produit,
    ],
    compteResultat: { id: "r", numero: "165000", libelle: "Fonds non consommés" },
  });
  assert.equal(assistant.resultatCdf, 500);
  const cdf = assistant.pieces.find((p) => p.devise === "CDF");
  assert.ok(cdf);
  const res = cdf.lignes.find((l) => l.resultat);
  assert.ok(res);
  assert.equal(res.numero, "165000");
  assert.equal(res.credit, 500);
  assert.equal(res.devise, "CDF");
  assert.equal(cdf.equilibre, true);
});

test("un déséquilibre d’une devise n’est pas compensé par l’autre", () => {
  const assistant = construireAssistantReports({
    soldes: [banque, fondsCdf],
    compteResultat: { id: "r", numero: "165000", libelle: "Fonds non consommés" },
  });
  assert.equal(assistant.pret, false);
  assert.equal(assistant.equilibreUsd, false);
  assert.equal(assistant.equilibreCdf, false);
});

test("exercice suivant : lendemain de la date de fin", () => {
  const n = datesExerciceSuivant("2026-12-31");
  assert.equal(n.code, "2027");
  assert.equal(n.dateDebut, "2027-01-01");
  assert.equal(n.dateFin, "2027-12-31");
});

test("clôture : journaux de consultation, Reports à-nouveaux compris", () => {
  const vus = journauxPourCloture([
    { id: "1", code: "VE", libelle: "Ventes", pieces: 12 },
    { id: "2", code: "AC", libelle: "Achats / dépenses", pieces: 8 },
    { id: "3", code: "BQ", libelle: "Banque", pieces: 3 },
    { id: "4", code: "CA", libelle: "Caisse", pieces: 4 },
    { id: "5", code: "MM", libelle: "Mobile Money", pieces: 1 },
    { id: "6", code: "OD", libelle: "Opérations diverses", pieces: 2 },
    { id: "7", code: "AN", libelle: "Reports à-nouveaux", pieces: 0 },
  ]);
  assert.deepEqual(
    vus.map((j) => [j.code, j.libelle, j.pieces]),
    [
      ["BQ", "Banque", 3],
      ["CA", "Caisse", 4],
      ["MM", "Mobile Money", 1],
      ["OD", "Opérations diverses", 2],
      ["AN", "Reports à-nouveaux", 0],
      ["AC", "Sorties de trésorerie", 8],
      ["VE", "Entrées de trésorerie", 12],
    ]
  );
});

test("chaque report garde le projet d’origine", () => {
  const assistant = construireAssistantReports({
    soldes: [
      { ...banque, axeProjetId: "p1", projetCode: "PRJ-A" },
      { ...fonds, axeProjetId: "p1", projetCode: "PRJ-A" },
      {
        ...caisseCdf,
        compteId: "ca2",
        axeProjetId: "p2",
        projetCode: "PRJ-B",
      },
      { ...fondsCdf, axeProjetId: "p2", projetCode: "PRJ-B" },
    ],
    compteResultat: { id: "r", numero: "165000", libelle: "Fonds non consommés" },
  });
  assert.equal(assistant.pret, true);
  const usd = assistant.pieces.find((p) => p.devise === "USD");
  const cdf = assistant.pieces.find((p) => p.devise === "CDF");
  assert.ok(usd);
  assert.ok(cdf);
  assert.equal(
    usd.lignes.every((l) => l.projetCode === "PRJ-A" && l.axeProjetId === "p1"),
    true
  );
  assert.equal(
    cdf.lignes.every((l) => l.projetCode === "PRJ-B" && l.axeProjetId === "p2"),
    true
  );
});

test("réévaluation : solde USD inchangé, écart seulement en CDF", () => {
  const reeval = construireReevaluationDevises({
    soldes: [
      {
        ...banque,
        contrevaleurCdf: 2300000,
        axeProjetId: "p1",
        projetCode: "PRJ-DN03",
      },
      caisseCdf,
    ],
    dateTaux: "2026-12-31",
    tauxAchatUsd: 2400,
  });
  assert.equal(reeval.lignes.length, 1);
  assert.equal(reeval.lignes[0].soldeUsd, 1000);
  assert.equal(reeval.lignes[0].devise, "USD");
  assert.equal(reeval.lignes[0].contrevaleurEnregistree, 2300000);
  assert.equal(reeval.lignes[0].contrevaleurCloture, 2400000);
  assert.equal(reeval.lignes[0].ecartCdf, 100000);
  assert.equal(reeval.lignes[0].traitement, "disponibilite");
  assert.equal(reeval.aEnregistrer, true);
});

test("phrase de report vers un exercice déjà ouvert", () => {
  assert.equal(
    messageConfirmationReports("2025", "2026", true),
    "reporter à-nouveau 2025 vers 2026"
  );
  assert.equal(
    messageConfirmationReports("2026", "2027", false),
    "ouvrir l’exercice 2027 avec les reports"
  );
});

test("réévaluation au même taux : aucun écart, CDF hors tableau", () => {
  const reeval = construireReevaluationDevises({
    soldes: [
      { ...banque, contrevaleurCdf: 2300000 },
      { ...fonds, debit: 0, credit: 1000, contrevaleurCdf: -2300000 },
      caisseCdf,
    ],
    dateTaux: "2026-12-31",
    tauxAchatUsd: 2300,
  });
  assert.equal(reeval.lignes.length, 2);
  assert.equal(reeval.totalEcartCdf, 0);
  assert.equal(reeval.aEnregistrer, false);
  assert.equal(
    reeval.lignes.every((l) => l.devise === "USD" && l.ecartCdf === 0),
    true
  );
});

test("clôture : disponibilité contre 776, créance en écart de conversion", () => {
  const reeval = construireReevaluationDevises({
    soldes: [
      { ...banque, contrevaleurCdf: 2300000 },
      {
        compteId: "cl",
        numero: "411000",
        libelle: "Clients",
        classe: 4,
        typeCompte: "actif",
        devise: "USD",
        debit: 100,
        credit: 0,
        contrevaleurCdf: 230000,
      },
    ],
    dateTaux: "2026-12-31",
    tauxAchatUsd: 2400,
  });
  const lignes = lignesEcritureReevaluation({
    lignes: reeval.lignes,
    comptesParNumero: {
      "676000": "p",
      "776000": "g",
      "478110": "ea",
      "479110": "ep",
      "194000": "pr",
      "697100": "dot",
      "797100": "rep",
    },
  });
  assert.equal(
    lignes.some((l) => l.compteId === "g" && l.credit === 100000),
    true
  );
  assert.equal(
    lignes.some((l) => l.compteId === "ep" && l.credit === 10000),
    true
  );
  assert.equal(
    lignes.some((l) => l.compteId === "478100" || l.compteId === "478200"),
    false
  );
});
