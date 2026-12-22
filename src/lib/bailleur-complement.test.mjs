import test from "node:test";
import assert from "node:assert/strict";
import {
  complementDernierBailleur,
  formatPourcentage,
  pourcentageDuTotal,
  totalRessourceProjet,
} from "./bailleur-complement-regles.ts";

const lignes = [
  {
    id: "r1",
    actif: true,
    axe_projet_id: "p1",
    type_ligne: "ressource",
    compte_prefixe: "462",
    montant_previsionnel_usd: 3000,
    montant_previsionnel: 1000,
  },
  {
    id: "r2",
    actif: true,
    axe_projet_id: "p1",
    type_ligne: "ressource",
    compte_prefixe: "162",
    montant_previsionnel_usd: 2000,
    montant_previsionnel: 0,
  },
  {
    id: "d1",
    actif: true,
    axe_projet_id: "p1",
    type_ligne: "depense",
    compte_prefixe: "601",
    montant_previsionnel_usd: 9000,
    montant_previsionnel: 9000,
  },
  {
    id: "r3",
    actif: false,
    axe_projet_id: "p1",
    type_ligne: "ressource",
    compte_prefixe: "707",
    montant_previsionnel_usd: 400,
    montant_previsionnel: 400,
  },
  {
    id: "r4",
    actif: true,
    axe_projet_id: "p2",
    type_ligne: "ressource",
    compte_prefixe: "462",
    montant_previsionnel_usd: 800,
    montant_previsionnel: 800,
  },
];

test("le total Ressource ignore dépenses, lignes inactives et autre projet", () => {
  assert.equal(totalRessourceProjet(lignes, "p1", "USD"), 5000);
  assert.equal(totalRessourceProjet(lignes, "p1", "CDF"), 1000);
});

test("la ligne en cours de modification remplace son ancien montant", () => {
  assert.equal(
    totalRessourceProjet(lignes, "p1", "USD", {
      id: "r1",
      montantUsd: 3500,
      montantCdf: 1000,
    }),
    5500
  );
});

test("4 500 USD sur 5 000 laisse 500 USD au dernier bailleur, 90 % et 10 %", () => {
  const c = complementDernierBailleur({
    nombreBailleurs: 2,
    totalRessource: 5000,
    montantsSaufDernier: [4500],
  });
  assert.equal(c.statut, "complete");
  if (c.statut !== "complete") return;
  assert.equal(c.montantDernier, 500);
  assert.equal(pourcentageDuTotal(4500, 5000), 90);
  assert.equal(c.pourcentageDernier, 10);
  assert.equal(formatPourcentage(90), "90,00 %");
  assert.equal(formatPourcentage(10), "10,00 %");
});

test("avec trois bailleurs, seul le dernier reçoit le reste", () => {
  const c = complementDernierBailleur({
    nombreBailleurs: 3,
    totalRessource: 5000,
    montantsSaufDernier: [2000, 1500],
  });
  assert.equal(c.statut, "complete");
  if (c.statut !== "complete") return;
  assert.equal(c.sommeSaisie, 3500);
  assert.equal(c.montantDernier, 1500);
});

test("un total Ressource à 0 ne complète pas et n’invente pas de pourcentage", () => {
  const c = complementDernierBailleur({
    nombreBailleurs: 2,
    totalRessource: 0,
    montantsSaufDernier: [4500],
  });
  assert.deepEqual(c, { statut: "total_nul", total: 0 });
  assert.equal(pourcentageDuTotal(4500, 0), null);
});

test("une somme au-dessus du total ne donne pas un dernier montant négatif", () => {
  const c = complementDernierBailleur({
    nombreBailleurs: 3,
    totalRessource: 5000,
    montantsSaufDernier: [3000, 2500],
  });
  assert.equal(c.statut, "depasse");
  if (c.statut !== "depasse") return;
  assert.equal(c.ecart, 500);
  assert.equal("montantDernier" in c, false);
});

test("un seul bailleur ne reçoit pas de reste automatique", () => {
  assert.equal(
    complementDernierBailleur({
      nombreBailleurs: 1,
      totalRessource: 5000,
      montantsSaufDernier: [],
    }).statut,
    "pas_plusieurs"
  );
});
