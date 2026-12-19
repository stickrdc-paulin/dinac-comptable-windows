import test from "node:test";
import assert from "node:assert/strict";
import {
  afficherBadgeContrepassation,
  estEcritureContrepassation,
  formatDateListe,
  listeMixteDevises,
  listeUsdSeul,
  prochainTriListe,
  totauxListeDepuisRow,
  TRI_LISTE_DEFAUT,
  trierEcrituresListe,
} from "./ecritures-liste.ts";

test("date liste JJ/MM/AAAA", () => {
  assert.equal(formatDateListe("2026-12-19"), "19/12/2026");
  assert.equal(formatDateListe("2026-01-01T00:00:00"), "01/01/2026");
});

test("contrepassation visible via libellé ou pièce", () => {
  assert.equal(
    estEcritureContrepassation(
      "Contrepassation quote-part 702 orpheline",
      "CP-N702-ORPHELINE-2026-12-19"
    ),
    true
  );
  assert.equal(
    estEcritureContrepassation("Annulation AC n°2 pièce 88", "CP-88-BRIQUE"),
    true
  );
  assert.equal(
    estEcritureContrepassation("achat brique", "88"),
    false
  );
  assert.equal(
    estEcritureContrepassation("dépôt USD", "008-CP"),
    true
  );
  assert.equal(
    afficherBadgeContrepassation(
      "Contrepassation quote-part 702 orpheline",
      "CP-N702"
    ),
    false
  );
  assert.equal(afficherBadgeContrepassation("dépôt USD", "008-CP"), true);
});

test("pièce mixte : CDF et USD séparés, jamais additionnés", () => {
  const t = totauxListeDepuisRow({
    debit_cdf: "460000000",
    credit_cdf: "0",
    debit_usd: "0",
    credit_usd: "200000",
    total_debit: "460200000",
    total_credit: "200000",
    devise: "CDF",
  });
  assert.equal(t.debitCdf, 460000000);
  assert.equal(t.creditUsd, 200000);
  assert.equal(listeMixteDevises(t), true);
  assert.equal(listeUsdSeul(t), false);
});

test("pièce USD seule", () => {
  const t = totauxListeDepuisRow({
    debit_cdf: "0",
    credit_cdf: "0",
    debit_usd: "200000",
    credit_usd: "200000",
  });
  assert.equal(listeUsdSeul(t), true);
  assert.equal(listeMixteDevises(t), false);
});

const PIECE_STICK = {
  id: "ve-1",
  numero: 1,
  date_ecriture: "2026-12-19",
  cree_le: "2026-12-19T18:08:48.770Z",
  piece: "290888",
  libelle: "fonds du gouvenrenment pour les toilettes publiques",
  journal: "VE",
  saisi_par: "stickrdc",
  axe_projet: "PRJ-DN03",
  debit_cdf: "0",
  credit_cdf: "0",
  debit_usd: "1000",
  credit_usd: "1000",
};

const OD_24 = {
  id: "od-24",
  numero: 24,
  date_ecriture: "2026-12-19",
  cree_le: "2026-12-19T09:29:14.853Z",
  piece: "CP-N702-ORPHELINE-2026-12-19",
  libelle: "Contrepassation quote-part 702 orpheline",
  journal: "OD",
  saisi_par: "admin",
  axe_projet: "PRJ-DN03",
  debit_cdf: "115000000",
  credit_cdf: "115000000",
  debit_usd: "0",
  credit_usd: "0",
};

const OD_23 = {
  id: "od-23",
  numero: 23,
  date_ecriture: "2026-12-19",
  cree_le: "2026-12-18T22:23:11.394Z",
  piece: "CP-88-BRIQUE-2026-12-19",
  libelle: "Annulation AC n°2 pièce 88",
  journal: "OD",
  saisi_par: "admin",
  axe_projet: "PRJ-DN03",
  debit_cdf: "115000000",
  credit_cdf: "115000000",
  debit_usd: "0",
  credit_usd: "0",
};

test("tri défaut : date puis saisie la plus récente, pièce 20:08 avant OD du jour", () => {
  const triees = trierEcrituresListe([OD_24, OD_23, PIECE_STICK], TRI_LISTE_DEFAUT);
  assert.deepEqual(
    triees.map((e) => e.id),
    ["ve-1", "od-24", "od-23"]
  );
});

test("tri Débit : CDF puis USD, sans comparer 1 000 USD à 2 300 CDF", () => {
  const cdf = {
    ...OD_24,
    id: "cdf-2300",
    debit_cdf: "2300",
    credit_cdf: "2300",
    debit_usd: "0",
    credit_usd: "0",
  };
  const usd = {
    ...PIECE_STICK,
    id: "usd-1000",
    debit_usd: "1000",
    credit_usd: "1000",
  };
  const asc = trierEcrituresListe([usd, cdf], { cle: "debit", sens: "asc" });
  assert.deepEqual(
    asc.map((e) => e.id),
    ["cdf-2300", "usd-1000"]
  );
  const desc = trierEcrituresListe([usd, cdf], { cle: "debit", sens: "desc" });
  assert.deepEqual(
    desc.map((e) => e.id),
    ["usd-1000", "cdf-2300"]
  );
});

test("clic Date inverse l’ordre ; clic Journal change de colonne", () => {
  const inverse = prochainTriListe(TRI_LISTE_DEFAUT, "date");
  assert.deepEqual(inverse, { cle: "date", sens: "asc" });
  const parJournal = prochainTriListe(TRI_LISTE_DEFAUT, "journal");
  assert.deepEqual(parJournal, { cle: "journal", sens: "asc" });
  const journalInverse = prochainTriListe(parJournal, "journal");
  assert.deepEqual(journalInverse, { cle: "journal", sens: "desc" });
  const parNumero = prochainTriListe(parJournal, "numero");
  assert.deepEqual(parNumero, { cle: "numero", sens: "desc" });
});
