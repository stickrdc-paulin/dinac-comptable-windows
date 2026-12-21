import test from "node:test";
import assert from "node:assert/strict";
import {
  construireEvolution,
  libelleMois,
  tauxUtilisation,
} from "./statistiques-projet-regles.ts";

test("taux d’utilisation : 0 reçus et 0 utilisés → 0 %", () => {
  assert.equal(tauxUtilisation(0, 0), 0);
});

test("taux d’utilisation : utilisés sans reçus → null", () => {
  assert.equal(tauxUtilisation(10, 0), null);
});

test("taux d’utilisation : moitié des reçus → 50 %", () => {
  assert.equal(tauxUtilisation(50, 100), 50);
});

test("libellé mois en français", () => {
  assert.equal(libelleMois("2026-01"), "janv. 2026");
  assert.equal(libelleMois("2026-12"), "déc. 2026");
});

test("évolution cumule USD et CDF séparément", () => {
  const points = construireEvolution([
    {
      periode: "2026-02",
      recusUsd: 100,
      recusCdf: 250000,
      utilisesUsd: 10,
      utilisesCdf: 20000,
    },
    {
      periode: "2026-01",
      recusUsd: 50,
      recusCdf: 100000,
      utilisesUsd: 5,
      utilisesCdf: 5000,
    },
  ]);
  assert.equal(points.length, 2);
  assert.equal(points[0].periode, "2026-01");
  assert.equal(points[0].disponibleUsd, 45);
  assert.equal(points[0].disponibleCdf, 95000);
  assert.equal(points[1].cumuleRecusUsd, 150);
  assert.equal(points[1].cumuleRecusCdf, 350000);
  assert.equal(points[1].cumuleUtilisesUsd, 15);
  assert.equal(points[1].cumuleUtilisesCdf, 25000);
  assert.equal(points[1].cumuleDisponibleUsd, 135);
  assert.equal(points[1].cumuleDisponibleCdf, 325000);
});

test("évolution : reçus négatifs ramenés à 0,00", () => {
  const points = construireEvolution([
    {
      periode: "2026-03",
      recusUsd: -2,
      recusCdf: -100,
      utilisesUsd: 1,
      utilisesCdf: 50,
    },
  ]);
  assert.equal(points[0].recusUsd, 0);
  assert.equal(points[0].recusCdf, 0);
  assert.equal(points[0].disponibleUsd, -1);
  assert.equal(points[0].disponibleCdf, -50);
});
