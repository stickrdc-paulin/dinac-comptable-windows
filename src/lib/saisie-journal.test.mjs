import test from "node:test";
import assert from "node:assert/strict";
import {
  MODES_JOURNAL,
  compteEstTresoJournal,
  estJournalTresorerie,
  filtrerTresoJournal,
  modeSaisieDepuisJournal,
  noteRoleJournal,
  operationDefautJournal,
  sensDefautJournal,
  MODES_JOURNAL_VISIBLES,
  ecartsEquilibreParDevise,
  libelleEcartEquilibre,
  deviseBeneficiaireLigneAjoutee,
  devisesSourceLigneAjoutee,
  lignesAvecSourcesSupplementaires,
  lignesMultiDepuisReglement,
  ordreModesJournal,
  ordonnerJournauxSaisie,
  prefixeTresoJournal,
  journalEnregistrementTreso,
  journalSaisieDepuisCode,
  journalConsultationDepuisCode,
  journauxVisiblesSaisie,
  codeJournalAffiche,
  journalLibelleAvecCode,
  libelleJournalAffiche,
  journalVirementInterne,
  journalOdMouvementsMixtes,
  journalMontreSensReglement,
  sensReglementEffectif,
  libellesChoixComptes,
  compteContrepartiePorte,
  pieceContientOperationInterne,
  pieceContientOperationExterne,
  pieceEstOperationDiverse,
  refusOperationDiverse,
  MSG_PAS_OPERATION_DIVERSE,
} from "./saisie-journal.ts";

test("le journal caisse, banque ou MM est une trésorerie", () => {
  assert.equal(estJournalTresorerie("CA"), true);
  assert.equal(estJournalTresorerie("bq"), true);
  assert.equal(estJournalTresorerie("MM"), true);
  assert.equal(estJournalTresorerie("TR"), true);
  assert.equal(estJournalTresorerie("AC"), false);
  assert.equal(estJournalTresorerie("OD"), false);
  assert.equal(journalSaisieDepuisCode("BQ"), "TR");
  assert.equal(journalSaisieDepuisCode("CA"), "TR");
  assert.equal(journalSaisieDepuisCode("MM"), "TR");
  assert.equal(journalSaisieDepuisCode("VE"), "VE");
  assert.equal(journalConsultationDepuisCode("ET"), "VE");
  assert.equal(journalConsultationDepuisCode("ST"), "AC");
  assert.equal(journalConsultationDepuisCode("OI"), "TR");
  assert.equal(journalConsultationDepuisCode("VE"), "VE");
});

test("préfixe trésorerie du journal", () => {
  assert.equal(prefixeTresoJournal("CA"), "53");
  assert.equal(prefixeTresoJournal("BQ"), "52");
  assert.equal(prefixeTresoJournal("MM"), "57");
  assert.equal(prefixeTresoJournal("AC"), null);
});

test("CA ne propose que la caisse, avec repli si le plan n’a pas 53", () => {
  const comptes = [
    { numero: "521000" },
    { numero: "531000" },
    { numero: "571000" },
  ];
  assert.deepEqual(
    filtrerTresoJournal(comptes, "CA").map((c) => c.numero),
    ["531000"]
  );
  assert.deepEqual(
    filtrerTresoJournal(comptes, "BQ").map((c) => c.numero),
    ["521000"]
  );
  assert.deepEqual(
    filtrerTresoJournal([{ numero: "521000" }], "CA").map((c) => c.numero),
    ["521000"]
  );
  assert.equal(compteEstTresoJournal("531000", "CA"), true);
  assert.equal(compteEstTresoJournal("521000", "CA"), false);
  assert.equal(compteEstTresoJournal("521000", "AC"), true);
});

