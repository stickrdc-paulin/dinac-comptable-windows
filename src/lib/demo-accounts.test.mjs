import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEMO_ACCOUNTS } from "./demo-accounts.ts";

test("le login démo affiche les mots de passe locaux, jamais ceux du live", () => {
  const source = readFileSync(new URL("./demo-accounts.ts", import.meta.url), "utf8");
  const ui = readFileSync(new URL("../components/DemoAccounts.tsx", import.meta.url), "utf8");
  const desktop = readFileSync(
    new URL(
      "../../UNESCO_LOGICIEL_COMPTABLE_DN03_2026/dinac-desktop/src/main.ts",
      import.meta.url
    ),
    "utf8"
  );
  const android = readFileSync(
    new URL(
      "../../UNESCO_LOGICIEL_COMPTABLE_DN03_2026/dinac-android/src/main.ts",
      import.meta.url
    ),
    "utf8"
  );
  const smokeDesktop = readFileSync(
    new URL(
      "../../UNESCO_LOGICIEL_COMPTABLE_DN03_2026/dinac-desktop/scripts/smoke-local.mjs",
      import.meta.url
    ),
    "utf8"
  );
  const smokeAndroid = readFileSync(
    new URL(
      "../../UNESCO_LOGICIEL_COMPTABLE_DN03_2026/dinac-android/scripts/smoke.mjs",
      import.meta.url
    ),
    "utf8"
  );
  assert.equal(DEMO_ACCOUNTS.find((a) => a.login === "admin")?.password, "DinacAdmin2026!");
  assert.doesNotMatch(source, /ProdTmp/);
  assert.match(ui, /demo-account-pass/);
  assert.match(ui, /\{a\.password\}/);
  assert.doesNotMatch(desktop, /ProdTmp/);
  assert.doesNotMatch(android, /ProdTmp/);
  assert.doesNotMatch(smokeDesktop, /ProdTmp/);
  assert.doesNotMatch(smokeAndroid, /ProdTmp/);
  assert.match(smokeDesktop, /DINAC_PASSWORD \|\| "DinacAdmin2026!"/);
  assert.match(smokeAndroid, /DINAC_SMOKE_PASSWORD \|\| "DinacAdmin2026!"/);
  assert.match(smokeDesktop, /DINAC_API_URL \|\| "http:\/\/127\.0\.0\.1:3000"/);
  assert.match(smokeAndroid, /DINAC_API_URL \|\| "http:\/\/127\.0\.0\.1:3000"/);
  assert.match(desktop, /<span>\$\{esc\(a\.password\)\}<\/span>/);
  assert.match(android, /<span>\$\{esc\(a\.password\)\}<\/span>/);
});
