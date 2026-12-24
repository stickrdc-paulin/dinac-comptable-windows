import test from "node:test";
import assert from "node:assert/strict";
import {
  estLoginDemo,
  livreAutorisePourLogin,
  livreDefautPourLogin,
  livreDuCodeProjet,
  peutChoisirLivre,
  projetAppartientAuLivre,
  PROJETS_LIVRE_EXERCICE,
} from "./livres.ts";

test("les cinq comptes démo restent dans le livre d’exercice", () => {
  for (const login of ["admin", "validateur", "saisie1", "tresorerie", "lecture"]) {
    assert.equal(estLoginDemo(login), true);
    assert.equal(peutChoisirLivre(login), false);
    assert.equal(livreDefautPourLogin(login), "exercice");
    assert.equal(livreAutorisePourLogin(login, "reel"), "exercice");
  }
});

test("un compte réel arrive sur le livre réel et peut passer en démo", () => {
  assert.equal(estLoginDemo("paulinkibando"), false);
  assert.equal(peutChoisirLivre("paulinkibando"), true);
  assert.equal(livreDefautPourLogin("paulinkibando"), "reel");
  assert.equal(livreAutorisePourLogin("paulinkibando", null), "reel");
  assert.equal(livreAutorisePourLogin("paulinkibando", "exercice"), "exercice");
  assert.equal(livreAutorisePourLogin("paulinkibando", "reel"), "reel");
});

test("les projets déjà en base, y compris PRJ-DN03, restent dans le livre d’exercice", () => {
  for (const code of PROJETS_LIVRE_EXERCICE) {
    assert.equal(livreDuCodeProjet(code), "exercice");
    assert.equal(projetAppartientAuLivre(code, "exercice"), true);
    assert.equal(projetAppartientAuLivre(code, "reel"), false);
  }
  assert.equal(livreDuCodeProjet("PRJ-DN03"), "exercice");
});
