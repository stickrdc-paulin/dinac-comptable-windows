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
  messageLigneComptesIncompatibles,
  mouvementRetenuPourLigneBudget,
  porteARejouer,
  pieceCorrespondPrefixeLigne,
  prefixesContrepartieReglementBudget,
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

test("Interne et Report gardent toutes les lignes actives du projet", () => {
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
    "ressource"
  );
  assert.equal(
    typeLigneEnregistre({ type_ligne: null, compte_prefixe: "164" }),
    "ressource"
  );
});

test("Entrée : seules les lignes Ressource ; Sortie et achat : Dépense", () => {
  assert.equal(estLigneRessourceBudget({ code: "QPAD", compte_prefixe: "702" }), true);
  assert.equal(estLigneDepenseBudget({ compte_prefixe: "601" }), true);
  const ressources = lignesProposeesPourSaisie({
    lignes: lignesProjet,
    axeProjetId: "prj-a",
    porteSaisie: "ENTREE",
  }).map((l) => l.code);
  assert.deepEqual(ressources, [
    "FINV",
    "FADM",
    "SUB",
    "701",
    "16500",
    "164",
    "ARES",
    "QPAD",
  ]);
  assert.equal(ressources.includes("ACH"), false);
  assert.equal(ressources.includes("164"), true);
  const sortie = lignesProposeesPourSaisie({
    lignes: lignesProjet,
    axeProjetId: "prj-a",
    porteSaisie: "SORTIE",
  }).map((l) => l.code);
  assert.deepEqual(sortie, ["ACH"]);
  const achat = lignesProposeesPourSaisie({
    lignes: lignesProjet,
    axeProjetId: "prj-a",
    porteSaisie: "ACHAT",
    compteContrepartie: "401100",
  }).map((l) => l.code);
  assert.equal(achat.includes("ACH"), true);
  assert.equal(achat.includes("FINV"), false);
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
    { numero: "401000", libelle: "Fournisseurs", classe: 4, type_compte: "passif" },
  ];
  assert.equal(prefixeBudgetAutomatique("Achats et fournitures", "depense", plan), "601");
  assert.equal(prefixeBudgetAutomatique("Rémunérations du personnel", "depense", plan), "641");
  assert.equal(prefixeBudgetAutomatique("Fonds d’administration", "ressource", plan), "462");
  assert.equal(prefixeBudgetAutomatique("Autres fonds reçus", "ressource", plan), "164");
  assert.equal(prefixeBudgetAutomatique("Frais divers", "depense", plan), "651");
  assert.equal(prefixeBudgetAutomatique("Don exceptionnel", "ressource", plan), "164");
  assert.equal(codeBudgetDepuisLibelle("Achats et fournitures"), "ACHATSET");
});

test("une charge 641 sur la ligne ACH de préfixe 601 est refusée", () => {
  const comptes = ["641000", "521000"];
  assert.equal(pieceCorrespondPrefixeLigne(comptes, "601"), false);
  const msg = messageLigneComptesIncompatibles({
    code: "ACH",
    libelle: "Achats",
    prefixe: "601",
    comptes,
  });
  assert.match(String(msg), /ACH/);
  assert.match(String(msg), /601/);
  assert.match(String(msg), /641000/);
  assert.equal(
    mouvementRetenuPourLigneBudget({
      compteNumero: "641000",
      prefixe: "601",
      budgetLigneIdMouvement: "ach",
      ligneId: "ach",
    }),
    false
  );
});

test("une ressource 701 sur une ligne de préfixe 462 est refusée", () => {
  const msg = messageLigneComptesIncompatibles({
    code: "SUB",
    libelle: "Subvention",
    prefixe: "462",
    comptes: ["521000", "701000"],
  });
  assert.match(String(msg), /SUB/);
  assert.match(String(msg), /462/);
  assert.match(String(msg), /701000/);
});

test("la quote-part 462 vers 702 reste sur la ligne de fonds d’administration", () => {
  assert.equal(pieceCorrespondPrefixeLigne(["462000", "702000"], "462"), true);
  assert.equal(pieceCorrespondPrefixeLigne(["463000", "702000"], "463"), true);
  assert.equal(pieceCorrespondPrefixeLigne(["464000", "702000"], "464"), true);
  assert.equal(pieceCorrespondPrefixeLigne(["462000", "702000"], "702"), true);
  assert.equal(
    messageLigneComptesIncompatibles({
      code: "FADM",
      libelle: "Fonds d’administration",
      prefixe: "462",
      comptes: ["462000", "702000"],
    }),
    null
  );
});

test("un virement ou une conversion de trésorerie seule reste sur la ligne du projet", () => {
  assert.equal(pieceCorrespondPrefixeLigne(["521000", "571000"], "601"), true);
  assert.equal(pieceCorrespondPrefixeLigne(["521000", "552000"], "601"), true);
  assert.equal(pieceCorrespondPrefixeLigne(["521000"], "601"), true);
  assert.equal(
    messageLigneComptesIncompatibles({
      code: "ACH",
      libelle: "Achats",
      prefixe: "601",
      comptes: ["521000", "571000"],
    }),
    null
  );
});