test("Trésorerie propose caisse, banque et mobile money", () => {
  const comptes = [
    { numero: "521000" },
    { numero: "531000" },
    { numero: "571000" },
    { numero: "401100" },
  ];
  assert.deepEqual(
    filtrerTresoJournal(comptes, "TR").map((c) => c.numero),
    ["521000", "531000", "571000"]
  );
  assert.equal(compteEstTresoJournal("571000", "TR"), true);
  assert.equal(journalEnregistrementTreso("521000"), "BQ");
  assert.equal(journalEnregistrementTreso("531000"), "CA");
  assert.equal(journalEnregistrementTreso("571000"), "MM");
});

test("défaut d’opération : règlement, sens selon le journal", () => {
  assert.equal(operationDefautJournal("CA"), "reglement");
  assert.equal(operationDefautJournal("AC"), "reglement");
  assert.equal(operationDefautJournal("VE"), "reglement");
  assert.equal(operationDefautJournal("OD"), "reglement");
  assert.equal(sensDefautJournal("VE"), "ENCAISSEMENT");
  assert.equal(sensDefautJournal("AC"), "PAIEMENT");
  assert.equal(MODES_JOURNAL.length, 8);
  assert.deepEqual(
    MODES_JOURNAL.map((m) => m.id),
    [
      "reglement",
      "paiement",
      "encaissement",
      "change",
      "od",
      "cloture",
      "simple",
      "multi",
    ]
  );
  assert.deepEqual(MODES_JOURNAL_VISIBLES, ["reglement", "change", "cloture"]);
});

test("modes moteur inchangés", () => {
  assert.equal(modeSaisieDepuisJournal("reglement"), "reglement");
  assert.equal(modeSaisieDepuisJournal("paiement"), "reglement");
  assert.equal(modeSaisieDepuisJournal("encaissement"), "reglement");
  assert.equal(modeSaisieDepuisJournal("change"), "change");
  assert.equal(modeSaisieDepuisJournal("od"), "simple");
  assert.equal(modeSaisieDepuisJournal("cloture"), "simple");
  assert.equal(modeSaisieDepuisJournal("simple"), "simple");
  assert.equal(modeSaisieDepuisJournal("multi"), "multi");
});

test("ordre de saisie Entrées Sorties Opérations internes Opérations diverses", () => {
  const ordered = ordonnerJournauxSaisie([
    { code: "VE" },
    { code: "OD" },
    { code: "CA" },
    { code: "AC" },
    { code: "MM" },
    { code: "BQ" },
  ]);
  assert.deepEqual(
    ordered.map((j) => j.code),
    ["VE", "AC", "CA", "MM", "BQ", "OD"]
  );
  assert.deepEqual(
    journauxVisiblesSaisie([
      { code: "VE", libelle: "Ventes" },
      { code: "OD", libelle: "OD" },
      { code: "CA", libelle: "Caisse" },
      { code: "AC", libelle: "Achats" },
      { code: "MM", libelle: "Mobile Money" },
      { code: "BQ", libelle: "Banque" },
    ]),
    [
      { code: "VE", libelle: "Entrées de trésorerie" },
      { code: "AC", libelle: "Sorties de trésorerie" },
      { code: "TR", libelle: "Opérations internes" },
      { code: "OD", libelle: "Opérations diverses" },
    ]
  );
});

test("le journal ouvre la pièce, sans second choix de porte", () => {
  for (const code of ["AC", "BQ", "CA", "MM", "OD", "VE", "TR"]) {
    assert.deepEqual(ordreModesJournal(code), [
      "reglement",
      "change",
      "cloture",
    ]);
    assert.equal(ordreModesJournal(code).includes("paiement"), false);
    assert.equal(ordreModesJournal(code).includes("encaissement"), false);
    assert.equal(ordreModesJournal(code).includes("od"), false);
    assert.equal(ordreModesJournal(code).includes("simple"), false);
    assert.equal(ordreModesJournal(code).includes("multi"), false);
  }
});

