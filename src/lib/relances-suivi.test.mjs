import test from "node:test";
import assert from "node:assert/strict";
import {
  controleReglement,
  libelleGeste,
  lienSaisiePrefill,
  proposerGesteSuivi,
  proposerLigneDepense,
  refusMontantAuDelaSolde,
} from "./relances-suivi.ts";
import { texteRelanceEcheance } from "./relances-tiers.ts";
import { formatMontantDevise, montantChampSaisie, nombreMontantSaisi } from "./currency.ts";

test("une ligne en retard sans relance propose Relancer", () => {
  assert.equal(
    proposerGesteSuivi({
      suiviLibelle: "En retard",
      jours: 12,
      relanceFinalisee: false,
      peutRegler: true,
      reglementBloque: false,
    }),
    "relancer"
  );
});

test("après relance finalisée, le geste suivant est Régler si les fonds passent", () => {
  assert.equal(
    proposerGesteSuivi({
      suiviLibelle: "En retard",
      jours: 12,
      relanceFinalisee: true,
      peutRegler: true,
      reglementBloque: false,
    }),
    "regler"
  );
  assert.equal(libelleGeste("regler"), "Régler");
});

test("un règlement bloqué ne propose pas Régler", () => {
  assert.equal(
    proposerGesteSuivi({
      suiviLibelle: "En retard",
      jours: 12,
      relanceFinalisee: true,
      peutRegler: true,
      reglementBloque: true,
    }),
    "finaliser"
  );
});

test("un achat sans date propose de préciser l’échéance", () => {
  assert.equal(
    proposerGesteSuivi({
      suiviLibelle: "Échéance à préciser",
      jours: 0,
      relanceFinalisee: false,
      peutRegler: false,
      reglementBloque: false,
    }),
    "preciser"
  );
});

test("le montant ne peut pas dépasser le solde ouvert", () => {
  const refus = refusMontantAuDelaSolde(120, 100, "USD");
  assert.match(refus || "", /dépasse le solde ouvert/);
  assert.match(refus || "", /USD/);
  assert.equal(refusMontantAuDelaSolde(100, 100, "CDF"), null);
});

test("un règlement sans fonds de trésorerie est refusé", () => {
  const controle = controleReglement({
    montant: 50,
    soldeOuvert: 80,
    devise: "USD",
    tresorerieDisponible: 10,
    projetDisponible: 1000,
    consommeFondsProjet: false,
  });
  assert.equal(controle.ok, false);
  if (!controle.ok) {
    assert.match(controle.erreur, /Fonds insuffisants/);
    assert.match(controle.erreur, /USD/);
  }
});

test("un paiement fournisseur reste bloqué tant que les fonds projet de la devise manquent", () => {
  const controle = controleReglement({
    montant: 50,
    soldeOuvert: 80,
    devise: "CDF",
    tresorerieDisponible: 200,
    projetDisponible: 0,
    consommeFondsProjet: true,
  });
  assert.equal(controle.ok, false);
  if (!controle.ok) assert.match(controle.erreur, /Fonds projet insuffisants/);
});

test("une pièce qui consommerait le projet sans disponible est refusée", () => {
  const controle = controleReglement({
    montant: 50,
    soldeOuvert: 80,
    devise: "CDF",
    tresorerieDisponible: 200,
    projetDisponible: 10,
    consommeFondsProjet: true,
  });
  assert.equal(controle.ok, false);
  if (!controle.ok) assert.match(controle.erreur, /Fonds projet insuffisants/);
});

test("la ligne d’origine est reprise, sinon une dépense du projet", () => {
  const lignes = [
    {
      id: "ach",
      code: "ACH",
      libelle: "Achats",
      compte_prefixe: "601",
      axe_projet_id: "p1",
      type_ligne: "depense",
    },
    {
      id: "rh",
      code: "RH",
      libelle: "Salaires",
      compte_prefixe: "641",
      axe_projet_id: "p1",
      type_ligne: "depense",
    },
    {
      id: "res",
      code: "701",
      libelle: "Ressources",
      compte_prefixe: "701",
      axe_projet_id: "p1",
      type_ligne: "ressource",
    },
  ];
  assert.equal(
    proposerLigneDepense({
      ligneOrigineId: "rh",
      projetId: "p1",
      prefixeCharge: "601000",
      lignes,
    })?.id,
    "rh"
  );
  assert.equal(
    proposerLigneDepense({
      projetId: "p1",
      prefixeCharge: "601000",
      lignes,
    })?.id,
    "ach"
  );
});

test("le lien de saisie préremplit tiers, montant, devise, projet et ligne", () => {
  const href = lienSaisiePrefill({
    porte: "SORTIE",
    tiersId: "t1",
    montant: "250.00",
    devise: "USD",
    libelle: "Règlement — Fournisseur",
    date: "2026-12-21",
    projetId: "p1",
    budgetLigneId: "b1",
    compteId: "c401",
    nomOccasionnel: "Fournisseur",
    plafond: "250.00",
    jours: 4,
  });
  assert.match(href, /porte=SORTIE/);
  assert.match(href, /tiersId=t1/);
  assert.match(href, /montant=250.00/);
  assert.match(href, /devise=USD/);
  assert.match(href, /projetId=p1/);
  assert.match(href, /budgetLigneId=b1/);
  assert.match(href, /compteId=c401/);
  assert.match(href, /depuis=relance/);
});

test("un montant de saisie s’affiche 50,00 avec la devise", () => {
  assert.equal(montantChampSaisie(50), "50,00");
  assert.equal(montantChampSaisie("50.00"), "50,00");
  assert.equal(nombreMontantSaisi("50,00"), 50);
  assert.equal(formatMontantDevise(nombreMontantSaisi("50,00"), "CDF"), "50,00 CDF");
});

test("le texte de relance d’échéance garde la devise et n’écrit rien", () => {
  const texte = texteRelanceEcheance({
    tiers: "F001 — Demo",
    libelle: "Achat fournitures",
    devise: "USD",
    montant: 50,
    dateEcheance: "2026-12-20",
    jours: 1,
    aujourdhui: "2026-12-21",
    projet: "PRJ-DN03",
    ligne: "FOURN",
  });
  assert.match(texte, /50\.00 USD/);
  assert.match(texte, /Jours de retard : 1/);
  assert.match(texte, /n’écrit aucune pièce/);
});
