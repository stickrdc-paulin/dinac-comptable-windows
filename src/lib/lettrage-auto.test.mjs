import test from "node:test";
import assert from "node:assert/strict";
import {
  analyserSelectionLettrage,
  dateEcartDansExercice,
  proposerLettrageAuto,
  proposerPreLettrage,
} from "./lettrage-auto.ts";

const A001 = [
  {
    ligneId: "d1",
    date: "2026-12-18",
    debit: 688999750,
    credit: 0,
    devise: "CDF",
    numero: 16,
  },
  {
    ligneId: "d2",
    date: "2026-12-18",
    debit: 100,
    credit: 0,
    devise: "CDF",
    numero: 17,
  },
  {
    ligneId: "c1",
    date: "2026-12-18",
    debit: 0,
    credit: 688999750,
    devise: "CDF",
    numero: 18,
  },
  {
    ligneId: "c2",
    date: "2026-12-18",
    debit: 0,
    credit: 100,
    devise: "CDF",
    numero: 19,
  },
];

test("compense les montants égaux du même tiers en CDF", () => {
  const r = proposerLettrageAuto(A001);
  assert.equal(r.groupes.length, 2);
  assert.equal(r.groupes[0].equilibre, true);
  assert.deepEqual(r.groupes[0].ligneIds.sort(), ["c1", "d1"]);
  assert.deepEqual(r.groupes[1].ligneIds.sort(), ["c2", "d2"]);
});

test("ne rapproche pas 1 000 USD avec 1 000 CDF", () => {
  const r = proposerLettrageAuto([
    { ligneId: "cdf", date: "2026-12-01", debit: 1000, credit: 0, devise: "CDF" },
    { ligneId: "usd", date: "2026-12-02", debit: 0, credit: 1000, devise: "USD" },
  ]);
  assert.equal(r.groupes.length, 0);
});

test("ignore les mouvements déjà lettrés", () => {
  const r = proposerLettrageAuto([
    ...A001,
    {
      ligneId: "deja",
      date: "2026-12-18",
      debit: 50,
      credit: 0,
      devise: "CDF",
      lettrage: "Z",
    },
  ]);
  assert.equal(
    r.groupes.some((g) => g.ligneIds.includes("deja")),
    false
  );
  assert.equal(r.groupes[0].code === "Z", false);
});

test("propose un écart de règlement dans la même devise, sous le seuil", () => {
  const r = proposerLettrageAuto(
    [
      { ligneId: "d", date: "2026-12-01", debit: 100, credit: 0, devise: "CDF" },
      { ligneId: "c", date: "2026-12-02", debit: 0, credit: 99.4, devise: "CDF" },
    ],
    { seuilEcart: 1 }
  );
  assert.equal(r.groupes.length, 1);
  assert.equal(r.groupes[0].equilibre, false);
  assert.equal(r.groupes[0].ecart, 0.6);
  assert.equal(r.groupes[0].ecritureEcart?.compteEcart, "651000");
  assert.equal(r.groupes[0].devise, "CDF");
});

test("un écart trop grand n’est pas proposé", () => {
  const r = proposerLettrageAuto(
    [
      { ligneId: "d", date: "2026-12-01", debit: 100, credit: 0, devise: "USD" },
      { ligneId: "c", date: "2026-12-02", debit: 0, credit: 80, devise: "USD" },
    ],
    { seuilEcart: 1 }
  );
  assert.equal(r.groupes.length, 0);
});

test("n’apparie pas une remise à zéro de trésorerie et sa contrepassation sans tiers", () => {
  const r = proposerLettrageAuto([
    {
      ligneId: "r1",
      date: "2026-12-18",
      debit: 688999750,
      credit: 0,
      devise: "CDF",
      piece: "RESET-TRESORERIE-2026-12-18",
      libelle: "Remise à zéro trésorerie 521000 — Banque locale",
      libellePiece: "Remise à zéro trésorerie 521000 — Banque locale",
    },
    {
      ligneId: "c1",
      date: "2026-12-18",
      debit: 0,
      credit: 688999750,
      devise: "CDF",
      piece: "CP-RESET-TRESORERIE-2026-12-18",
      libelle: "Contrepass RESET 467000",
      libellePiece: "Contrepass RESET trésorerie 521000 — Banque locale",
    },
  ]);
  assert.equal(r.groupes.length, 0);
  assert.equal(r.ecartes.length, 2);
});

