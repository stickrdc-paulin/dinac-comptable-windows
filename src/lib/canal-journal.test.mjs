/**
 * Canal unique des écritures : portes fermées, moteur verrouillé.
 * Run: node --test src/lib/canal-journal.test.mjs
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  CANAL_JOURNAL,
  PORTES_POST_HORS_CANAL,
  assertCanalJournal,
  isPortePostHorsCanal,
} from "./canal-journal.ts";

const SRC = fileURLToPath(new URL("..", import.meta.url));
const ROOT = fileURLToPath(new URL("../..", import.meta.url));

function walk(dir, acc = [], exts = /\.(ts|tsx|js)$/) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, acc, exts);
    else if (exts.test(name)) acc.push(p);
  }
  return acc;
}

describe("canal journal", () => {
  it("refuse un canal absent ou parallèle", () => {
    assert.throws(() => assertCanalJournal(undefined), /CANAL_JOURNAL_REQUIS/);
    assert.throws(() => assertCanalJournal("rh"), /CANAL_JOURNAL_REQUIS/);
    assert.doesNotThrow(() => assertCanalJournal(CANAL_JOURNAL));
  });

  it("reconnaît les POST hors canal", () => {
    for (const p of PORTES_POST_HORS_CANAL) {
      assert.equal(isPortePostHorsCanal(p), true);
    }
    assert.equal(isPortePostHorsCanal("/api/ecritures"), false);
    assert.equal(isPortePostHorsCanal("/api/sync/push"), false);
  });

  it("n’appelle le moteur d’écriture que depuis le journal ou le sync", () => {
    const allowed = new Set([
      "lib/accounting.ts",
      "app/api/ecritures/route.ts",
      "app/api/echeances/constater/route.ts",
      "app/api/tiers/lettrage/ecart/route.ts",
      "app/api/lettrage-comptes/ecart/route.ts",
      "lib/saisie-assistee-db.ts",
      "lib/sync.ts",
      "lib/cloture-exercice-db.ts",
      "lib/cloture-projet-db.ts",
    ]);
    const offenders = [];
    for (const file of walk(SRC)) {
      const rel = relative(SRC, file).replaceAll("\\", "/");
      const text = readFileSync(file, "utf8");
      if (!text.includes("createEcritureEquilibree(")) continue;
      if (allowed.has(rel)) {
        if (rel !== "lib/accounting.ts") {
          assert.match(
            text,
            /canal:\s*(CANAL_JOURNAL|["']journal["'])/,
            `${rel} doit passer canal journal`
          );
        }
        continue;
      }
      offenders.push(rel);
    }
    assert.deepEqual(offenders, []);
  });

  it("bloque les INSERT d’écritures hors du moteur", () => {
    const allowed = new Set(["lib/accounting.ts"]);
    const offenders = [];
    for (const file of walk(SRC)) {
      const rel = relative(SRC, file).replaceAll("\\", "/");
      const text = readFileSync(file, "utf8");
      if (text.includes("INSERT INTO ecritures") && !allowed.has(rel)) {
        offenders.push(rel);
      }
    }
    assert.deepEqual(offenders, []);
  });

  it("bloque les INSERT d’écritures dans scripts et patches SQL", () => {
    const offenders = [];
    for (const dir of ["scripts", "sql"]) {
      for (const file of walk(join(ROOT, dir), [], /\.(mjs|js|sql|cjs)$/)) {
        const rel = relative(ROOT, file).replaceAll("\\", "/");
        const text = readFileSync(file, "utf8");
        if (text.includes("INSERT INTO ecritures")) offenders.push(rel);
      }
    }
    assert.deepEqual(offenders, []);
  });
});
