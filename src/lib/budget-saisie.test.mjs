import test from "node:test";
import assert from "node:assert/strict";
import {
  impactCdfPieceSurPrefixe,
  ligneAppartientAuProjet,
  lignesProposeesPourProjet,
  messageAlerteDepassement,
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