test("Sens du règlement seulement sur Opérations diverses", () => {
  assert.equal(journalMontreSensReglement("VE"), false);
  assert.equal(journalMontreSensReglement("AC"), false);
  assert.equal(journalMontreSensReglement("TR"), false);
  assert.equal(journalMontreSensReglement("OD"), true);
  assert.equal(sensReglementEffectif("VE", "PAIEMENT"), "ENCAISSEMENT");
  assert.equal(sensReglementEffectif("AC", "ENCAISSEMENT"), "PAIEMENT");
  assert.equal(sensReglementEffectif("TR", "ENCAISSEMENT"), "PAIEMENT");
  assert.equal(sensReglementEffectif("OD", "ENCAISSEMENT"), "ENCAISSEMENT");
  assert.equal(sensReglementEffectif("OD", "PAIEMENT"), "PAIEMENT");
});

test("Choix des comptes suit Entrées et Sorties", () => {
  const entrees = libellesChoixComptes("VE", "PAIEMENT");
  assert.equal(entrees.legend, "Choix des comptes — réception de fonds");
  assert.equal(entrees.compteContrepartie, "Compte de contrepartie");
  assert.equal(entrees.montant, "Montant reçu");
  assert.equal(entrees.comment, "Comment recevoir");
  assert.doesNotMatch(entrees.aide, /paiement|payer|régler/i);
  const sorties = libellesChoixComptes("AC", "ENCAISSEMENT");
  assert.equal(sorties.legend, "Choix des comptes — sortie de fonds");
  assert.equal(sorties.compteContrepartie, "Compte à payer");
  assert.equal(sorties.montant, "Montant de la sortie");
  assert.equal(sorties.comment, "Comment payer");
  const odPaiement = libellesChoixComptes("OD", "PAIEMENT");
  assert.equal(odPaiement.compteContrepartie, "Compte à payer");
  const odReception = libellesChoixComptes("OD", "ENCAISSEMENT");
  assert.equal(odReception.compteContrepartie, "Compte de contrepartie");
  const internes = libellesChoixComptes("TR", "PAIEMENT");
  assert.equal(internes.legend, "Virement interne — origine et destination");
});

test("contrepartie Entrées et Sorties : seulement les comptes utilisables", () => {
  const fonds = { numero: "162000", classe: 1 };
  const fournisseur = { numero: "401000", classe: 4 };
  const charge = { numero: "601000", classe: 6 };
  const produit = { numero: "707000", classe: 7 };
  const quote702 = { numero: "702000", classe: 7 };
  const banque = { numero: "521000", classe: 5 };
  const changeUsd = { numero: "478100", classe: 4 };
  assert.equal(compteContrepartiePorte(fonds, "VE", "ENCAISSEMENT"), true);
  assert.equal(compteContrepartiePorte(produit, "VE", "ENCAISSEMENT"), true);
  assert.equal(compteContrepartiePorte(fournisseur, "VE", "ENCAISSEMENT"), true);
  assert.equal(compteContrepartiePorte(charge, "VE", "ENCAISSEMENT"), false);
  assert.equal(compteContrepartiePorte(quote702, "VE", "ENCAISSEMENT"), false);
  assert.equal(compteContrepartiePorte(banque, "VE", "ENCAISSEMENT"), false);
  assert.equal(compteContrepartiePorte(changeUsd, "VE", "ENCAISSEMENT"), false);
  assert.equal(compteContrepartiePorte(charge, "AC", "PAIEMENT"), true);
  assert.equal(compteContrepartiePorte(fournisseur, "AC", "PAIEMENT"), true);
  assert.equal(compteContrepartiePorte(fonds, "AC", "PAIEMENT"), true);
  assert.equal(compteContrepartiePorte(produit, "AC", "PAIEMENT"), false);
  assert.equal(compteContrepartiePorte(quote702, "AC", "PAIEMENT"), false);
  assert.equal(compteContrepartiePorte(banque, "AC", "PAIEMENT"), false);
  assert.equal(compteContrepartiePorte(banque, "OD", "PAIEMENT"), true);
  assert.equal(compteContrepartiePorte(banque, "TR", "PAIEMENT"), true);
  assert.equal(compteContrepartiePorte(charge, "TR", "PAIEMENT"), false);
});

