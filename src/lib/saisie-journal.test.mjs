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
  lignesMultiDepuisReglement,
  ordreModesJournal,
  ordonnerJournauxSaisie,
  prefixeTresoJournal,
} from "./saisie-journal.ts";

test("le journal caisse, banque ou MM est une trésorerie", () => {
  assert.equal(estJournalTresorerie("CA"), true);
  assert.equal(estJournalTresorerie("bq"), true);
  assert.equal(estJournalTresorerie("MM"), true);
  assert.equal(estJournalTresorerie("AC"), false);
  assert.equal(estJournalTresorerie("OD"), false);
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

test("défaut d’opération selon le journal, sans retirer les autres modes", () => {
  assert.equal(operationDefautJournal("CA"), "paiement");
  assert.equal(operationDefautJournal("AC"), "paiement");
  assert.equal(operationDefautJournal("VE"), "encaissement");
  assert.equal(operationDefautJournal("OD"), "od");
  assert.equal(MODES_JOURNAL.length, 7);
  assert.deepEqual(
    MODES_JOURNAL.map((m) => m.id),
    [
      "paiement",
      "encaissement",
      "change",
      "od",
      "cloture",
      "simple",
      "multi",
    ]
  );
});

test("modes moteur inchangés", () => {
  assert.equal(modeSaisieDepuisJournal("paiement"), "reglement");
  assert.equal(modeSaisieDepuisJournal("encaissement"), "reglement");
  assert.equal(modeSaisieDepuisJournal("change"), "change");
  assert.equal(modeSaisieDepuisJournal("od"), "simple");
  assert.equal(modeSaisieDepuisJournal("cloture"), "simple");
  assert.equal(modeSaisieDepuisJournal("simple"), "simple");
  assert.equal(modeSaisieDepuisJournal("multi"), "multi");
});

test("ordre Sage des journaux AC BQ CA MM OD VE", () => {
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
    ["AC", "BQ", "CA", "MM", "OD", "VE"]
  );
});

test("le journal ordonne les opérations, sans en retirer", () => {
  assert.deepEqual(ordreModesJournal("AC").slice(0, 3), [
    "paiement",
    "encaissement",
    "change",
  ]);
  assert.equal(ordreModesJournal("VE")[0], "encaissement");
  assert.equal(ordreModesJournal("OD")[0], "od");
  assert.equal(ordreModesJournal("CA")[0], "paiement");
  for (const code of ["AC", "BQ", "CA", "MM", "OD", "VE"]) {
    assert.deepEqual(
      [...ordreModesJournal(code)].sort(),
      [...MODES_JOURNAL.map((m) => m.id)].sort()
    );
  }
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

test("notes de rôle du journal", () => {
  assert.match(noteRoleJournal("CA"), /trésorerie de ce journal/);
  assert.match(noteRoleJournal("AC"), /achats/i);
  assert.match(noteRoleJournal("VE"), /ventes/i);
  assert.match(noteRoleJournal("OD"), /opérations internes/i);
});
