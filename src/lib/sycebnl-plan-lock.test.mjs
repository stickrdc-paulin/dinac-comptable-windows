/**
 * Verrou du plan SYCEBNL : arbre officiel, sous-comptes, écarts de sens.
 * Run: node --import ./scripts/register-ts-resolve.mjs --test src/lib/sycebnl-plan-lock.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  compteDansArbreOfficiel,
  correspondanceCompteEcarte,
  numeroPourNouvelleSaisie,
  validerCompteArbreOfficiel,
  MESSAGE_COMPTE_HORS_ARBRE,
  compteAutoriseChangeSycebnl,
  compteResultatChangeFinancier,
  nouvelleSaisieAutoriseeSurCompte,
} from "./sycebnl-plan-lock.ts";

const planSeed = JSON.parse(
  fs.readFileSync(
    path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "sql", "plan-smt-projet.json"),
    "utf8"
  )
);

test("un compte officiel et un sous-compte qui le prolonge sont admis", () => {
  assert.equal(compteDansArbreOfficiel("571"), true);
  assert.equal(compteDansArbreOfficiel("571000"), true);
  assert.equal(compteDansArbreOfficiel("5710000"), true);
  assert.equal(compteDansArbreOfficiel("521000"), true);
  assert.equal(compteDansArbreOfficiel("552000"), true);
  assert.equal(validerCompteArbreOfficiel({ numero: "571001", classe: 5 }).ok, true);
});

test("un numéro libre ou un compte absent de l’annexe est refusé", () => {
  assert.equal(compteDansArbreOfficiel("999999"), false);
  assert.equal(compteDansArbreOfficiel("166000"), false);
  assert.equal(compteDansArbreOfficiel("467000"), false);
  assert.equal(compteDansArbreOfficiel("611000"), false);
  assert.equal(compteDansArbreOfficiel("656000"), false);
  assert.equal(compteDansArbreOfficiel("756000"), false);
  assert.equal(compteDansArbreOfficiel("676000"), true);
  assert.equal(compteDansArbreOfficiel("776000"), true);
  const refus = validerCompteArbreOfficiel({ numero: "166000", classe: 1 });
  assert.equal(refus.ok, false);
  if (!refus.ok) assert.equal(refus.erreur, MESSAGE_COMPTE_HORS_ARBRE);
  const refus656 = validerCompteArbreOfficiel({ numero: "656000", classe: 6 });
  assert.equal(refus656.ok, false);
  const refus756 = validerCompteArbreOfficiel({ numero: "756000", classe: 7 });
  assert.equal(refus756.ok, false);
});

test("la classe doit suivre le compte officiel parent", () => {
  const refus = validerCompteArbreOfficiel({ numero: "571000", classe: 6 });
  assert.equal(refus.ok, false);
});

test("les écarts de sens DINAC sont reportés vers le compte officiel", () => {
  assert.equal(
    correspondanceCompteEcarte({
      numero: "531000",
      libelle: "Caisse",
    })?.officiel,
    "571000"
  );
  assert.equal(
    correspondanceCompteEcarte({
      numero: "571000",
      libelle: "Mobile Money",
    })?.officiel,
    "552000"
  );
  assert.equal(
    correspondanceCompteEcarte({
      numero: "161000",
      libelle: "Emprunts et prêts reçus",
    })?.officiel,
    "188000"
  );
  assert.equal(
    correspondanceCompteEcarte({
      numero: "701000",
      libelle: "Subventions (legacy Stick — migrer vers 162/462)",
    })?.officiel,
    ""
  );
  assert.equal(
    correspondanceCompteEcarte({
      numero: "751000",
      libelle: "Autres ressources (legacy Stick — préférer 707000)",
    })?.officiel,
    ""
  );
  assert.equal(
    correspondanceCompteEcarte({
      numero: "478100",
      libelle: "Position de change — USD",
    })?.officiel,
    ""
  );
  assert.equal(
    correspondanceCompteEcarte({
      numero: "478200",
      libelle: "Position de change — CDF",
    })?.officiel,
    ""
  );
  assert.equal(
    correspondanceCompteEcarte({
      numero: "641000",
      libelle: "Rémunérations du personnel",
    })?.officiel,
    "661000"
  );
});

test("si 571000 est déjà le mobile money, la caisse 531000 va vers 571100", () => {
  const n = numeroPourNouvelleSaisie(
    { numero: "531000", libelle: "Caisse" },
    [
      { numero: "531000", libelle: "Caisse" },
      { numero: "571000", libelle: "Mobile Money" },
    ]
  );
  assert.equal(n, "571100");
});

test("528801 hors annexe est reporté vers la banque officielle 521000", () => {
  assert.equal(compteDansArbreOfficiel("528801"), false);
  assert.equal(
    correspondanceCompteEcarte({
      numero: "528801",
      libelle: "Banque bi-devises démo — CDF",
    })?.officiel,
    "521000"
  );
});

test("le change n’admet que la trésorerie de l’annexe", () => {
  assert.equal(compteAutoriseChangeSycebnl("521000"), true);
  assert.equal(compteAutoriseChangeSycebnl("571000"), true);
  assert.equal(compteAutoriseChangeSycebnl("552000"), true);
  assert.equal(compteAutoriseChangeSycebnl("585000"), false);
  assert.equal(compteAutoriseChangeSycebnl("401000"), false);
  assert.equal(compteAutoriseChangeSycebnl("656000"), false);
  assert.equal(compteResultatChangeFinancier("676000"), true);
  assert.equal(compteResultatChangeFinancier("776000"), true);
  assert.equal(
    nouvelleSaisieAutoriseeSurCompte({ numero: "656000", libelle: "Pertes" }),
    false
  );
});

test("le verrou charge le plan officiel sans chemin disque de compilation", () => {
  const source = fs.readFileSync(
    path.join(path.dirname(fileURLToPath(import.meta.url)), "sycebnl-plan-lock.ts"),
    "utf8"
  );
  assert.match(source, /import planOfficiel from "\.\/sycebnl-plan-officiel\.json"/);
  assert.doesNotMatch(source, /readFileSync/);
  assert.doesNotMatch(source, /import\.meta\.url/);
  assert.equal(compteDansArbreOfficiel("521000"), true);
});

test("le plan seed n’ouvre que des numéros de l’arbre officiel", () => {
  for (const c of planSeed.comptes) {
    assert.equal(
      compteDansArbreOfficiel(c.numero),
      true,
      `${c.numero} doit appartenir à l’arbre officiel`
    );
    assert.equal(
      c.numero === "478100" || c.numero === "478200",
      false,
      "478100 et 478200 ne sont pas dans le seed"
    );
    assert.equal(
      correspondanceCompteEcarte(c),
      null,
      `${c.numero} ${c.libelle} ne doit plus s’écarter du sens officiel`
    );
  }
});
