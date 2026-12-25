/**
 * Clôture 163/164/463/464, familles 571/552, choix des fonds.
 * Run: node --import ./scripts/register-ts-resolve.mjs --test src/lib/plan-bilan-cloture.test.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  COMPTES_FONDS_CLOTURE,
  construirePiecesChoixFonds,
  reliquatDepuisFonds,
} from "./cloture-projet.ts";
import { canChoisirFondsCloture, canWriteComptes } from "./roles.ts";

const racine = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function familleTreso(numero, libelle) {
  const n = String(numero || "");
  const lib = String(libelle || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
  if (/caisse/.test(lib)) return "caisse";
  if (/mobile|money|electronique/.test(lib)) return "mobile";
  if (/^55/.test(n)) return "mobile";
  if (/^57/.test(n)) return "caisse";
  if (/^52/.test(n) || /^53/.test(n) || /^54/.test(n)) return "banque";
  if (/banque/.test(lib)) return "banque";
  return "autre";
}

describe("clôture, réconciliation et rôles", () => {
  it("traite 162 à 164 et 462 à 464, sans inventer de compte", () => {
    assert.deepEqual([...COMPTES_FONDS_CLOTURE], [
      "162000",
      "163000",
      "164000",
      "462000",
      "463000",
      "464000",
    ]);
    const reliquat = reliquatDepuisFonds([
      { usd: 0, cdf: 0 },
      { usd: 40, cdf: 0 },
      { usd: 0, cdf: 1000 },
    ]);
    assert.equal(reliquat.aReliquat, true);
    assert.equal(reliquat.usd, 40);
    assert.equal(reliquat.cdf, 1000);
    const pieces = construirePiecesChoixFonds({
      choix: "retour_bailleur",
      fondsNonConsommes: [
        { compte: "163000", usd: 40, cdf: 0 },
        { compte: "464000", usd: 0, cdf: 1000 },
      ],
      tresorerie: [
        { numero: "571000", libelle: "Caisse", usd: 40, cdf: 0 },
        { numero: "552000", libelle: "Mobile money", usd: 0, cdf: 1000 },
      ],
      projetSourceId: "src",
    });
    assert.equal(pieces.erreur, null);
    assert.equal(
      pieces.pieces.some((p) => p.debitNumero === "163000"),
      true
    );
    assert.equal(
      pieces.pieces.some((p) => p.debitNumero === "464000"),
      true
    );
  });

  it("classe la caisse 571 et le mobile money 552", () => {
    const etats = readFileSync(join(racine, "src/lib/etats-sycebnl.ts"), "utf8");
    const ops = readFileSync(join(racine, "src/lib/tresorerie-ops.ts"), "utf8");
    const desktop = readFileSync(
      join(
        racine,
        "UNESCO_LOGICIEL_COMPTABLE_DN03_2026/dinac-desktop/electron/sycebnl/etats-extra.cjs"
      ),
      "utf8"
    );
    for (const src of [etats, ops, desktop]) {
      assert.match(src, /\/\^55\//);
      assert.match(src, /\/\^57\//);
      assert.doesNotMatch(src, /\/\^57\/\.test\(n\)\) return "mobile"/);
    }
    assert.equal(familleTreso("571000", "Caisse en monnaie nationale"), "caisse");
    assert.equal(
      familleTreso("552000", "Monnaie électronique – téléphone portable"),
      "mobile"
    );
    assert.equal(familleTreso("521000", "Banques locales"), "banque");
  });

  it("réserve le choix des fonds à l’ordonnateur", () => {
    assert.equal(canChoisirFondsCloture("administrateur"), true);
    assert.equal(canChoisirFondsCloture("validateur"), false);
    assert.equal(canWriteComptes("validateur"), true);
  });
});
