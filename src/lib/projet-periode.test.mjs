import test from "node:test";
import assert from "node:assert/strict";
import {
  messageDatesProjet,
  phaseCouranteProjet,
  refusEcriturePeriodeProjet,
  refusProrogation,
} from "./projet-periode.ts";

const projet = {
  code: "PRJ-DN03",
  dateOuverture: "2026-01-01",
  dateDebutPreparation: "2026-01-15",
  dateDebutExecution: "2026-03-01",
  dateFin: "2026-12-31",
  clos: false,
};

test("dates : préparation au plus tôt à l’ouverture, fin après exécution", () => {
  assert.equal(messageDatesProjet(projet), null);
  assert.equal(
    messageDatesProjet({ ...projet, dateDebutPreparation: "2025-12-01" }),
    "PREPARATION_AVANT_OUVERTURE:PRJ-DN03"
  );
  assert.equal(
    messageDatesProjet({ ...projet, dateFin: "2026-02-01" }),
    "FIN_AVANT_EXECUTION:PRJ-DN03"
  );
});

test("avant préparation : fonds reçus permis dès l’ouverture", () => {
  assert.equal(
    refusEcriturePeriodeProjet({
      projet,
      dateEcriture: "2026-01-05",
      nature: "ressource",
      aujourdhui: "2026-01-05",
    }),
    null
  );
  assert.equal(
    refusEcriturePeriodeProjet({
      projet,
      dateEcriture: "2026-01-05",
      nature: "depense",
      phaseLigne: "preparation",
      aujourdhui: "2026-01-05",
    }),
    "DEPENSE_AVANT_PREPARATION:PRJ-DN03:2026-01-15"
  );
});

test("avant exécution : fonds reçus permis, dépense d’exécution refusée", () => {
  assert.equal(
    refusEcriturePeriodeProjet({
      projet,
      dateEcriture: "2026-02-10",
      nature: "ressource",
      aujourdhui: "2026-02-10",
    }),
    null
  );
  assert.equal(
    refusEcriturePeriodeProjet({
      projet,
      dateEcriture: "2026-02-10",
      nature: "depense",
      phaseLigne: "preparation",
      aujourdhui: "2026-02-10",
    }),
    null
  );
  assert.equal(
    refusEcriturePeriodeProjet({
      projet,
      dateEcriture: "2026-02-10",
      nature: "depense",
      phaseLigne: "execution",
      aujourdhui: "2026-02-10",
    }),
    "DEPENSE_EXECUTION_AVANT_DEBUT:PRJ-DN03:2026-03-01"
  );
});

test("à partir de l’exécution, dépense d’exécution permise dans la période", () => {
  assert.equal(
    refusEcriturePeriodeProjet({
      projet,
      dateEcriture: "2026-03-01",
      nature: "depense",
      phaseLigne: "execution",
      aujourdhui: "2026-03-01",
    }),
    null
  );
  assert.equal(
    refusEcriturePeriodeProjet({
      projet,
      dateEcriture: "2026-03-01",
      nature: "depense",
      phaseLigne: "preparation",
      aujourdhui: "2026-03-01",
    }),
    "DEPENSE_PREPARATION_APRES_EXECUTION:PRJ-DN03:2026-03-01"
  );
  assert.equal(
    refusEcriturePeriodeProjet({
      projet,
      dateEcriture: "2027-01-01",
      nature: "ressource",
      aujourdhui: "2026-12-31",
    }),
    "DATE_HORS_PERIODE_PROJET:PRJ-DN03:2026-01-01:2026-12-31"
  );
});

test("prorogation seulement avant ou le jour de la fin, nouvelle fin postérieure", () => {
  assert.equal(
    refusProrogation({
      projet,
      nouvelleDateFin: "2027-03-31",
      motif: "Avenant bailleur",
      aujourdhui: "2026-12-31",
    }),
    null
  );
  assert.equal(
    refusProrogation({
      projet,
      nouvelleDateFin: "2027-03-31",
      motif: "Avenant bailleur",
      aujourdhui: "2027-01-01",
    }),
    "PROROGATION_APRES_FIN:PRJ-DN03:2026-12-31"
  );
  assert.equal(
    refusProrogation({
      projet,
      nouvelleDateFin: "2026-12-31",
      motif: "Avenant bailleur",
      aujourdhui: "2026-06-01",
    }),
    "PROROGATION_FIN_NON_POSTERIEURE:PRJ-DN03:2026-12-31"
  );
});

test("suivi : phase courante selon le jour", () => {
  assert.equal(
    phaseCouranteProjet({ ...projet, aujourdhui: "2026-01-20" }),
    "Préparation"
  );
  assert.equal(
    phaseCouranteProjet({ ...projet, aujourdhui: "2026-03-01" }),
    "Exécution"
  );
  assert.equal(
    phaseCouranteProjet({ ...projet, clos: true, aujourdhui: "2026-06-01" }),
    "Clos"
  );
});

test("projet clos : écriture refusée, reports d’exercice autorisés", () => {
  assert.equal(
    refusEcriturePeriodeProjet({
      projet: { ...projet, clos: true },
      dateEcriture: "2026-06-01",
      nature: "ressource",
      aujourdhui: "2026-06-01",
    }),
    "PROJET_CLOS:PRJ-DN03"
  );
  assert.equal(
    refusEcriturePeriodeProjet({
      projet: { ...projet, clos: true },
      dateEcriture: "2026-01-01",
      nature: "autre",
      reportsOuReevaluation: true,
    }),
    null
  );
});
