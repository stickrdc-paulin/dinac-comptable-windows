import test from "node:test";
import assert from "node:assert/strict";
import {
  estCompteFondsOuSubvention,
  estLigneRessourceBudget,
  impactCdfPieceSurPrefixe,
  ligneAppartientAuProjet,
  lignesProposeesPourProjet,
  lignesProposeesPourSaisie,
  messageAlerteDepassement,
  receptionFondsExigeLigneRessource,
} from "./budget-saisie-regles.ts";

const lignes = [
  {
    id: "a1",
    code: "ACH",
    libelle: "Achats",
    compte_prefixe: "601",
    axe_projet_id: "prj-a",
    actif: true,
  },
  {
    id: "b1",
    code: "ACH",
    libelle: "Achats",
    compte_prefixe: "601",
    axe_projet_id: "prj-b",
    actif: true,
  },
];

test("la ligne proposée appartient au projet choisi", () => {
  const proposees = lignesProposeesPourProjet(lignes, "prj-a");
  assert.equal(proposees.length, 1);
  assert.equal(proposees[0].id, "a1");
  assert.equal(ligneAppartientAuProjet(lignes[1], "prj-a"), false);
  assert.equal(ligneAppartientAuProjet(lignes[0], "prj-a"), true);
});

test("l’impact CDF ignore l’USD et suit le préfixe", () => {
  const impact = impactCdfPieceSurPrefixe(
    [
      { compteNumero: "601000", debit: 50, credit: 0, devise: "CDF" },
      { compteNumero: "521000", debit: 0, credit: 50, devise: "CDF" },
      { compteNumero: "601000", debit: 10, credit: 0, devise: "USD" },
    ],
    "601"
  );
  assert.equal(impact, 50);
});

const lignesProjet = [
  {
    id: "finv",
    code: "FINV",
    libelle: "Fonds investissements",
    compte_prefixe: "162",
    axe_projet_id: "prj-a",
    actif: true,
  },
  {
    id: "fadm",
    code: "FADM",
    libelle: "Fonds administration",
    compte_prefixe: "462",
    axe_projet_id: "prj-a",
    actif: true,
  },
  {
    id: "sub",
    code: "SUB",
    libelle: "Subvention",
    compte_prefixe: "462",
    axe_projet_id: "prj-a",
    actif: true,
  },
  {
    id: "l701",
    code: "701",
    libelle: "Ressources reçues",
    compte_prefixe: "701",
    axe_projet_id: "prj-a",
    actif: true,
  },
  {
    id: "l16500",
    code: "16500",
    libelle: "Fonds reçus",
    compte_prefixe: "16500",
    axe_projet_id: "prj-a",
    actif: true,
  },
  {
    id: "l164",
    code: "164",
    libelle: "Autres fonds",
    compte_prefixe: "164",
    axe_projet_id: "prj-a",
    actif: true,
  },
  {
    id: "ares",
    code: "ARES",
    libelle: "Autres ressources",
    compte_prefixe: "707",
    axe_projet_id: "prj-a",
    actif: true,
  },
  {
    id: "ach",
    code: "ACH",
    libelle: "Achats",
    compte_prefixe: "601",
    axe_projet_id: "prj-a",
    actif: true,
  },
  {
    id: "qpad",
    code: "QPAD",
    libelle: "Quote-part",
    compte_prefixe: "702",
    axe_projet_id: "prj-a",
    actif: true,
  },
];

test("après le projet, toutes les lignes actives du projet restent proposées", () => {
  const proposees = lignesProposeesPourSaisie({
    lignes: lignesProjet,
    axeProjetId: "prj-a",
    porteSaisie: "SORTIE",
    compteContrepartie: "401100",
  });
  assert.equal(proposees.length, lignesProjet.length);
  assert.equal(
    lignesProposeesPourSaisie({
      lignes: lignesProjet,
      axeProjetId: "",
      porteSaisie: "ENTREE",
    }).length,
    0
  );
});

test("Entrée et fonds : seules les lignes de ressources du projet", () => {
  assert.equal(estCompteFondsOuSubvention("162000"), true);
  assert.equal(estCompteFondsOuSubvention("462000"), true);
  assert.equal(estCompteFondsOuSubvention("701000"), true);
  assert.equal(estCompteFondsOuSubvention("401100"), false);
  assert.equal(estLigneRessourceBudget({ code: "QPAD", compte_prefixe: "702" }), false);
  const ressources = lignesProposeesPourSaisie({
    lignes: lignesProjet,
    axeProjetId: "prj-a",
    porteSaisie: "ENTREE",
    compteContrepartie: "162000",
  }).map((l) => l.code);
  assert.deepEqual(ressources, [
    "FINV",
    "FADM",
    "SUB",
    "701",
    "16500",
    "164",
    "ARES",
  ]);
  const achat = lignesProposeesPourSaisie({
    lignes: lignesProjet,
    axeProjetId: "prj-a",
    porteSaisie: "ACHAT",
    compteContrepartie: "401100",
  }).map((l) => l.code);
  assert.equal(achat.includes("ACH"), true);
  assert.equal(
    receptionFondsExigeLigneRessource({
      porteSaisie: "ENTREE",
      lignes: [{ compteNumero: "162000", credit: 1000 }],
    }),
    true
  );
  assert.equal(
    receptionFondsExigeLigneRessource({
      porteSaisie: "SORTIE",
      lignes: [{ compteNumero: "162000", credit: 1000 }],
    }),
    false
  );
});

test("le dépassement alerte sans formule bloquante", () => {
  const msg = messageAlerteDepassement({
    code: "ACH",
    libelle: "Achats",
    previsionnel: 0,
    realisationApres: 50,
  });
  assert.match(String(msg), /Dépassement/);
  assert.match(String(msg), /reste enregistrée/);
  assert.equal(
    messageAlerteDepassement({
      code: "ACH",
      libelle: "Achats",
      previsionnel: 100,
      realisationApres: 50,
    }),
    null
  );
});
