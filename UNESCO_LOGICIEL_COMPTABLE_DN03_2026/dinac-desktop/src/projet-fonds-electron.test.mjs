import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const fonds = require("../electron/sycebnl/projet-fonds.cjs");

test("Windows saisie : CDF et USD restent séparés", () => {
  const comptes = [
    { id: "c701", numero: "701000", classe: 7, actif: true, devise: "USD" },
    { id: "c60c", numero: "601000", classe: 6, actif: true, devise: "CDF" },
    { id: "c60u", numero: "601100", classe: 6, actif: true, devise: "USD" },
  ];
  const recu = [
    {
      id: "e1",
      axe_projet_id: "p1",
      lignes: [
        { compte_id: "c701", axe_projet_id: "p1", debit: 0, credit: 5000, devise: "USD", taux_cdf: 2300 },
      ],
    },
  ];
  const cdf = fonds.controlerFondsProjetPourSaisie({
    comptes,
    ecritures: recu,
    exerciceId: null,
    axeProjetId: "p1",
    lignes: [{ compteId: "c60c", debit: 100, credit: 0, devise: "CDF" }],
  });
  assert.equal(cdf.ok, false);
  assert.equal(cdf.detail.devise, "CDF");
  const usdOk = fonds.controlerFondsProjetPourSaisie({
    comptes,
    ecritures: recu,
    exerciceId: null,
    axeProjetId: "p1",
    lignes: [{ compteId: "c60u", debit: 100, credit: 0, devise: "USD" }],
  });
  assert.equal(usdOk.ok, true);
});
