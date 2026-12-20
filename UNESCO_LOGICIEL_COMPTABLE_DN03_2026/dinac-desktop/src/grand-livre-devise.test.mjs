import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { createLocalStore } = require("../electron/local-store.cjs");

function writeRecords(file, records) {
  fs.writeFileSync(file, JSON.stringify({ records }, null, 2), "utf8");
}

describe("grand livre et devises", () => {
  it("porte CDF ou USD et cumule chaque devise à part", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "dinac-gl-devise-"));
    writeRecords(path.join(root, "snapshot-comptes.json"), [
      { id: "c-banque", numero: "521000", libelle: "Banque" },
    ]);
    writeRecords(path.join(root, "snapshot-ecritures.json"), [
      {
        id: "e-cdf",
        date_ecriture: "2026-01-01",
        journal_code: "OI",
        libelle: "Dépôt CDF",
        lignes: [
          { compte_id: "c-banque", debit: 1000, credit: 0, devise: "CDF" },
        ],
      },
      {
        id: "e-usd",
        date_ecriture: "2026-01-02",
        journal_code: "OI",
        libelle: "Dépôt USD",
        lignes: [
          { compte_id: "c-banque", debit: 100, credit: 0, devise: "USD" },
        ],
      },
      {
        id: "e-cdf-2",
        date_ecriture: "2026-01-03",
        journal_code: "OI",
        libelle: "Sortie CDF",
        lignes: [
          { compte_id: "c-banque", debit: 0, credit: 200, devise: "CDF" },
        ],
      },
    ]);
    const store = createLocalStore(() => root);
    const rows = store.computeGrandLivre("c-banque");
    assert.equal(rows.length, 3);
    assert.equal(rows[0].devise, "CDF");
    assert.equal(rows[0].cumul, 1000);
    assert.equal(rows[1].devise, "USD");
    assert.equal(rows[1].cumul, 100);
    assert.equal(rows[2].devise, "CDF");
    assert.equal(rows[2].cumul, 800);
  });

  it("reprend la pièce et le lettrage, et recommence le cumul à chaque compte", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "dinac-gl-piece-"));
    writeRecords(path.join(root, "snapshot-comptes.json"), [
      { id: "c-banque", numero: "521000", libelle: "Banque" },
      { id: "c-caisse", numero: "531000", libelle: "Caisse" },
    ]);
    writeRecords(path.join(root, "snapshot-ecritures.json"), [
      {
        id: "e-1",
        date_ecriture: "2026-01-01",
        journal_code: "OI",
        piece: "P1",
        libelle: "Dépôt",
        lignes: [
          { compte_id: "c-banque", debit: 1000, credit: 0, devise: "CDF", lettrage: "A" },
          { compte_id: "c-caisse", debit: 0, credit: 1000, devise: "CDF" },
        ],
      },
    ]);
    const store = createLocalStore(() => root);
    const tous = store.computeGrandLivre(null);
    assert.equal(tous.length, 2);
    assert.equal(tous[0].piece, "P1");
    assert.equal(tous[0].lettrage, "A");
    assert.equal(tous[0].cumul, 1000);
    assert.equal(tous[1].cumul, -1000);
  });
});