test("ajouter une source vide ne change pas le paiement déjà saisi", () => {
  const base = [
    { compteId: "fournisseur", debit: 2000000, credit: 0, devise: "USD" },
    { compteId: "banque", debit: 0, credit: 2000000, devise: "USD" },
  ];
  const lignes = lignesAvecSourcesSupplementaires(
    base,
    "banque",
    [{ compteId: "caisse", montant: 0, devise: "USD" }],
    "PAIEMENT"
  );
  assert.deepEqual(lignes, base);
});

test("une source renseignée s’ajoute sans effacer le fournisseur ni la banque", () => {
  const lignes = lignesAvecSourcesSupplementaires(
    [
      { compteId: "fournisseur", debit: 2000000, credit: 0, devise: "USD" },
      { compteId: "banque", debit: 0, credit: 2000000, devise: "USD" },
    ],
    "banque",
    [{ compteId: "caisse", montant: 1700000, devise: "USD" }],
    "PAIEMENT"
  );
  assert.equal(lignes[0].compteId, "fournisseur");
  assert.equal(lignes[0].debit, 2000000);
  assert.equal(lignes.find((l) => l.compteId === "banque")?.credit, 2000000);
  assert.equal(lignes.find((l) => l.compteId === "caisse")?.credit, 1700000);
  const ecarts = ecartsEquilibreParDevise(lignes);
  assert.equal(ecarts.length, 1);
  assert.equal(ecarts[0].sens, "debit");
  assert.equal(ecarts[0].manque, 1700000);
  assert.match(
    libelleEcartEquilibre(ecarts, (m, d) => `${m} ${d}`),
    /Débit manquant 1700000 USD/
  );
});

test("lignes vides des deux côtés ne changent pas la pièce déjà saisie", () => {
  const base = [
    { compteId: "fournisseur", debit: 2000000, credit: 0, devise: "USD" },
    { compteId: "banque", debit: 0, credit: 2000000, devise: "USD" },
  ];
  const lignes = lignesAvecSourcesSupplementaires(
    base,
    "banque",
    [{ compteId: "caisse", montant: 0, devise: "USD" }],
    "PAIEMENT",
    null,
    [{ compteId: "autre-fournisseur", montant: 0, devise: "USD" }]
  );
  assert.deepEqual(lignes, base);
  assert.deepEqual(ecartsEquilibreParDevise(lignes), []);
});

test("bénéficiaire et source renseignés s’ajoutent sans effacer la pièce", () => {
  const lignes = lignesAvecSourcesSupplementaires(
    [
      { compteId: "fournisseur", debit: 2000000, credit: 0, devise: "USD" },
      { compteId: "banque", debit: 0, credit: 2000000, devise: "USD" },
    ],
    "banque",
    [{ compteId: "caisse", montant: 500000, devise: "USD" }],
    "PAIEMENT",
    2000000,
    [{ compteId: "autre-fournisseur", montant: 500000, devise: "USD" }]
  );
  assert.equal(lignes.find((l) => l.compteId === "fournisseur")?.debit, 2000000);
  assert.equal(lignes.find((l) => l.compteId === "banque")?.credit, 2000000);
  assert.equal(lignes.find((l) => l.compteId === "autre-fournisseur")?.debit, 500000);
  assert.equal(lignes.find((l) => l.compteId === "caisse")?.credit, 500000);
  assert.equal(lignes.find((l) => l.compteId === "autre-fournisseur")?.montant_saisi, 500000);
  assert.equal(lignes.find((l) => l.compteId === "autre-fournisseur")?.devise_saisie, "USD");
  assert.equal(lignes.find((l) => l.compteId === "caisse")?.montant_saisi, 500000);
  assert.equal(lignes.find((l) => l.compteId === "caisse")?.devise_saisie, "USD");
  assert.deepEqual(ecartsEquilibreParDevise(lignes), []);
});

test("totaux égaux : aucun écart, ligne caisse vide comprise", () => {
  const ecarts = ecartsEquilibreParDevise([
    { debit: 2000000, credit: 0, devise: "USD" },
    { debit: 0, credit: 2000000, devise: "USD" },
    { debit: 0, credit: 0, devise: "USD" },
  ]);
  assert.deepEqual(ecarts, []);
});

