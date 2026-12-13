import fs from "node:fs";
import path from "node:path";

/**
 * Stockage local des pièces jointes (indépendant du NAS / sync).
 * Dossier : PIECES_DIR ou <cwd>/pieces
 */
export function piecesRoot() {
  const fromEnv = process.env.PIECES_DIR || process.env.DINAC_PIECES_DIR;
  if (fromEnv && fromEnv.trim()) return fromEnv.trim();
  return path.join(process.cwd(), "pieces");
}

export function savePieceJointeLocale(
  ecritureId: string,
  nom: string,
  base64: string
) {
  const safeName = String(nom)
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .slice(0, 180);
  const dir = path.join(piecesRoot(), String(ecritureId));
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, safeName);
  fs.writeFileSync(dest, Buffer.from(String(base64), "base64"));
  return dest;
}
