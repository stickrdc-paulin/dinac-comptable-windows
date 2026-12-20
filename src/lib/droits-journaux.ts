import { query, withTransaction } from "./db";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";
import { journalInterneDepuisSaisie } from "./saisie-assistee";
import { codeJournal } from "./saisie-journal";
import type { Role } from "./roles";

export const JOURNAUX_DROITS = ["BQ", "CA", "MM", "OD", "AN"] as const;
export type JournalDroit = string;

/** Anciennes portes : elles ouvrent les journaux réels correspondants. */
export function journauxDepuisDroit(code: string): string[] {
  const porte = journalInterneDepuisSaisie(code);
  if (porte === "TR" || porte === "VE" || porte === "AC") return ["BQ", "CA", "MM"];
  if (!porte) return [];
  return [porte];
}

export function porteJournalDroit(code: string): string {
  return journalInterneDepuisSaisie(code);
}

function droitsEtendus(portesAutorisees: string[]): Set<string> {
  const ouverts = new Set<string>();
  for (const porte of portesAutorisees) {
    for (const code of journauxDepuisDroit(porte)) ouverts.add(code);
  }
  return ouverts;
}

export function journalAutorise(
  role: Role,
  portesAutorisees: string[] | null,
  journalCode: string
): boolean {
  if (role === "administrateur") return true;
  const journal = codeJournal(journalInterneDepuisSaisie(journalCode));
  if (!journal || journal === "TR") return false;
  if (journal === "AN" && role !== "validateur") return false;
  if (!portesAutorisees || portesAutorisees.length === 0) return journal !== "VE" && journal !== "AC";
  return droitsEtendus(portesAutorisees).has(journal);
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
        .flatMap((p) => journauxDepuisDroit(p))
        .map((p) => codeJournal(p))
        .filter((p) => p && p !== "VE" && p !== "AC" && p !== "TR")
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