test("paiement en ligne unique passe en multi-lignes avec une autre source", () => {
  const lignes = lignesMultiDepuisReglement(
    [
      { compteId: "fournisseur", debit: 2000000, credit: 0, devise: "USD" },
      { compteId: "banque", debit: 0, credit: 2000000, devise: "USD" },
    ],
    { compteId: "caisse", devise: "USD" }
  );
  assert.equal(lignes.length, 3);
  assert.deepEqual(lignes[0], {
    compteId: "fournisseur",
    debit: "2000000",
    credit: "",
    devise: "USD",
  });
  assert.deepEqual(lignes[1], {
    compteId: "banque",
    debit: "",
    credit: "2000000",
    devise: "USD",
  });
  assert.deepEqual(lignes[2], {
    compteId: "caisse",
    debit: "",
    credit: "",
    devise: "USD",
  });
});

test("ligne ajoutée : bénéficiaire suit l’obligation, source suit Comment régler", () => {
  assert.equal(deviseBeneficiaireLigneAjoutee("USD"), "USD");
  assert.equal(deviseBeneficiaireLigneAjoutee("CDF"), "CDF");
  assert.deepEqual(devisesSourceLigneAjoutee("USD", "meme"), ["USD"]);
  assert.deepEqual(devisesSourceLigneAjoutee("USD", "autre"), ["CDF"]);
  assert.deepEqual(devisesSourceLigneAjoutee("CDF", "autre"), ["USD"]);
  assert.deepEqual(devisesSourceLigneAjoutee("USD", "mixte"), ["CDF", "USD"]);
});

test("notes de rôle du journal", () => {
  assert.match(noteRoleJournal("CA"), /Opérations internes/);
  assert.match(noteRoleJournal("TR"), /Opérations internes/);
  assert.match(noteRoleJournal("TR"), /virements internes/);
  assert.match(noteRoleJournal("TR"), /origine/);
  assert.match(noteRoleJournal("TR"), /destination/);
  assert.doesNotMatch(noteRoleJournal("TR"), /encaissement|paiement externe/i);
  assert.match(noteRoleJournal("AC"), /Sorties de trésorerie/);
  assert.match(noteRoleJournal("AC"), /sortent/);
  assert.match(noteRoleJournal("VE"), /Entrées de trésorerie/);
  assert.match(noteRoleJournal("VE"), /entrent/);
  assert.doesNotMatch(noteRoleJournal("AC"), /achats|fournisseurs|charges/i);
  assert.doesNotMatch(noteRoleJournal("VE"), /ventes|clients|produits/i);
  assert.equal(libelleJournalAffiche("AC", "Achats"), "Sorties de trésorerie");
  assert.equal(libelleJournalAffiche("VE", "Ventes"), "Entrées de trésorerie");
  assert.equal(libelleJournalAffiche("BQ", "Banque"), "Opérations internes");
  assert.equal(libelleJournalAffiche("CA", "Caisse"), "Opérations internes");
  assert.equal(libelleJournalAffiche("MM", "Mobile Money"), "Opérations internes");
  assert.equal(libelleJournalAffiche("TR", "Trésorerie"), "Opérations internes");
  assert.equal(libelleJournalAffiche("OD", "OD"), "Opérations diverses");
  assert.doesNotMatch(libelleJournalAffiche("VE", "Ventes"), /VE|Ventes/);
  assert.doesNotMatch(libelleJournalAffiche("AC", "Achats"), /AC|Achats/);
  assert.equal(codeJournalAffiche("VE"), "ET");
  assert.equal(codeJournalAffiche("AC"), "ST");
  assert.equal(codeJournalAffiche("BQ"), "OI");
  assert.equal(codeJournalAffiche("CA"), "OI");
  assert.equal(codeJournalAffiche("MM"), "OI");
  assert.equal(codeJournalAffiche("TR"), "OI");
  assert.equal(codeJournalAffiche("OD"), "OD");
  assert.equal(codeJournalAffiche("AN"), "AN");
  assert.equal(
    journalLibelleAvecCode("VE", "Ventes"),
    "ET · Entrées de trésorerie"
  );
  assert.doesNotMatch(journalLibelleAvecCode("VE"), /\bVE\b|\bAC\b|\bTR\b/);
  assert.match(noteRoleJournal("OD"), /Opérations diverses/);
  assert.match(noteRoleJournal("OD"), /entrée/);
  assert.match(noteRoleJournal("OD"), /sortie/);
  assert.match(noteRoleJournal("OD"), /virement interne/);
  assert.match(noteRoleJournal("OD"), /n’est pas une opération diverse/);
  assert.match(noteRoleJournal("VE"), /ouvre la pièce/);
  assert.doesNotMatch(noteRoleJournal("VE"), /Change et clôture/);
  assert.equal(journalVirementInterne("TR"), true);
  assert.equal(journalVirementInterne("OD"), false);
  assert.equal(journalOdMouvementsMixtes("OD"), true);
  assert.equal(journalOdMouvementsMixtes("TR"), false);
});

