import test from "node:test";
import assert from "node:assert/strict";
import { htmlConversionTreso, lignesConversionTreso } from "./conversion-treso.ts";

test("la conversion Android cède l’USD et reçoit le CDF sur le même compte", () => {
  const built = lignesConversionTreso({
    compteTresoId: "bq",
    sens: "USD_VERS_CDF",
    montantSource: 50,
    tauxDirectionUsd: 2300,
  });
  assert.equal(built.montantUsd, 50);
  assert.equal(built.montantCdf, 115000);
});

test("l’écran Android de conversion reste lisible", () => {
  const html = htmlConversionTreso({
    comptes: [{ id: "1", numero: "521000", libelle: "Banques locales", classe: 5 }],
    tauxDirectionUsd: 2300,
    esc: (v) => String(v ?? ""),
  });
  assert.match(html, /Convertir sur le même compte/);
});
