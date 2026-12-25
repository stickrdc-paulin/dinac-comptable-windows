/**
 * Référence visible d’une pièce de journal.
 * Le n° saisi passe en premier. S’il manque, le fichier joint, puis
 * le journal et le numéro d’écriture, dès que la pièce existe.
 */
export function referencePieceJournal(opts: {
  piece?: string | null;
  pieceJointeNom?: string | null;
  journal?: string | null;
  numero?: string | number | null;
}): string {
  const piece = String(opts.piece || "").trim();
  if (piece) return piece;
  const jointe = String(opts.pieceJointeNom || "").trim();
  if (jointe) return jointe;
  const journal = String(opts.journal || "").trim();
  const numero =
    opts.numero == null || opts.numero === "" ? "" : String(opts.numero).trim();
  if (journal && numero) return `${journal}-${numero}`;
  if (numero) return numero;
  return "";
}
