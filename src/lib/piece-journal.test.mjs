import test from "node:test";
import assert from "node:assert/strict";
import { referencePieceJournal } from "./piece-journal.ts";

test("la colonne Pièce montre le n° saisi", () => {
  assert.equal(
    referencePieceJournal({ piece: "FAC-12", journal: "BQ", numero: 3 }),
    "FAC-12"
  );
});

test("sans n° saisi, une pièce enregistrée garde une référence journal-numéro", () => {
  assert.equal(
    referencePieceJournal({ piece: "", journal: "BQ", numero: 3 }),
    "BQ-3"
  );
  assert.equal(
    referencePieceJournal({
      piece: null,
      pieceJointeNom: "recu.pdf",
      journal: "CA",
      numero: 1,
    }),
    "recu.pdf"
  );
});
