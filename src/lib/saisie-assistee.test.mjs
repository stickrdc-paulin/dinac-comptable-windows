import test from "node:test";
import assert from "node:assert/strict";
import {
  dateDuJourLubumbashi,
  dateIsoValide,
  datesAbonnementDues,
  devisePropositionReleve,
  deviseReleveEnregistree,
  equilibreNatif,
  journalInterneDepuisSaisie,
  lignesDepuisReleve,
  lignesValides,
  parserLotCsv,
  prochaineDateAbonnement,
  justificatifBrouillard,
  lignesExtourne,
  motifJustificatifRequis,
  memeMontantsPiece,
} from "./saisie-assistee.ts";

test("les codes affichés ET ST OI redeviennent les journaux internes", () => {
  assert.equal(journalInterneDepuisSaisie("ET"), "VE");
  assert.equal(journalInterneDepuisSaisie("ST"), "AC");
  assert.equal(journalInterneDepuisSaisie("OI"), "TR");
  assert.equal(journalInterneDepuisSaisie("OD"), "OD");
});

test("une pièce équilibre chaque devise sans conversion", () => {
  const ok = equilibreNatif([
    { compteId: "bq", debit: 1000, credit: 0, devise: "USD" },
    { compteId: "fd", debit: 0, credit: 1000, devise: "USD" },
    { compteId: "ca", debit: 500, credit: 0, devise: "CDF" },
    { compteId: "ch", debit: 0, credit: 500, devise: "CDF" },
  ]);
  assert.equal(ok.ok, true);
  const mixte = lignesValides([
    { compteId: "bq", debit: 10, credit: 0, devise: "USD" },
    { compteId: "ca", debit: 0, credit: 10, devise: "CDF" },
  ]);
  assert.match(mixte || "", /chaque devise/);
});

test("un abonnement mensuel avance au mois suivant, même en fin de mois", () => {
  assert.equal(prochaineDateAbonnement("2026-01-31", "mensuel"), "2026-02-28");
  assert.deepEqual(
    datesAbonnementDues({
      dateProchaine: "2026-10-20",
      periodicite: "mensuel",
      aujourdhui: "2026-12-20",
    }),
    ["2026-10-20", "2026-11-20", "2026-12-20"]
  );
});

test("le lot regroupe les lignes d’une même pièce", () => {
  const comptes = new Map([
    ["521000", "bq"],
    ["462000", "fd"],
  ]);
  const lu = parserLotCsv(
    [
      "date;journal;piece;libelle;compte;debit;credit;devise",
      "2026-12-20;ET;P1;Fonds reçus;521000;1000;0;USD",
      "2026-12-20;ET;P1;Fonds reçus;462000;0;1000;USD",
    ].join("\n"),
    comptes
  );
  assert.equal(lu.erreurs.length, 0);
  assert.equal(lu.pieces.length, 1);
  assert.equal(lu.pieces[0].journalCode, "VE");
  const reel = parserLotCsv(
    [
      "date;journal;piece;libelle;compte;debit;credit;devise",
      "2026-12-20;BQ;P2;Fonds reçus;521000;1000;0;USD",
      "2026-12-20;BQ;P2;Fonds reçus;462000;0;1000;USD",
    ].join("\n"),
    comptes
  );
  assert.equal(reel.pieces[0].journalCode, "BQ");
  assert.equal(lu.pieces[0].lignes.length, 2);
});

test("la date du jour suit le calendrier de Lubumbashi", () => {
  assert.equal(dateIsoValide("2026-12-20"), true);
  assert.equal(dateIsoValide(""), false);
  assert.match(dateDuJourLubumbashi(new Date("2026-12-19T23:30:00Z")), /^2026-12-20$/);
});

test("un relevé positif entre en banque, un relevé négatif sort", () => {
  const entree = lignesDepuisReleve({
    montant: 250,
    devise: "CDF",
    compteBanqueId: "bq",
    compteContrepartieId: "fd",
    libelle: "Virement reçu",
  });
  assert.equal(entree[0].debit, 250);
  assert.equal(entree[1].credit, 250);
  const sortie = lignesDepuisReleve({
    montant: -80,
    devise: "USD",
    compteBanqueId: "bq",
    compteContrepartieId: "ch",
    libelle: "Paiement",
  });
  assert.equal(sortie[0].credit, 80);
  assert.equal(sortie[0].devise, "USD");
  assert.equal(sortie[1].debit, 80);
});

test("le justificatif du brouillard montre la pièce jointe ou le motif", () => {
  assert.equal(justificatifBrouillard("facture.pdf", "Saisie assistée"), "facture.pdf");
  assert.equal(justificatifBrouillard("", "Saisie assistée"), "Saisie assistée");
  assert.match(motifJustificatifRequis({}) || "", /Joindre la pièce/);
  assert.equal(motifJustificatifRequis({ motifAbsence: "Ticket perdu" }), null);
  assert.equal(
    motifJustificatifRequis({ pieceJointeNom: "a.pdf", pieceJointeBase64: "YQ==" }),
    null
  );
});

test("l’extourne inverse débit et crédit sans changer la devise", () => {
  const inverse = lignesExtourne([
    { compteId: "bq", debit: 20, credit: 0, devise: "USD", tiersId: "f001" },
    { compteId: "fd", debit: 0, credit: 20, devise: "USD" },
  ]);
  assert.equal(inverse[0].credit, 20);
  assert.equal(inverse[0].debit, 0);
  assert.equal(inverse[0].devise, "USD");
  assert.equal(inverse[0].tiersId, "f001");
  assert.equal(inverse[1].debit, 20);
  assert.equal(
    memeMontantsPiece(
      [
        { compteId: "bq", debit: 20, credit: 0, devise: "USD" },
        { compteId: "fd", debit: 0, credit: 20, devise: "USD" },
      ],
      inverse
    ),
    true
  );
});

test("la proposition depuis le relevé reprend la devise enregistrée", () => {
  assert.equal(deviseReleveEnregistree("usd"), "USD");
  assert.equal(deviseReleveEnregistree(""), null);
  assert.equal(devisePropositionReleve("USD", "CDF"), "USD");
  assert.equal(devisePropositionReleve(null, "USD"), "USD");
  assert.equal(devisePropositionReleve("", "CDF"), "CDF");
});
