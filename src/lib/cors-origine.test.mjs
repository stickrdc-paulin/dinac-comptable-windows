import test from "node:test";
import assert from "node:assert/strict";
import { corsOriginFromHeader } from "./cors-origine.ts";

test("l’origine Android Vite locale est acceptée", () => {
  assert.equal(
    corsOriginFromHeader("http://127.0.0.1:5180"),
    "http://127.0.0.1:5180"
  );
  assert.equal(
    corsOriginFromHeader("http://localhost:5180"),
    "http://localhost:5180"
  );
});

test("une origine étrangère reste refusée", () => {
  assert.equal(corsOriginFromHeader("https://example.com"), null);
});
