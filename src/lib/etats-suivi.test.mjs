import test from "node:test";
import assert from "node:assert/strict";
import {
  balanceAgee,
  balanceDesTiers,
  echeancierDesTiers,
  grandLivreDesTiers,
  justificatifDeSolde,
  soldesParProjet,
  compteCollectifExclusif,
  trancheAge,
  rattacherEcheances,
  dateReferenceAge,
} from "./etats-suivi.ts";

const mouvements = [
  {
    tiersId: "a",
    date: "2026-11-01",
    debit: 1000,
    credit: 0,
    devise: "CDF",
    journal: "VE",
    numero: 1,
    libelle: "Facture",
    piece: "F1",
    compte: "411000",
  },
  {
    tiersId: "a",
    date: "2026-11-20",
    debit: 0,
    credit: 400,
    devise: "CDF",
    lettrage: "A",
    journal: "AC",
    numero: 2,
    libelle: "Règlement",
    piece: "R1",
    compte: "411000",
  },
  {
    tiersId: "a",
    date: "2026-10-01",
    debit: 50,
    credit: 0,
    devise: "USD",
    journal: "OD",
    numero: 3,
    libelle: "Note",
    piece: "N1",
    compte: "411000",
  },
];

test("la balance des tiers sépare CDF et USD", () => {
  const balance = balanceDesTiers(mouvements);
  assert.equal(balance.length, 2);
  const cdf = balance.find((l) => l.devise === "CDF");
  const usd = balance.find((l) => l.devise === "USD");
  assert.equal(cdf?.debit, 1000);
  assert.equal(cdf?.credit, 400);
  assert.equal(cdf?.solde, 600);
  assert.equal(usd?.solde, 50);
});

test("la balance âgée ignore les lignes lettrées et range l’âge", () => {
  assert.equal(trancheAge(12), "0-30");
  assert.equal(trancheAge(45), "31-60");
  assert.equal(trancheAge(80), "61-90");
  assert.equal(trancheAge(120), "90+");
  const agee = balanceAgee(mouvements, "2026-12-20");
  const cdf = agee.find((l) => l.devise === "CDF");
  const usd = agee.find((l) => l.devise === "USD");
  assert.equal(cdf?.["31-60"], 1000);
  assert.equal(cdf?.total, 1000);
  assert.equal(usd?.["61-90"], 50);
});

test("l’échéancier ne garde que les mouvements ouverts", () => {
  const lignes = echeancierDesTiers(mouvements, "2026-12-20");
  assert.equal(lignes.length, 2);
  assert.equal(lignes[0].devise, "USD");
  assert.equal(lignes[0].jours, 80);
  assert.equal(lignes[1].soldeLigne, 1000);
});

test("le justificatif suit le solde sans mélanger les devises", () => {
  const lignes = justificatifDeSolde(mouvements);
  const cdf = lignes.filter((l) => l.devise === "CDF");
  const usd = lignes.filter((l) => l.devise === "USD");
  assert.equal(cdf[cdf.length - 1].solde, 600);
  assert.equal(usd[usd.length - 1].solde, 50);
  const livre = grandLivreDesTiers(mouvements);
  assert.equal(livre.length, 2);
});

test("les soldes par projet restent dans leur devise", () => {
  const soldes = soldesParProjet([
    { projetId: "p1", debit: 200, credit: 0, devise: "CDF" },
    { projetId: "p1", debit: 10, credit: 0, devise: "USD" },
    { projetId: "", debit: 0, credit: 30, devise: "CDF" },
  ]);
  assert.equal(soldes.length, 3);
  const sans = soldes.find((s) => s.projetId === "sans-projet" && s.devise === "CDF");
  assert.equal(sans?.solde, -30);
});

test("l’âge part de l’échéance liée, sinon de la date d’écriture", () => {
  const lies = rattacherEcheances(
    [
      {
        tiersId: "f",
        date: "2026-11-20",
        debit: 150,
        credit: 0,
        devise: "CDF",
        journal: "AC",
        numero: 3,
        libelle: "Facture",
        piece: "F1",
        compte: "401000",
        ecritureId: "e1",
      },
    ],
    [{ ecritureId: "e1", dateEcheance: "2026-12-31", regle: false }]
  );
  assert.equal(dateReferenceAge(lies[0]), "2026-12-31");
  const agee = balanceAgee(lies, "2026-12-20");
  assert.equal(agee[0]["0-30"], 150);
  const echeancier = echeancierDesTiers(lies, "2026-12-20");
  assert.equal(echeancier[0].origineAge, "échéance");
  assert.equal(echeancier[0].jours, 0);
});

test("la balance âgée et l’échéancier écartent la remise à zéro de trésorerie", () => {
  const avecReset = [
    ...mouvements,
    {
      tiersId: "a",
      date: "2026-12-18",
      debit: 688999750,
      credit: 0,
      devise: "CDF",
      journal: "OD",
      numero: 16,
      libelle: "Remise à zéro trésorerie 521000 — Banque locale",
      piece: "RESET-TRESORERIE-2026-12-18",
      compte: "467000",
    },
  ];
  const agee = balanceAgee(avecReset, "2026-12-20");
  assert.equal(agee.find((l) => l.tiersId === "a" && l.devise === "CDF")?.total, 1000);
  const lignes = echeancierDesTiers(avecReset, "2026-12-20");
  assert.equal(lignes.some((l) => String(l.piece).includes("RESET-TRESORERIE")), false);
  assert.equal(grandLivreDesTiers(avecReset).some((g) => g.lignes.some((l) => String(l.piece).includes("RESET"))), true);
});

test("une ligne collective sans tiers ne suit qu’un compte exclusif", () => {
  const tiers = [
    { compteId: "c401", actif: true },
    { compteId: "c401b", actif: true },
  ];
  assert.equal(compteCollectifExclusif("c401", tiers), true);
  assert.equal(
    compteCollectifExclusif("c401", [...tiers, { compteId: "c401", actif: true }]),
    false
  );
  assert.equal(compteCollectifExclusif("c401", [{ compteId: "c401", actif: false }]), false);
});
