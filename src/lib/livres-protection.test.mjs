import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  clientDeclareLivres,
  livreEffectifSession,
  MESSAGE_LIVRE_REEL_REFUSE,
  peutEcrireDansLivreReel,
  refusEcritureLivreDemande,
} from "./livres.ts";
import {
  assertEcritureLivreAutorisee,
  runWithLivre,
} from "./livres-contexte.ts";

const racine = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

test("un client natif sans livre déclaré reste dans le livre d’exercice", () => {
  assert.equal(
    livreEffectifSession({
      login: "paulinkibando",
      livreSession: "reel",
      clientCategorie: "windows",
      livresDeclares: false,
    }),
    "exercice"
  );
  assert.equal(
    livreEffectifSession({
      login: "paulinkibando",
      livreSession: "reel",
      clientCategorie: "android",
      livresDeclares: false,
    }),
    "exercice"
  );
  assert.equal(
    livreEffectifSession({
      login: "paulinkibando",
      livreSession: null,
      clientCategorie: "desktop",
      livresDeclares: false,
    }),
    "exercice"
  );
});

test("un compte démo reste en exercice, y compris si le client déclare le livre réel", () => {
  for (const login of ["admin", "validateur", "saisie1", "tresorerie", "lecture"]) {
    assert.equal(
      livreEffectifSession({
        login,
        livreSession: "reel",
        clientCategorie: "windows",
        livresDeclares: true,
      }),
      "exercice"
    );
    assert.equal(
      peutEcrireDansLivreReel({
        login,
        livre: "reel",
        livresDeclares: true,
        clientCategorie: "android",
      }),
      false
    );
  }
});

test("le livre réel n’accepte une écriture que d’une session réelle explicitement dessus", () => {
  assert.equal(
    peutEcrireDansLivreReel({
      login: "paulinkibando",
      livre: "reel",
      livresDeclares: true,
      clientCategorie: "web",
    }),
    true
  );
  assert.equal(
    peutEcrireDansLivreReel({
      login: "paulinkibando",
      livre: "reel",
      livresDeclares: true,
      clientCategorie: "windows",
    }),
    true
  );
  assert.equal(
    peutEcrireDansLivreReel({
      login: "paulinkibando",
      livre: "exercice",
      livresDeclares: true,
      clientCategorie: "web",
    }),
    false
  );
  assert.equal(
    peutEcrireDansLivreReel({
      login: "paulinkibando",
      livre: "reel",
      livresDeclares: false,
      clientCategorie: "android",
    }),
    false
  );
});

test("un client sans livre est refusé s’il demande une écriture dans le réel", () => {
  const refus = refusEcritureLivreDemande(
    {
      login: "paulinkibando",
      livre: "exercice",
      livresDeclares: false,
      clientCategorie: "windows",
    },
    "reel"
  );
  assert.equal(refus, MESSAGE_LIVRE_REEL_REFUSE);
  assert.equal(
    refusEcritureLivreDemande(
      {
        login: "paulinkibando",
        livre: "exercice",
        livresDeclares: false,
        clientCategorie: "android",
      },
      "reel"
    ),
    MESSAGE_LIVRE_REEL_REFUSE
  );
  assert.equal(
    refusEcritureLivreDemande(
      {
        login: "paulinkibando",
        livre: "exercice",
        livresDeclares: false,
        clientCategorie: "windows",
      },
      null
    ),
    null
  );
  assert.equal(
    refusEcritureLivreDemande(
      {
        login: "paulinkibando",
        livre: "reel",
        livresDeclares: true,
        clientCategorie: "web",
      },
      "reel"
    ),
    null
  );
});

test("sans déclaration, le contexte d’écriture refuse le livre réel", async () => {
  await runWithLivre(
    "reel",
    async () => {
      assert.throws(() => assertEcritureLivreAutorisee(), /LIVRE_REEL_REFUSE/);
    },
    false
  );
  await runWithLivre("exercice", async () => {
    assert.doesNotThrow(() => assertEcritureLivreAutorisee());
  });
  await runWithLivre(
    "reel",
    async () => {
      assert.doesNotThrow(() => assertEcritureLivreAutorisee());
    },
    true
  );
});

test("la déclaration de livre se lit sur le corps ou l’en-tête", () => {
  assert.equal(clientDeclareLivres(true), true);
  assert.equal(clientDeclareLivres("1"), true);
  assert.equal(clientDeclareLivres("true"), true);
  assert.equal(clientDeclareLivres(undefined), false);
  assert.equal(clientDeclareLivres(""), false);
});

test("Windows et Android déclarent le livre et gardent les libellés", () => {
  const desktopMain = fs.readFileSync(
    path.join(
      racine,
      "UNESCO_LOGICIEL_COMPTABLE_DN03_2026/dinac-desktop/electron/main.cjs"
    ),
    "utf8"
  );
  const desktopUi = fs.readFileSync(
    path.join(
      racine,
      "UNESCO_LOGICIEL_COMPTABLE_DN03_2026/dinac-desktop/src/main.ts"
    ),
    "utf8"
  );
  const androidApi = fs.readFileSync(
    path.join(
      racine,
      "UNESCO_LOGICIEL_COMPTABLE_DN03_2026/dinac-android/src/api.ts"
    ),
    "utf8"
  );
  const androidUi = fs.readFileSync(
    path.join(
      racine,
      "UNESCO_LOGICIEL_COMPTABLE_DN03_2026/dinac-android/src/main.ts"
    ),
    "utf8"
  );
  for (const source of [desktopMain, androidApi]) {
    assert.match(source, /X-Dinac-Livres/);
    assert.match(source, /livres: true/);
  }
  for (const source of [desktopUi, androidUi]) {
    assert.match(source, /S’exercer en démo/);
    assert.match(source, /Écritures réelles/);
    assert.match(source, /Compte démo · exercice seulement/);
    assert.match(source, /user\?\.livre === "reel" \? "reel" : "exercice"/);
    assert.doesNotMatch(source, /liste\.length === 1 \? liste\[0\]\.id/);
  }
});

test("la saisie web ne présélectionne plus un fonds unique", () => {
  const source = fs.readFileSync(
    path.join(racine, "src/app/ecritures/EcrituresClient.tsx"),
    "utf8"
  );
  assert.doesNotMatch(source, /setAxeFondsId\(\(prev\) => prev \|\| idAxeSiUnique\(axesFonds\)\)/);
});
