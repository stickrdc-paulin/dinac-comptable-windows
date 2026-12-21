import test from "node:test";
import assert from "node:assert/strict";
import {
  estLigneDepenseBudget,
  estLigneRessourceBudget,
  impactCdfPieceSurPrefixe,
  impactUsdPieceSurPrefixe,
  ligneAppartientAuProjet,
  lignesProposeesPourProjet,
  lignesProposeesPourSaisie,
  messageAlerteDepassement,
  receptionFondsExigeLigneRessource,
  typeLigneDepuisCompte,
  typeLigneEnregistre,
  prefixeBudgetAutomatique,
  codeBudgetDepuisLibelle,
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

test("l’impact USD ignore le CDF et suit le préfixe", () => {
  const impact = impactUsdPieceSurPrefixe(
    [
      { compteNumero: "601000", debit: 50, credit: 0, devise: "USD" },
      { compteNumero: "521000", debit: 0, credit: 50, devise: "USD" },
      { compteNumero: "601000", debit: 10, credit: 0, devise: "CDF" },
    ],
    "601"
  );
  assert.equal(impact, 50);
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

test("Diverses et Report gardent toutes les lignes actives du projet", () => {
  const proposees = lignesProposeesPourSaisie({
    lignes: lignesProjet,
    axeProjetId: "prj-a",
    porteSaisie: "DIVERSES",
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

test("le type suit le compte OHADA, sans inventer", () => {
  assert.equal(typeLigneDepuisCompte("701"), "ressource");
  assert.equal(typeLigneDepuisCompte("707"), "ressource");
  assert.equal(typeLigneDepuisCompte("162"), "ressource");
  assert.equal(typeLigneDepuisCompte("462"), "ressource");
  assert.equal(typeLigneDepuisCompte("16500"), "ressource");
  assert.equal(typeLigneDepuisCompte("164"), "ressource");
  assert.equal(typeLigneDepuisCompte("702"), "ressource");
  assert.equal(typeLigneDepuisCompte("601"), "depense");
  assert.equal(typeLigneDepuisCompte("211"), "depense");
  assert.equal(typeLigneDepuisCompte("81"), "depense");
  assert.equal(typeLigneDepuisCompte("42"), "depense");
  assert.equal(typeLigneDepuisCompte("401"), null);
  assert.equal(typeLigneDepuisCompte("467"), null);
  assert.equal(typeLigneDepuisCompte("521"), null);
  assert.equal(typeLigneDepuisCompte("5"), null);
  assert.equal(
    typeLigneDepuisCompte("164", [
      { numero: "164000", classe: 1, type_compte: "passif" },
    ]),
    "ressource"
  );
  assert.equal(
    typeLigneDepuisCompte("401", [
      { numero: "401000", classe: 4, type_compte: "passif" },
    ]),
    null
  );
  assert.equal(
    typeLigneDepuisCompte("888", [
      { numero: "601000", classe: 6, type_compte: "charge" },
    ]),
    null
  );
  assert.equal(
    typeLigneEnregistre({ type_ligne: "depense", compte_prefixe: "701" }),
    "depense"
  );
  assert.equal(
    typeLigneEnregistre({ type_ligne: null, compte_prefixe: "164" }),
    "ressource"
  );
});

test("Entrée : seulement les deux ressources ; Sortie et achat : Dépense", () => {
  assert.equal(
    estLigneRessourceBudget({
      code: "QPAD",
      compte_prefixe: "702",
      type_ligne: "ressource",
    }),
    false
  );
  assert.equal(
    estLigneRessourceBudget({
      code: "RBAIL",
      libelle: "Ressources reçues du bailleur",
      compte_prefixe: "462",
      type_ligne: "ressource",
    }),
    true
  );
  assert.equal(estLigneDepenseBudget({ compte_prefixe: "601", type_ligne: "depense" }), true);
  const lignesDeux = [
    ...lignesProjet.map((l) => ({
      ...l,
      type_ligne:
        l.code === "ACH" ? "depense" : l.code === "QPAD" ? "depense" : "depense",
    })),
    {
      id: "rbail",
      code: "RBAIL",
      libelle: "Ressources reçues du bailleur",
      compte_prefixe: "462",
      axe_projet_id: "prj-a",
      type_ligne: "ressource",
      actif: true,
    },
    {
      id: "rprop",
      code: "RPROP",
      libelle: "Ressources propres de l’organisation",
      compte_prefixe: "101",
      axe_projet_id: "prj-a",
      type_ligne: "ressource",
      actif: true,
    },
  ];
  const ressources = lignesProposeesPourSaisie({
    lignes: lignesDeux,
    axeProjetId: "prj-a",
    porteSaisie: "ENTREE",
  }).map((l) => l.code);
  assert.deepEqual(ressources, ["RBAIL", "RPROP"]);
  assert.equal(ressources.includes("ACH"), false);
  assert.equal(ressources.includes("FADM"), false);
  const sortie = lignesProposeesPourSaisie({
    lignes: lignesDeux,
    axeProjetId: "prj-a",
    porteSaisie: "SORTIE",
  }).map((l) => l.code);
  assert.equal(sortie.includes("ACH"), true);
  assert.equal(sortie.includes("FADM"), true);
  assert.equal(sortie.includes("RBAIL"), false);
  assert.equal(sortie.includes("RPROP"), false);
  const achat = lignesProposeesPourSaisie({
    lignes: lignesDeux,
    axeProjetId: "prj-a",
    porteSaisie: "ACHAT",
    compteContrepartie: "401100",
  }).map((l) => l.code);
  assert.equal(achat.includes("ACH"), true);
  assert.equal(achat.includes("RBAIL"), false);
  assert.equal(
    receptionFondsExigeLigneRessource({
      porteSaisie: "ENTREE",
    }),
    true
  );
  assert.equal(
    receptionFondsExigeLigneRessource({
      porteSaisie: "SORTIE",
    }),
    false
  );
});

test("le libellé et le type posent le compte OHADA, sans code saisi", () => {
  const plan = [
    { numero: "601000", libelle: "Achats et fournitures", classe: 6, type_compte: "charge" },
    { numero: "611000", libelle: "Services extérieurs", classe: 6, type_compte: "charge" },
    { numero: "641000", libelle: "Rémunérations du personnel", classe: 6, type_compte: "charge" },
    { numero: "651000", libelle: "Autres charges / emplois du projet", classe: 6, type_compte: "charge" },
    { numero: "164000", libelle: "Autres fonds reçus", classe: 1, type_compte: "passif" },
    { numero: "462000", libelle: "Fonds d’administration", classe: 4, type_compte: "passif" },
    { numero: "101000", libelle: "Fonds propres du projet", classe: 1, type_compte: "passif" },
    { numero: "401000", libelle: "Fournisseurs", classe: 4, type_compte: "passif" },
  ];
  assert.equal(prefixeBudgetAutomatique("Achats et fournitures", "depense", plan), "601");
  assert.equal(prefixeBudgetAutomatique("Rémunérations du personnel", "depense", plan), "641");
  assert.equal(
    prefixeBudgetAutomatique("Ressources reçues du bailleur", "ressource", plan),
    "462"
  );
  assert.equal(
    prefixeBudgetAutomatique("Ressources propres de l’organisation", "ressource", plan),
    "101"
  );
  assert.equal(prefixeBudgetAutomatique("Autres fonds reçus", "ressource", plan), "164");
  assert.equal(prefixeBudgetAutomatique("Frais divers", "depense", plan), "651");
  assert.equal(prefixeBudgetAutomatique("Don exceptionnel", "ressource", plan), "164");
  assert.equal(codeBudgetDepuisLibelle("Achats et fournitures"), "ACHATSET");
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
