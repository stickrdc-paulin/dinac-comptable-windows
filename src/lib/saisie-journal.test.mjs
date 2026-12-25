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
  modesPrincipauxJournal,
  modesSecondairesJournal,
  idAxeSiUnique,
  comptesDontNumeroCommence,
  resoudreCompteParNumero,
  resoudreCompteParSaisie,
  montreSensReglementPiece,
  prefixeTresoJournal,
  journalEnregistrementTreso,
  journalSaisieDepuisCode,
  journalConsultationDepuisCode,
  journauxVisiblesSaisie,
  journauxVisiblesConsultation,
  codeJournalAffiche,
  journalLibelleAvecCode,
  compteAutorisePorte,
  compteChargeOuImmoAchat,
  compteFournisseurAchat,
  refusAchatCredit,
  portesSaisieVisibles,
  porteSaisieDepuisCode,
  journalImposePorte,
  modesPrincipauxPorte,
  libellePorteSaisie,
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
  assert.equal(journalSaisieDepuisCode("BQ"), "BQ");
  assert.equal(journalSaisieDepuisCode("CA"), "CA");
  assert.equal(journalSaisieDepuisCode("MM"), "MM");
  assert.equal(journalSaisieDepuisCode("VE"), "VE");
  assert.equal(journalConsultationDepuisCode("ET"), "VE");
  assert.equal(journalConsultationDepuisCode("ST"), "AC");
  assert.equal(journalConsultationDepuisCode("OI"), "TR");
  assert.equal(journalConsultationDepuisCode("BQ"), "BQ");
});

test("préfixe trésorerie du journal", () => {
  assert.equal(prefixeTresoJournal("CA"), "57");
  assert.equal(prefixeTresoJournal("BQ"), "52");
  assert.equal(prefixeTresoJournal("MM"), "55");
  assert.equal(prefixeTresoJournal("AC"), null);
});

test("CA ne propose que la caisse, avec repli si le plan n’a pas 57", () => {
  const comptes = [
    { numero: "521000", libelle: "Banques locales" },
    { numero: "571000", libelle: "Caisse en monnaie nationale" },
    { numero: "552000", libelle: "Monnaie électronique - téléphone portable" },
    { numero: "531000", libelle: "Caisse" },
  ];
  assert.deepEqual(
    filtrerTresoJournal(comptes, "CA").map((c) => c.numero),
    ["571000", "531000"]
  );
  assert.deepEqual(
    filtrerTresoJournal(comptes, "BQ").map((c) => c.numero),
    ["521000"]
  );
  assert.deepEqual(
    filtrerTresoJournal(comptes, "MM").map((c) => c.numero),
    ["552000"]
  );
  assert.deepEqual(
    filtrerTresoJournal([{ numero: "521000" }], "CA").map((c) => c.numero),
    ["521000"]
  );
  assert.equal(compteEstTresoJournal("571000", "CA"), true);
  assert.equal(compteEstTresoJournal("521000", "CA"), false);
  assert.equal(compteEstTresoJournal("521000", "AC"), true);
  assert.equal(
    compteEstTresoJournal("571000", "MM", "Mobile Money"),
    true
  );
});

test("Trésorerie propose caisse, banque et mobile money", () => {
  const comptes = [
    { numero: "521000" },
    { numero: "531000" },
    { numero: "571000" },
    { numero: "552000" },
    { numero: "401100" },
  ];
  assert.deepEqual(
    filtrerTresoJournal(comptes, "TR").map((c) => c.numero),
    ["521000", "531000", "571000", "552000"]
  );
  assert.equal(compteEstTresoJournal("571000", "TR"), true);
  assert.equal(journalEnregistrementTreso("521000"), "BQ");
  assert.equal(journalEnregistrementTreso("531000"), "CA");
  assert.equal(journalEnregistrementTreso("571000"), "CA");
  assert.equal(journalEnregistrementTreso("552000"), "MM");
  assert.equal(journalEnregistrementTreso("571000", "Mobile Money"), "MM");
});

