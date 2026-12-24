import test from "node:test";
import assert from "node:assert/strict";
import {
  estLoginDemo,
  livreAutorisePourLogin,
  livreDefautPourLogin,
  livreDuCodeProjet,
  peutChoisirLivre,
  peutParametrerLivreReel,
  projetAppartientAuLivre,
  PROJETS_LIVRE_EXERCICE,
  sessionsIllimiteesPourLogin,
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

test("un compte démo n’entre pas dans le réel et ne le paramètre pas", () => {
  for (const login of ["admin", "validateur", "saisie1", "tresorerie", "lecture"]) {
    assert.equal(sessionsIllimiteesPourLogin(login), true);
    assert.equal(
      peutParametrerLivreReel({
        login,
        livre: "reel",
        livresDeclares: true,
        clientCategorie: "web",
      }),
      false
    );
  }
  assert.equal(sessionsIllimiteesPourLogin("paulinkibando"), false);
  assert.equal(
    peutParametrerLivreReel({
      login: "paulinkibando",
      livre: "exercice",
      livresDeclares: true,
      clientCategorie: "web",
    }),
    false
  );
  assert.equal(
    peutParametrerLivreReel({
      login: "paulinkibando",
      livre: "reel",
      livresDeclares: true,
      clientCategorie: "web",
    }),
    true
  );
});

test("les projets déjà en base, y compris PRJ-DN03, restent dans le livre d’exercice", () => {
  for (const code of PROJETS_LIVRE_EXERCICE) {
    assert.equal(livreDuCodeProjet(code), "exercice");
    assert.equal(projetAppartientAuLivre(code, "exercice"), true);
    assert.equal(projetAppartientAuLivre(code, "reel"), false);
  }
  assert.equal(livreDuCodeProjet("PRJ-DN03"), "exercice");
});
