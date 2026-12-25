import test from "node:test";
import assert from "node:assert/strict";
import {
  comptePasseFiltreListe,
  lettrableCompte,
  natureCompte,
  reportCompte,
  trouverCompteAtteindre,
  typeListeCompte,
  compteVoisinFiche,
} from "./plan-compte.ts";

test("nature SYCEBNL : banque, caisse, fournisseur, client", () => {
  assert.equal(natureCompte("521000", 5, "actif"), "Banque");
  assert.equal(natureCompte("5710000", 5, "actif"), "Caisse");
  assert.equal(natureCompte("401000", 4, "passif"), "Fournisseur");
  assert.equal(natureCompte("411000", 4, "actif"), "Client");
  assert.equal(natureCompte("601000", 6, "charge"), "Charge");
});

test("report classes 1 à 5, lettrable classe 4", () => {
  assert.equal(reportCompte(1), "Oui");
  assert.equal(reportCompte(6), "Non");
  assert.equal(lettrableCompte(4), "Oui");
  assert.equal(lettrableCompte(5), "Non");
});

test("liste Sage : Détail ou Total, actifs ou sommeil", () => {
  assert.equal(typeListeCompte(true), "Détail");
  assert.equal(typeListeCompte(false), "Total");
  assert.equal(comptePasseFiltreListe(true, "actifs"), true);
  assert.equal(comptePasseFiltreListe(false, "actifs"), false);
  assert.equal(comptePasseFiltreListe(false, "sommeil"), true);
  assert.equal(comptePasseFiltreListe(false, "tous"), true);
});

test("atteindre un compte par numéro exact ou début", () => {
  const comptes = [{ numero: "401000" }, { numero: "521000" }];
  assert.equal(trouverCompteAtteindre(comptes, "521000")?.numero, "521000");
  assert.equal(trouverCompteAtteindre(comptes, "52")?.numero, "521000");
  assert.equal(trouverCompteAtteindre(comptes, "999"), null);
});

test("atteindre un compte par son nom officiel", () => {
  const comptes = [
    { numero: "401000", libelle: "Fournisseurs, dettes en compte" },
    { numero: "521000", libelle: "Banques locales" },
  ];
  assert.equal(trouverCompteAtteindre(comptes, "Banques locales")?.numero, "521000");
  assert.equal(
    trouverCompteAtteindre(comptes, "Banques locales — 521000")?.numero,
    "521000"
  );
  assert.equal(trouverCompteAtteindre(comptes, "banques")?.numero, "521000");
});

test("fiche Sage : compte précédent et suivant", () => {
  const comptes = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.equal(compteVoisinFiche(comptes, "b", "precedent")?.id, "a");
  assert.equal(compteVoisinFiche(comptes, "b", "suivant")?.id, "c");
  assert.equal(compteVoisinFiche(comptes, "a", "precedent"), null);
  assert.equal(compteVoisinFiche(comptes, "c", "suivant"), null);
});