test("défaut d’opération : règlement, sens selon le journal", () => {
  assert.equal(operationDefautJournal("CA"), "paiement");
  assert.equal(operationDefautJournal("BQ"), "paiement");
  assert.equal(operationDefautJournal("OD"), "od");
  assert.equal(operationDefautJournal("AN"), "multi");
  assert.equal(sensDefautJournal("BQ"), "PAIEMENT");
  assert.equal(sensDefautJournal("OD"), "PAIEMENT");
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
  assert.deepEqual(MODES_JOURNAL_VISIBLES, [
    "paiement",
    "encaissement",
    "change",
    "od",
    "simple",
    "multi",
    "cloture",
  ]);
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

test("la porte liste les journaux réels et ajoute un journal créé ensuite", () => {
  assert.deepEqual(
    journauxVisiblesSaisie([
      { code: "VE", libelle: "Ventes" },
      { code: "OD", libelle: "Opérations diverses" },
      { code: "CA", libelle: "Caisse" },
      { code: "AC", libelle: "Achats" },
      { code: "MM", libelle: "Mobile Money" },
      { code: "BQ", libelle: "Banque" },
      { code: "AN", libelle: "Reports à-nouveaux" },
      { code: "SA", libelle: "Salaires" },
    ]),
    [
      { code: "BQ", libelle: "Banque" },
      { code: "CA", libelle: "Caisse" },
      { code: "MM", libelle: "Mobile Money" },
      { code: "OD", libelle: "Opérations diverses" },
      { code: "AN", libelle: "Reports à-nouveaux" },
      { code: "SA", libelle: "Salaires" },
    ]
  );
});

test("la consultation garde les journaux historiques qui portent déjà des pièces", () => {
  assert.deepEqual(
    journauxVisiblesConsultation([
      { code: "VE", libelle: "Ventes" },
      { code: "AC", libelle: "Achats" },
      { code: "BQ", libelle: "Banque" },
      { code: "CA", libelle: "Caisse" },
      { code: "MM", libelle: "Mobile Money" },
      { code: "OD", libelle: "Opérations diverses" },
      { code: "AN", libelle: "Reports à-nouveaux" },
    ]).map((j) => j.code),
    ["BQ", "CA", "MM", "OD", "AN", "AC", "VE"]
  );
});

test("le journal ouvre d’abord l’opération utile, les autres restent disponibles", () => {
  assert.deepEqual(modesPrincipauxJournal("BQ"), ["paiement", "encaissement"]);
  assert.deepEqual(modesPrincipauxJournal("CA"), ["paiement", "encaissement"]);
  assert.deepEqual(modesPrincipauxJournal("MM"), ["paiement", "encaissement"]);
  assert.deepEqual(modesPrincipauxJournal("OD"), ["od", "multi"]);
  assert.deepEqual(modesPrincipauxJournal("AN"), ["multi"]);
  for (const code of ["BQ", "CA", "MM", "OD", "AN"]) {
    const ordre = ordreModesJournal(code);
    assert.deepEqual([...ordre].sort(), [...MODES_JOURNAL_VISIBLES].sort());
    assert.equal(ordre[0], modesPrincipauxJournal(code)[0]);
    assert.deepEqual(
      ordre.slice(modesPrincipauxJournal(code).length),
      modesSecondairesJournal(code)
    );
  }
});

test("un axe unique s’ouvre déjà choisi", () => {
  assert.equal(idAxeSiUnique([{ id: "prj" }]), "prj");
  assert.equal(idAxeSiUnique([{ id: "a" }, { id: "b" }]), "");
  assert.equal(idAxeSiUnique([]), "");
});

test("le numéro de compte se tape, comme en saisie Sage", () => {
  const comptes = [
    { id: "f", numero: "401000", libelle: "Fournisseurs" },
    { id: "b", numero: "521000", libelle: "Banque locale" },
  ];
  assert.equal(resoudreCompteParNumero(comptes, "401000")?.id, "f");
  assert.equal(resoudreCompteParNumero(comptes, "401"), null);
  assert.equal(comptesDontNumeroCommence(comptes, "52")[0]?.numero, "521000");
});

test("le nom officiel retrouve le compte, sans connaître le numéro", () => {
  const comptes = [
    { id: "f", numero: "401000", libelle: "Fournisseurs" },
    { id: "b", numero: "521000", libelle: "Banques locales" },
    { id: "i", numero: "162000", libelle: "Fonds affectés aux investissements du projet de développement - bailleurs de fonds" },
  ];
  assert.equal(resoudreCompteParSaisie(comptes, "Banques locales")?.id, "b");
  assert.equal(
    resoudreCompteParSaisie(comptes, "Banques locales — 521000")?.id,
    "b"
  );
  assert.equal(resoudreCompteParSaisie(comptes, "521000")?.id, "b");
  assert.equal(comptesDontNumeroCommence(comptes, "fonds")[0]?.numero, "162000");
  assert.equal(resoudreCompteParSaisie(comptes, "Banque"), null);
});

test("Paiement et Encaissement n’affichent plus le sens déjà choisi", () => {
  assert.equal(montreSensReglementPiece("BQ", "paiement"), false);
  assert.equal(montreSensReglementPiece("BQ", "encaissement"), false);
  assert.equal(montreSensReglementPiece("OD", "paiement"), false);
  assert.equal(montreSensReglementPiece("OD", "od"), true);
});

test("le sens choisi s’applique dans le journal ouvert", () => {
  assert.equal(journalMontreSensReglement("BQ"), true);
  assert.equal(journalMontreSensReglement("OD"), true);
  assert.equal(sensReglementEffectif("BQ", "ENCAISSEMENT"), "ENCAISSEMENT");
  assert.equal(sensReglementEffectif("CA", "PAIEMENT"), "PAIEMENT");
  assert.equal(sensReglementEffectif("OD", "ENCAISSEMENT"), "ENCAISSEMENT");
  assert.equal(sensReglementEffectif("OD", "PAIEMENT"), "PAIEMENT");
});

test("Choix des comptes suit Entrées et Sorties", () => {
  const entrees = libellesChoixComptes("BQ", "ENCAISSEMENT");
  assert.equal(entrees.legend, "Recevoir des fonds");
  assert.equal(entrees.compteContrepartie, "D’où viennent les fonds");
  assert.equal(entrees.montant, "Montant reçu");
  assert.equal(entrees.comment, "Comment recevoir");
  assert.doesNotMatch(entrees.aide, /paiement|payer|régler/i);
  const sorties = libellesChoixComptes("CA", "PAIEMENT");
  assert.equal(sorties.legend, "Régler un paiement");
  assert.equal(sorties.compteContrepartie, "Ce qui est payé");
  assert.equal(sorties.montant, "Montant payé");
  assert.equal(sorties.comment, "Comment payer");
  const odPaiement = libellesChoixComptes("OD", "PAIEMENT");
  assert.equal(odPaiement.compteContrepartie, "Ce qui est payé");
  const odReception = libellesChoixComptes("OD", "ENCAISSEMENT");
  assert.equal(odReception.compteContrepartie, "D’où viennent les fonds");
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
  assert.equal(compteContrepartiePorte(fonds, "BQ", "ENCAISSEMENT"), true);
  assert.equal(compteContrepartiePorte(produit, "BQ", "ENCAISSEMENT"), true);
  assert.equal(compteContrepartiePorte(fournisseur, "BQ", "ENCAISSEMENT"), true);
  assert.equal(compteContrepartiePorte(charge, "BQ", "ENCAISSEMENT"), false);
  assert.equal(compteContrepartiePorte(quote702, "BQ", "ENCAISSEMENT"), false);
  assert.equal(compteContrepartiePorte(banque, "BQ", "ENCAISSEMENT"), false);
  assert.equal(compteContrepartiePorte(changeUsd, "BQ", "ENCAISSEMENT"), false);
  assert.equal(compteContrepartiePorte(charge, "CA", "PAIEMENT"), true);
  assert.equal(compteContrepartiePorte(fournisseur, "CA", "PAIEMENT"), true);
  assert.equal(compteContrepartiePorte(fonds, "CA", "PAIEMENT"), true);
  assert.equal(compteContrepartiePorte(produit, "CA", "PAIEMENT"), false);
  assert.equal(compteContrepartiePorte(quote702, "CA", "PAIEMENT"), false);
  assert.equal(compteContrepartiePorte(banque, "CA", "PAIEMENT"), false);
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
  assert.deepEqual(devisesSourceLigneAjoutee("USD", "mixte"), ["USD", "CDF"]);
});

test("notes de rôle du journal", () => {
  assert.match(noteRoleJournal("BQ"), /Banque/);
  assert.match(noteRoleJournal("CA"), /Caisse/);
  assert.match(noteRoleJournal("MM"), /Mobile Money/);
  assert.match(noteRoleJournal("BQ"), /ouvre la pièce/);
  assert.equal(libelleJournalAffiche("BQ", "Banque"), "Banque");
  assert.equal(libelleJournalAffiche("CA", "Caisse"), "Caisse");
  assert.equal(libelleJournalAffiche("MM", "Mobile Money"), "Mobile Money");
  assert.equal(libelleJournalAffiche("OD", "Opérations diverses"), "Opérations diverses");
  assert.equal(libelleJournalAffiche("AN", "Reports à-nouveaux"), "Reports à-nouveaux");
  assert.equal(codeJournalAffiche("BQ"), "BQ");
  assert.equal(codeJournalAffiche("CA"), "CA");
  assert.equal(codeJournalAffiche("MM"), "MM");
  assert.equal(codeJournalAffiche("OD"), "OD");
  assert.equal(codeJournalAffiche("AN"), "AN");
  assert.equal(journalLibelleAvecCode("BQ", "Banque"), "BQ · Banque");
  assert.match(noteRoleJournal("OD"), /Opérations diverses/);
  assert.match(noteRoleJournal("OD"), /ouvre la pièce/);
  assert.equal(journalVirementInterne("TR"), true);
  assert.equal(journalVirementInterne("BQ"), false);
  assert.equal(journalVirementInterne("OD"), false);
  assert.equal(journalOdMouvementsMixtes("OD"), true);
  assert.equal(journalOdMouvementsMixtes("BQ"), false);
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
  assert.equal(refusOperationDiverse("OD", entree), null);
  assert.equal(refusOperationDiverse("OD", sortie), null);
  assert.equal(refusOperationDiverse("OD", virement), null);
  assert.match(MSG_PAS_OPERATION_DIVERSE, /n’est pas une opération diverse/);
});

test("les quatre portes filtrent l’opération sans lister les journaux", () => {
  assert.deepEqual(portesSaisieVisibles(["BQ", "CA", "MM", "OD"], "preparateur"), [
    "SORTIE",
    "ENTREE",
    "DIVERSES",
  ]);
  assert.deepEqual(portesSaisieVisibles(["BQ", "OD", "AN"], "validateur"), [
    "SORTIE",
    "ENTREE",
    "DIVERSES",
    "REPORT",
  ]);
  assert.equal(libellePorteSaisie("DIVERSES"), "Interne");
  assert.equal(libellePorteSaisie("SORTIE"), "Sortie");
  assert.equal(libellePorteSaisie("ENTREE"), "Entrée");
  assert.equal(libellePorteSaisie("REPORT"), "Report");
  assert.equal(porteSaisieDepuisCode("OD"), "DIVERSES");
  assert.equal(journalImposePorte("DIVERSES"), "OD");
  assert.equal(journalImposePorte("REPORT"), "AN");
  assert.deepEqual(modesPrincipauxPorte("ENTREE"), ["encaissement"]);
  assert.deepEqual(modesPrincipauxPorte("SORTIE"), ["paiement"]);
  assert.equal(compteAutorisePorte({ numero: "701000", classe: 7 }, "ENTREE"), true);
  assert.equal(compteAutorisePorte({ numero: "601000", classe: 6 }, "ENTREE"), false);
  assert.equal(compteAutorisePorte({ numero: "601000", classe: 6 }, "SORTIE"), true);
  assert.equal(compteAutorisePorte({ numero: "701000", classe: 7 }, "SORTIE"), false);
  assert.equal(compteAutorisePorte({ numero: "521000", classe: 5 }, "SORTIE"), true);
  assert.equal(compteAutorisePorte({ numero: "702000", classe: 7 }, "ENTREE"), false);
});

test("un achat à crédit est une charge contre fournisseur, sans trésorerie", () => {
  assert.equal(compteChargeOuImmoAchat({ numero: "601000", classe: 6 }), true);
  assert.equal(compteChargeOuImmoAchat({ numero: "244000", classe: 2 }), true);
  assert.equal(compteChargeOuImmoAchat({ numero: "521000", classe: 5 }), false);
  assert.equal(compteFournisseurAchat({ numero: "401000" }), true);
  assert.equal(compteFournisseurAchat({ numero: "404000" }), true);
  assert.equal(compteFournisseurAchat({ numero: "401100" }), true);
  const comptes = [
    { id: "c6", numero: "601000", classe: 6 },
    { id: "f", numero: "401000", classe: 4 },
    { id: "b", numero: "521000", classe: 5 },
  ];
  assert.equal(
    refusAchatCredit(
      [
        { compteId: "c6", debit: 100, credit: 0, devise: "CDF" },
        { compteId: "f", debit: 0, credit: 100, devise: "CDF" },
      ],
      comptes
    ),
    null
  );
  assert.match(
    String(
      refusAchatCredit(
        [
          { compteId: "c6", debit: 100, credit: 0, devise: "CDF" },
          { compteId: "b", debit: 0, credit: 100, devise: "CDF" },
        ],
        comptes
      )
    ),
    /fournisseur|trésorerie/
  );
  assert.match(
    String(
      refusAchatCredit(
        [
          { compteId: "c6", debit: 100, credit: 0, devise: "USD" },
          { compteId: "f", debit: 0, credit: 100, devise: "CDF" },
        ],
        comptes
      )
    ),
    /USD et CDF/
  );
});
