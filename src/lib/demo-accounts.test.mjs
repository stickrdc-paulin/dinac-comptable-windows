import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEMO_ACCOUNTS } from "./demo-accounts.ts";

test("le login démo n’affiche pas de secret de production", () => {
  const source = readFileSync(new URL("./demo-accounts.ts", import.meta.url), "utf8");
  const ui = readFileSync(new URL("../components/DemoAccounts.tsx", import.meta.url), "utf8");
  const readme = readFileSync(new URL("../../README.md", import.meta.url), "utf8");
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
  assert.equal(DEMO_ACCOUNTS.find((a) => a.login === "admin")?.password, "DinacAdmin2026!");
  assert.doesNotMatch(source, /ProdTmp/);
  assert.doesNotMatch(ui, /demo-account-pass/);
  assert.doesNotMatch(ui, /\{a\.password\}/);
  assert.doesNotMatch(readme, /ProdTmp|DinacAdmin2026/);
  assert.doesNotMatch(desktop, /ProdTmp/);
  assert.doesNotMatch(android, /ProdTmp/);
  assert.match(desktop, /<strong>\$\{esc\(a\.login\)\}<\/strong>/);
  assert.match(android, /<strong>\$\{esc\(a\.login\)\}<\/strong>/);
});
