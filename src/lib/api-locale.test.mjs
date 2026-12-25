import test from "node:test";
import assert from "node:assert/strict";
import {
  API_LIVE,
  API_LOCALE,
  apiUrlDemarrage,
  libelleConnexionServeur,
} from "./api-locale.ts";

test("le premier démarrage local pointe vers le serveur local", () => {
  assert.equal(apiUrlDemarrage({ hostname: "127.0.0.1", port: "5180" }), API_LOCALE);
  assert.equal(apiUrlDemarrage({ hostname: "localhost", packaged: false }), API_LOCALE);
  assert.equal(apiUrlDemarrage({ packaged: true }), API_LIVE);
});

test("en local, la connexion ne dit pas live", () => {
  assert.equal(
    libelleConnexionServeur({ online: true, apiUrl: API_LOCALE }),
    "Connecté au serveur local"
  );
  assert.equal(
    libelleConnexionServeur({ online: true, apiUrl: API_LIVE }),
    "Connecté au live"
  );
});
