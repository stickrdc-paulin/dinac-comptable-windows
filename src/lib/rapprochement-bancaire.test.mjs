import test from "node:test";
import assert from "node:assert/strict";
import { proposerRapprochementBancaire } from "./rapprochement-bancaire.ts";

test("un relevé créditeur se rapproche d’un débit banque de même montant", () => {
  const props = proposerRapprochementBancaire(
    [{ id: "r1", date: "2026-12-19", libelle: "Virement", montant: 1000 }],
    [
      {
        id: "l1",
        date: "2026-12-19",
        libelle: "Fonds reçus",
        debit: 1000,
        credit: 0,
        devise: "USD",
      },
    ]
  );
  assert.equal(props.length, 1);
  assert.equal(props[0].ligneId, "l1");
  assert.equal(props[0].devise, "USD");
});

test("un écart de date de plus de trois jours n’est pas proposé", () => {
  const props = proposerRapprochementBancaire(
    [{ id: "r1", date: "2026-12-01", libelle: "Frais", montant: -1500 }],
    [
      {
        id: "l1",
        date: "2026-12-10",
        libelle: "Frais",
        debit: 0,
        credit: 1500,
        devise: "CDF",
      },
    ]
  );
  assert.equal(props.length, 0);
});

test("une ligne déjà pointée n’est plus proposée", () => {
  const props = proposerRapprochementBancaire(
    [{ id: "r1", date: "2026-12-19", libelle: "Virement", montant: 1000 }],
    [
      {
        id: "l1",
        date: "2026-12-19",
        libelle: "Fonds reçus",
        debit: 1000,
        credit: 0,
        pointe: true,
      },
    ]
  );
  assert.equal(props.length, 0);
});
