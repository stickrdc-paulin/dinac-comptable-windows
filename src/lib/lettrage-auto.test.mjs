import test from "node:test";
import assert from "node:assert/strict";
import {
  analyserSelectionLettrage,
  proposerLettrageAuto,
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
