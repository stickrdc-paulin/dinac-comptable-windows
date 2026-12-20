import { query, withTransaction } from "./db";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";
import { journalInterneDepuisSaisie } from "./saisie-assistee";
import { journalSaisieDepuisCode } from "./saisie-journal";
import type { Role } from "./roles";

export const JOURNAUX_DROITS = ["VE", "AC", "TR", "OD"] as const;
export type JournalDroit = (typeof JOURNAUX_DROITS)[number];

export function porteJournalDroit(code: string): JournalDroit | "AN" | "" {
  const porte = journalSaisieDepuisCode(journalInterneDepuisSaisie(code));
  if (porte === "VE" || porte === "AC" || porte === "TR" || porte === "OD") {
    return porte;
  }
  if (String(code || "").trim().toUpperCase() === "AN") return "AN";
  return "";
}

export function journalAutorise(
  role: Role,
  portesAutorisees: string[] | null,
  journalCode: string
): boolean {
  if (role === "administrateur") return true;
  const porte = porteJournalDroit(journalCode);
  if (porte === "AN") return role === "validateur";
  if (!porte) return false;
  if (!portesAutorisees || portesAutorisees.length === 0) return true;
  return portesAutorisees.includes(porte);
}

export async function lirePortesAutorisees(
  utilisateurId: string
): Promise<string[] | null> {
  await ensureSycebnlSchema();
  const res = await query<{ journal_code: string }>(
    `SELECT journal_code FROM utilisateur_journaux WHERE utilisateur_id = $1 ORDER BY journal_code`,
    [utilisateurId]
  );
  if (res.rows.length === 0) return null;
  return res.rows.map((r) => r.journal_code);
}

export async function assertJournalAutorise(
  utilisateurId: string,
  role: Role,
  journalCode: string
): Promise<void> {
  const portes = await lirePortesAutorisees(utilisateurId);
  if (!journalAutorise(role, portes, journalCode)) {
    throw new Error("JOURNAL_NON_AUTORISE");
  }
}

export async function enregistrerPortesAutorisees(
  utilisateurId: string,
  portes: string[]
): Promise<string[]> {
  await ensureSycebnlSchema();
  const uniques = [
    ...new Set(
      portes
        .map((p) => porteJournalDroit(p))
        .filter((p): p is JournalDroit => p === "VE" || p === "AC" || p === "TR" || p === "OD")
    ),
  ];
  await withTransaction(async (q) => {
    await q(`DELETE FROM utilisateur_journaux WHERE utilisateur_id = $1`, [
      utilisateurId,
    ]);
    for (const code of uniques) {
      await q(
        `INSERT INTO utilisateur_journaux (utilisateur_id, journal_code) VALUES ($1, $2)`,
        [utilisateurId, code]
      );
    }
  });
  return uniques;
}
