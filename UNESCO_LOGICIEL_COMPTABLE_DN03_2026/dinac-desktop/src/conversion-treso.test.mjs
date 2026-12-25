import test from "node:test";
import assert from "node:assert/strict";
import { htmlConversionTreso, lignesConversionTreso } from "./conversion-treso.ts";

test("la conversion cède l’USD et reçoit le CDF sur le même compte", () => {
  const built = lignesConversionTreso({
    compteTresoId: "bq",
    sens: "USD_VERS_CDF",
    montantSource: 100,
    tauxDirectionUsd: 2300,
    libelle: "Conversion",
  });
  assert.equal(built.lignes.length, 2);
  assert.equal(built.lignes[0].credit, 100);
  assert.equal(built.lignes[0].devise, "USD");
  assert.equal(built.lignes[1].debit, 230000);
  assert.equal(built.lignes[1].devise, "CDF");
  assert.equal(built.lignes[0].compteId, built.lignes[1].compteId);
});

test("l’écran de conversion dit le geste en français clair", () => {
  const html = htmlConversionTreso({
    comptes: [
      { id: "1", numero: "521000", libelle: "Banques locales", classe: 5 },
      { id: "2", numero: "571000", libelle: "Caisse en monnaie nationale", classe: 5 },
      { id: "3", numero: "552000", libelle: "Monnaie électronique", classe: 5 },
    ],
    tauxDirectionUsd: 2300,
    esc: (v) => String(v ?? ""),
  });
  assert.match(html, /Céder des dollars, recevoir des francs/);
  assert.match(html, /Banques locales/);
  assert.match(html, /571000/);
  assert.match(html, /552000/);
});