test("une charge 601000 sur la ligne ACH de préfixe 601 est acceptée", () => {
  const comptes = ["601000", "521000"];
  assert.equal(pieceCorrespondPrefixeLigne(comptes, "601"), true);
  assert.equal(
    messageLigneComptesIncompatibles({
      code: "ACH",
      libelle: "Achats",
      prefixe: "601",
      comptes,
    }),
    null
  );
  assert.equal(
    mouvementRetenuPourLigneBudget({
      compteNumero: "601000",
      prefixe: "601",
      budgetLigneIdMouvement: "ach",
      ligneId: "ach",
    }),
    true
  );
  assert.equal(
    mouvementRetenuPourLigneBudget({
      compteNumero: "521000",
      prefixe: "601",
      budgetLigneIdMouvement: "ach",
      ligneId: "ach",
    }),
    false
  );
});

test("une pièce mixte 601 et 641 sur ACH est refusée", () => {
  const comptes = ["601000", "641000", "521000"];
  assert.equal(pieceCorrespondPrefixeLigne(comptes, "601"), false);
  const msg = messageLigneComptesIncompatibles({
    code: "ACH",
    libelle: "Achats",
    prefixe: "601",
    comptes,
  });
  assert.match(String(msg), /ACH/);
  assert.match(String(msg), /601/);
  assert.match(String(msg), /641000/);
});

test("un achat à crédit 601 contre 401 sur ACH est accepté", () => {
  assert.equal(
    messageLigneComptesIncompatibles({
      code: "ACH",
      libelle: "Achats",
      prefixe: "601",
      comptes: ["601000", "401000"],
    }),
    null
  );
});

test("une facture bailleur 408/701 et son encaissement 521/408 restent sur la ligne 701", () => {
  assert.deepEqual(prefixesContrepartieReglementBudget("701"), ["408", "41"]);
  assert.equal(
    pieceCorrespondPrefixeLigne(["408000", "701000"], "701"),
    true
  );
  assert.equal(
    messageLigneComptesIncompatibles({
      code: "SUB",
      libelle: "Subvention",
      prefixe: "701",
      comptes: ["408000", "701000"],
    }),
    null
  );
  assert.equal(
    pieceCorrespondPrefixeLigne(["521000", "408000"], "701"),
    true
  );
});

test("le règlement fournisseur 401/521 d’une charge ACH reste accepté", () => {
  assert.deepEqual(prefixesContrepartieReglementBudget("601"), [
    "401",
    "404",
    "408",
  ]);
  assert.equal(
    pieceCorrespondPrefixeLigne(["401000", "521000"], "601"),
    true
  );
  assert.equal(
    messageLigneComptesIncompatibles({
      code: "ACH",
      libelle: "Achats",
      prefixe: "601",
      comptes: ["401000", "521000"],
    }),
    null
  );
  assert.equal(
    pieceCorrespondPrefixeLigne(["401000", "521000", "478100", "478200"], "601"),
    true
  );
  assert.equal(
    messageLigneComptesIncompatibles({
      code: "ACH",
      libelle: "Achats",
      prefixe: "601",
      comptes: ["401000", "521000", "641000"],
    })?.includes("641000"),
    true
  );
});

test("une ressource 462000 sur la ligne SUB de préfixe 462 est acceptée", () => {
  assert.equal(
    messageLigneComptesIncompatibles({
      code: "SUB",
      libelle: "Subvention",
      prefixe: "462",
      comptes: ["521000", "462000"],
    }),
    null
  );
  assert.equal(
    mouvementRetenuPourLigneBudget({
      compteNumero: "462000",
      prefixe: "462",
      budgetLigneIdMouvement: "sub",
      ligneId: "sub",
    }),
    true
  );
});

test("un mouvement sans ligne choisie n’entre pas dans le réalisé", () => {
  assert.equal(
    mouvementRetenuPourLigneBudget({
      compteNumero: "601000",
      prefixe: "601",
      budgetLigneIdMouvement: null,
      ligneId: "ach",
    }),
    false
  );
  assert.equal(
    mouvementRetenuPourLigneBudget({
      compteNumero: "601000",
      prefixe: "601",
      budgetLigneIdMouvement: "autre",
      ligneId: "ach",
    }),
    false
  );
});

test("la validation rejoue la porte enregistrée, sinon le type de ligne", () => {
  assert.equal(porteARejouer({ porteSaisie: "sortie" }), "SORTIE");
  assert.equal(porteARejouer({ achatCredit: true }), "ACHAT");
  assert.equal(porteARejouer({ ecritureChange: true }), "CHANGE");
  assert.equal(
    porteARejouer({ ecritureReglement: true, sensReglement: "ENCAISSEMENT" }),
    "ENTREE"
  );
  assert.equal(porteARejouer({ typeLigne: "depense" }), "SORTIE");
  assert.equal(porteARejouer({ typeLigne: "ressource" }), "ENTREE");
  assert.equal(porteARejouer({}), null);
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
