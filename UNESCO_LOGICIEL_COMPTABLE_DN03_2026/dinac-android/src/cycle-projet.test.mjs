import test from "node:test";
import assert from "node:assert/strict";
import {
  exerciceCourantDepuisListe,
  htmlClotureProjet,
  htmlEngagementAvantFonds,
  htmlNouveauProjet,
  htmlPersonnel,
  libellePhaseApp,
  moneyDevApp,
  phraseClotureProjet,
  soldesNatifOf,
  typesTiersSansAgent,
} from "./cycle-projet.ts";
import {
  controlerFondsProjetPourSaisie,
  getSoldesFondsParProjetsLocal,
  messageFondsProjetInsuffisants,
} from "./projet-fonds.ts";

test("nouveau projet porte les quatre dates et les bailleurs", () => {
  const html = htmlNouveauProjet({
    canWrite: true,
    online: true,
    edit: null,
    bailleurs: [
      { id: "u", code: "BAIL-UNESCO", libelle: "UNESCO" },
      { id: "d", code: "BAIL-DINAC", libelle: "DINAC" },
    ],
    bailleurIds: [],
  });
  assert.match(html, /Nouveau projet/);
  assert.match(html, /Date d’ouverture/);
  assert.match(html, /Début de préparation/);
  assert.match(html, /Début d’exécution/);
  assert.match(html, /Date de fin/);
  assert.match(html, /BAIL-UNESCO/);
  assert.match(html, /BAIL-DINAC/);
  assert.match(html, /Enregistrer/);
});

test("engagement avant fonds propose USD puis CDF et Somme décidée", () => {
  const html = htmlEngagementAvantFonds({
    canWrite: true,
    online: true,
    projets: [{ id: "p1", code: "PRJ-PANNEAUX-2026", libelle: "Panneaux", actif: true }],
    autorisations: [],
  });
  assert.match(html, /Engagement avant fonds/);
  assert.match(html, /<option value="USD">USD<\/option>/);
  assert.match(html, /<option value="CDF">CDF<\/option>/);
  assert.ok(html.indexOf("USD") < html.indexOf("CDF"));
  assert.match(html, /Somme décidée/);
  assert.match(html, /Motif/);
  assert.match(html, /0,00 USD|Aucun plafond/);
});

test("lire les soldes de clôture n’exige pas la confirmation", () => {
  const html = htmlClotureProjet({
    canClose: true,
    online: true,
    projets: [{ id: "p1", code: "PRJ-PANNEAUX-2026", libelle: "Panneaux", date_fin: "2026-12-29" }],
    projetId: "p1",
    dateCloture: "2026-12-29",
    etat: null,
  });
  assert.match(html, /Clôture de projet/);
  assert.match(html, /Lire les soldes/);
  assert.match(html, /0,00 USD/);
  assert.match(html, /0,00 CDF/);
  assert.equal(html.includes("Clôturer le projet"), false);
  assert.equal(phraseClotureProjet("PRJ-PANNEAUX-2026"), "clôturer le projet PRJ-PANNEAUX-2026");
});

test("ajouter le personnel, hors auxiliaire", () => {
  const html = htmlPersonnel({
    canWrite: true,
    online: true,
    fiches: [],
    projets: [{ id: "p1", code: "PRJ-PANNEAUX-2026", libelle: "Panneaux" }],
    titre: "Paramètres RH",
  });
  assert.match(html, /Ajouter le personnel/);
  assert.match(html, /Fonction/);
  assert.match(html, /Personnel de l’organisation/);
  assert.deepEqual(typesTiersSansAgent(), ["fournisseur", "client", "prestataire", "autre"]);
  assert.equal(libellePhaseApp("preparation"), "Préparation");
  assert.equal(libellePhaseApp("execution"), "Exécution");
});

test("fonds projet natifs USD puis CDF, zéro avec devise", () => {
  const soldes = getSoldesFondsParProjetsLocal(
    [
      {
        id: "e1",
        axe_projet_id: "p1",
        lignes: [
          { compte_id: "c701", axe_projet_id: "p1", debit: 0, credit: 5000, devise: "USD", taux_cdf: 2300 },
        ],
      },
    ],
    [
      { id: "c701", numero: "701000", classe: 7, actif: true, devise: "USD" },
    ],
    null
  );
  const n = soldesNatifOf(soldes.p1);
  assert.equal(n.recusUsd, 5000);
  assert.equal(n.recusCdf, 0);
  assert.equal(n.disponibleUsd, 5000);
  assert.equal(moneyDevApp(0, "USD"), "0,00 USD");
  assert.equal(moneyDevApp(0, "CDF"), "0,00 CDF");
  assert.equal(moneyDevApp(n.disponibleUsd, "USD").replace(/\s/g, " "), "5 000,00 USD");
});

test("exercice courant : 2026 si 2025 et 2026 sont ouverts", () => {
  const courant = exerciceCourantDepuisListe([
    { id: "e25", code: "2025", date_debut: "2025-01-01", cloture: false },
    { id: "e26", code: "2026", date_debut: "2026-01-01", cloture: false },
  ]);
  assert.equal(courant?.code, "2026");
});

test("saisie refuse une sortie hors fonds natifs de la même devise", () => {
  const comptes = [
    { id: "c701", numero: "701000", classe: 7, actif: true, devise: "USD" },
    { id: "c60c", numero: "601000", classe: 6, actif: true, devise: "CDF" },
    { id: "c60u", numero: "601100", classe: 6, actif: true, devise: "USD" },
  ];
  const recu = [
    {
      id: "e1",
      axe_projet_id: "p1",
      lignes: [
        { compte_id: "c701", axe_projet_id: "p1", debit: 0, credit: 5000, devise: "USD", taux_cdf: 2300 },
      ],
    },
  ];
  const cdf = controlerFondsProjetPourSaisie({
    comptes,
    ecritures: recu,
    exerciceId: null,
    axeProjetId: "p1",
    lignes: [{ compteId: "c60c", debit: 100, credit: 0, devise: "CDF" }],
  });
  assert.equal(cdf.ok, false);
  assert.equal(cdf.detail.devise, "CDF");
  assert.match(messageFondsProjetInsuffisants(cdf.detail), /100\.00 CDF/);
  const usdOk = controlerFondsProjetPourSaisie({
    comptes,
    ecritures: recu,
    exerciceId: null,
    axeProjetId: "p1",
    lignes: [{ compteId: "c60u", debit: 100, credit: 0, devise: "USD" }],
  });
  assert.equal(usdOk.ok, true);
  const usdTrop = controlerFondsProjetPourSaisie({
    comptes,
    ecritures: recu,
    exerciceId: null,
    axeProjetId: "p1",
    lignes: [{ compteId: "c60u", debit: 6000, credit: 0, devise: "USD" }],
  });
  assert.equal(usdTrop.ok, false);
  assert.equal(usdTrop.detail.devise, "USD");
});