test("opération diverse : interne et externe ensemble, sinon refus", () => {
  const entree = [
    { compteId: "bq", numero: "521000", classe: 5, debit: 100, credit: 0 },
    { compteId: "fonds", numero: "164000", classe: 1, debit: 0, credit: 100 },
  ];
  const sortie = [
    { compteId: "ca", numero: "5710000", classe: 5, debit: 0, credit: 40 },
    { compteId: "charge", numero: "601000", classe: 6, debit: 40, credit: 0 },
  ];
  const virement = [
    { compteId: "bq", numero: "521000", classe: 5, debit: 0, credit: 25 },
    { compteId: "ca", numero: "531000", classe: 5, debit: 25, credit: 0 },
  ];
  const diverse = [
    { compteId: "ca", numero: "5710000", classe: 5, debit: 0, credit: 40 },
    { compteId: "charge", numero: "601000", classe: 6, debit: 40, credit: 0 },
    { compteId: "bq", numero: "521000", classe: 5, debit: 0, credit: 25 },
    { compteId: "ca2", numero: "531000", classe: 5, debit: 25, credit: 0 },
  ];
  const changeSeul = [
    { compteId: "bq", numero: "521000", classe: 5, debit: 10, credit: 0 },
    { compteId: "bq", numero: "521000", classe: 5, debit: 0, credit: 10 },
    { compteId: "p1", numero: "478100", classe: 4, debit: 0, credit: 10 },
    { compteId: "p2", numero: "478200", classe: 4, debit: 10, credit: 0 },
  ];
  assert.equal(pieceContientOperationExterne(entree), true);
  assert.equal(pieceContientOperationInterne(entree), false);
  assert.equal(pieceEstOperationDiverse(entree), false);
  assert.equal(pieceContientOperationExterne(sortie), true);
  assert.equal(pieceContientOperationInterne(sortie), false);
  assert.equal(pieceContientOperationInterne(virement), true);
  assert.equal(pieceContientOperationExterne(virement), false);
  assert.equal(pieceEstOperationDiverse(diverse), true);
  assert.equal(pieceContientOperationExterne(changeSeul), false);
  assert.equal(refusOperationDiverse("VE", entree), null);
  assert.equal(refusOperationDiverse("AC", sortie), null);
  assert.equal(refusOperationDiverse("TR", virement), null);
  assert.equal(refusOperationDiverse("OD", diverse), null);
  assert.equal(refusOperationDiverse("OD", entree), MSG_PAS_OPERATION_DIVERSE);
  assert.equal(refusOperationDiverse("OD", sortie), MSG_PAS_OPERATION_DIVERSE);
  assert.equal(refusOperationDiverse("OD", virement), MSG_PAS_OPERATION_DIVERSE);
  assert.match(MSG_PAS_OPERATION_DIVERSE, /n’est pas une opération diverse/);
});
