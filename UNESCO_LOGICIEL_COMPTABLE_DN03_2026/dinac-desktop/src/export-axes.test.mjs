import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { createLocalStore } = require("../electron/local-store.cjs");

const fondsA = "fonds-a";
const fondsB = "fonds-b";

function writeRecords(file, records) {
  fs.writeFileSync(file, JSON.stringify({ records }, null, 2), "utf8");
}

describe("export CSV et filtres d’axes", () => {
  it("exporte la balance et le bilan du seul fonds demandé", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "dinac-export-axes-"));
    writeRecords(path.join(root, "snapshot-comptes.json"), [
      {
        id: "c-banque",
        numero: "521000",
        libelle: "Banque",
        classe: 5,
        type_compte: "actif",
      },
      {
        id: "c-fourn",
        numero: "401000",
        libelle: "Fournisseurs",
        classe: 4,
        type_compte: "passif",
      },
    ]);
    writeRecords(path.join(root, "snapshot-exercices.json"), [
      {
        id: "ex-2026",
        date_debut: "2026-01-01",
        date_fin: "2026-12-31",
        cloture: false,
      },
    ]);
    writeRecords(path.join(root, "snapshot-ecritures.json"), [
      {
        id: "e1",
        date_ecriture: "2026-03-01",
        exercice_id: "ex-2026",
        axe_fonds_id: fondsA,
        lignes: [
          {
            compte_id: "c-banque",
            debit: 100,
            credit: 0,
            axe_fonds_id: fondsA,
          },
          {
            compte_id: "c-fourn",
            debit: 0,
            credit: 100,
            axe_fonds_id: fondsA,
          },
        ],
      },
      {
        id: "e2",
        date_ecriture: "2026-03-02",
        exercice_id: "ex-2026",
        axe_fonds_id: fondsB,
        lignes: [
          {
            compte_id: "c-banque",
            debit: 40,
            credit: 0,
            axe_fonds_id: fondsB,
          },
          {
            compte_id: "c-fourn",
            debit: 0,
            credit: 40,
            axe_fonds_id: fondsB,
          },
        ],
      },
    ]);
    writeRecords(path.join(root, "snapshot-axes.json"), []);

    const store = createLocalStore(() => root);
    const tous = store.exportCsv("balance");
    const fonds = store.exportCsv("balance", { fonds: fondsA });
    assert.match(tous, /521000;Banque;140;0;140/);
    assert.match(fonds, /521000;Banque;100;0;100/);
    assert.doesNotMatch(fonds, /;140;/);

    const bilanTous = store.exportCsv("bilan");
    const bilanFonds = store.exportCsv("bilan", { fonds: fondsA });
    assert.match(bilanTous, /;140/);
    assert.match(bilanFonds, /;100/);
    assert.doesNotMatch(bilanFonds, /;140/);

    fs.rmSync(root, { recursive: true, force: true });
  });
});
