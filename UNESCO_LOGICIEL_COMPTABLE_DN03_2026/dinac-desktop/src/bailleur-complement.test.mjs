import test from "node:test";
import assert from "node:assert/strict";
import {
  htmlPartDesBailleurs,
  preparerEnvoiParts,
} from "./bailleur-complement.ts";

const projets = [{ id: "p1", code: "PRJ-PANNEAUX-2026", libelle: "Panneaux" }];
const bailleurs = [
  { id: "u", code: "BAIL-UNESCO", libelle: "UNESCO" },
  { id: "d", code: "BAIL-DINAC", libelle: "DINAC" },
];
const liens = [
  { axe_projet_id: "p1", axe_bailleur_id: "u" },
  { axe_projet_id: "p1", axe_bailleur_id: "d" },
];
const lignes = [
  {
    id: "l1",
    actif: true,
    axe_projet_id: "p1",
    type_ligne: "ressource",
    compte_prefixe: "701",
    montant_previsionnel_usd: 1000,
    montant_previsionnel: 0,
  },
];

test("panneau Part des bailleurs, même vocabulaire que le web", () => {
  const html = htmlPartDesBailleurs({
    canWrite: true,
    online: true,
    projets,
    bailleurs,
    liens,
    lignes,
    parts: [],
    projetId: "p1",
    saisie: { "BAIL-DINAC:USD": "400,00", "d:USD": "400,00" },
    message: "",
    erreur: "",
  });
  assert.match(html, /Part des bailleurs/);
  assert.match(html, /dernier bailleur/);
  assert.match(html, /USD et CDF restent séparés, sans conversion/);
  assert.match(html, /BAIL-UNESCO/);
  assert.match(html, /BAIL-DINAC/);
  assert.match(html, /total Ressource/);
});

test("seul le dernier bailleur par code reçoit le reste", () => {
  const prep = preparerEnvoiParts({
    bailleurs,
    liens,
    lignes,
    parts: [],
    projetId: "p1",
    saisie: { "d:USD": "400,00" },
    devise: "USD",
  });
  assert.equal(prep.pret, true);
  assert.equal(prep.complet, true);
  const unesco = prep.parts.find((p) => p.bailleurId === "u");
  const dinac = prep.parts.find((p) => p.bailleurId === "d");
  assert.equal(dinac?.montantUsd, 400);
  assert.equal(unesco?.montantUsd, 600);
  assert.equal(unesco?.montantCdf, 0);
});