test("le pré-lettrage propose des codes distincts, en minuscules", () => {
  const r = proposerPreLettrage([
    { ligneId: "d", date: "2026-12-01", debit: 250, credit: 0, devise: "CDF" },
    { ligneId: "c", date: "2026-12-02", debit: 0, credit: 250, devise: "CDF" },
  ]);
  assert.equal(r.groupes.length, 1);
  assert.equal(r.groupes[0].code, "a");
  assert.equal(r.groupes[0].equilibre, true);
});

test("le pré-lettrage ne convertit pas USD en CDF", () => {
  const r = proposerPreLettrage([
    { ligneId: "cdf", date: "2026-12-01", debit: 1000, credit: 0, devise: "CDF" },
    { ligneId: "usd", date: "2026-12-02", debit: 0, credit: 1000, devise: "USD" },
  ]);
  assert.equal(r.groupes.length, 0);
});

test("sur un compte général, la remise à zéro de trésorerie peut se lettrer", () => {
  const mouvements = [
    {
      ligneId: "r1",
      date: "2026-12-18",
      debit: 688999750,
      credit: 0,
      devise: "CDF",
      piece: "RESET-TRESORERIE-2026-12-18",
      libelle: "Remise à zéro trésorerie 521000 — Banque locale",
    },
    {
      ligneId: "c1",
      date: "2026-12-18",
      debit: 0,
      credit: 688999750,
      devise: "CDF",
      piece: "CP-RESET-TRESORERIE-2026-12-18",
      libelle: "Contrepass RESET 467000",
    },
  ];
  const tiers = proposerLettrageAuto(mouvements);
  assert.equal(tiers.groupes.length, 0);
  const compte = proposerLettrageAuto(mouvements, { compteGeneral: true });
  assert.equal(compte.groupes.length, 1);
  assert.equal(compte.groupes[0].equilibre, true);
  assert.deepEqual(compte.groupes[0].ligneIds.sort(), ["c1", "r1"]);
  assert.equal(compte.ecartes.length, 0);
});

test("le pré-lettrage d’un compte général garde la remise à zéro lettrable", () => {
  const r = proposerPreLettrage(
    [
      {
        ligneId: "r1",
        date: "2026-12-18",
        debit: 688999750,
        credit: 0,
        devise: "CDF",
        piece: "RESET-TRESORERIE-2026-12-18",
        libelle: "Remise à zéro trésorerie 521000 — Banque locale",
      },
      {
        ligneId: "c1",
        date: "2026-12-18",
        debit: 0,
        credit: 688999750,
        devise: "CDF",
        piece: "CP-RESET-TRESORERIE-2026-12-18",
        libelle: "Contrepass RESET 467000",
      },
    ],
    { compteGeneral: true }
  );
  assert.equal(r.groupes.length, 1);
  assert.equal(r.groupes[0].code, "a");
  assert.equal(r.ecartes.length, 0);
});

test("sur un compte général, 1 000 USD ne se lettre pas avec 1 000 CDF", () => {
  const r = proposerLettrageAuto(
    [
      { ligneId: "cdf", date: "2026-12-01", debit: 1000, credit: 0, devise: "CDF" },
      { ligneId: "usd", date: "2026-12-02", debit: 0, credit: 1000, devise: "USD" },
    ],
    { compteGeneral: true }
  );
  assert.equal(r.groupes.length, 0);
});

test("la sélection manuelle montre l’écart sans le convertir", () => {
  const g = analyserSelectionLettrage(
    [
      { ligneId: "d", date: "2026-12-01", debit: 50, credit: 0, devise: "USD" },
      { ligneId: "c", date: "2026-12-02", debit: 0, credit: 49.7, devise: "USD" },
    ],
    ["d", "c"],
    1
  );
  assert.equal(g.length, 1);
  assert.equal(g[0].devise, "USD");
  assert.equal(g[0].ecart, 0.3);
  assert.equal(g[0].ecritureEcart?.sens, "charge");
});

test("la date d’écart reste dans l’exercice ouvert", () => {
  assert.equal(
    dateEcartDansExercice(["2026-12-18", "2026-12-20"], "2026-01-01", "2026-12-31"),
    "2026-12-20"
  );
  assert.equal(
    dateEcartDansExercice(["2025-12-31"], "2026-01-01", "2026-12-31"),
    "2026-01-01"
  );
  assert.equal(
    dateEcartDansExercice(["2027-01-02"], "2026-01-01", "2026-12-31"),
    "2026-12-31"
  );
});
