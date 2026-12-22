import test from "node:test";
import assert from "node:assert/strict";
import { relanceAPreparer, soldesRelance, texteRelance } from "./relances-tiers.ts";

test("un solde ouvert CDF reste en CDF, un solde USD reste en USD", () => {
  const soldes = soldesRelance(
    [
      {
        tiersId: "a",
        date: "2026-11-01",
        debit: 1000,
        credit: 0,
        devise: "CDF",
      },
      {
        tiersId: "a",
        date: "2026-11-02",
        debit: 50,
        credit: 0,
        devise: "USD",
      },
    ],
    "2026-12-20"
  );
  assert.equal(soldes.length, 2);
  const cdf = soldes.find((s) => s.devise === "CDF");
  const usd = soldes.find((s) => s.devise === "USD");
  assert.equal(cdf?.solde, 1000);
  assert.equal(usd?.solde, 50);
  assert.equal(cdf?.jours, 49);
});

test("un mouvement déjà lettré n’entre pas dans la relance", () => {
  const soldes = soldesRelance(
    [
      {
        tiersId: "a",
        date: "2026-12-01",
        debit: 100,
        credit: 0,
        devise: "CDF",
        lettrage: "A",
      },
      {
        tiersId: "a",
        date: "2026-12-01",
        debit: 0,
        credit: 40,
        devise: "CDF",
      },
    ],
    "2026-12-20"
  );
  assert.equal(soldes.length, 1);
  assert.equal(soldes[0].solde, -40);
});

test("le texte de relance garde la devise et n’écrit rien", () => {
  const texte = texteRelance({
    code: "F001",
    nom: "Fournisseur Demo",
    devise: "CDF",
    solde: 150,
    plusAncienne: "2026-11-20",
    jours: 30,
    aujourdhui: "2026-12-20",
  });
  assert.match(texte, /150\.00 CDF débiteur/);
  assert.match(texte, /n’envoie rien/);
  assert.match(texte, /ne ferme pas la dette/);
  assert.match(texte, /USD et CDF restent séparés/);
});

test("un solde créditeur garde le mot créditeur", () => {
  const texte = texteRelance({
    code: "C001",
    nom: "Client Demo",
    devise: "USD",
    solde: -20,
    plusAncienne: "2026-12-01",
    jours: 19,
    aujourdhui: "2026-12-20",
  });
  assert.match(texte, /20\.00 USD créditeur/);
  assert.equal(texte.includes("CDF débiteur"), false);
});

test("à partir de 30 jours, la relance est à préparer", () => {
  assert.equal(relanceAPreparer(29), false);
  assert.equal(relanceAPreparer(30), true);
});

test("un solde nul n’est pas relancé", () => {
  const soldes = soldesRelance(
    [
      { tiersId: "a", date: "2026-12-01", debit: 100, credit: 0, devise: "CDF" },
      { tiersId: "a", date: "2026-12-02", debit: 0, credit: 100, devise: "CDF" },
    ],
    "2026-12-20"
  );
  assert.equal(soldes.length, 0);
});
