import { query } from "./db";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";
import {
  codeJournal,
  estJournalHorsPorte,
  typeJournalCreationValide,
} from "./saisie-journal";

export type JournalCree = {
  id: string;
  code: string;
  libelle: string;
  type_journal: string;
};

export function validerNouveauJournal(input: {
  code?: unknown;
  libelle?: unknown;
  type_journal?: unknown;
}): { code: string; libelle: string; type_journal: string } {
  const code = codeJournal(String(input.code || ""));
  const libelle = String(input.libelle || "").trim();
  const typeJournal = String(input.type_journal || "OD")
    .trim()
    .toUpperCase();
  if (!/^[A-Z][A-Z0-9]{1,7}$/.test(code)) {
    throw new Error("CODE_JOURNAL_INVALIDE");
  }
  if (estJournalHorsPorte(code)) {
    throw new Error("JOURNAL_HORS_PORTE");
  }
  if (!libelle) {
    throw new Error("LIBELLE_JOURNAL_REQUIS");
  }
  if (!typeJournalCreationValide(typeJournal)) {
    throw new Error("TYPE_JOURNAL_INVALIDE");
  }
  return { code, libelle, type_journal: typeJournal };
}

export type CodeErreurJournal =
  | "CODE_JOURNAL_INVALIDE"
  | "JOURNAL_HORS_PORTE"
  | "LIBELLE_JOURNAL_REQUIS"
  | "TYPE_JOURNAL_INVALIDE"
  | "JOURNAL_DEJA_PRESENT";

export function messageErreurJournal(code: string): string {
  switch (code) {
    case "CODE_JOURNAL_INVALIDE":
      return "Le code du journal doit avoir 2 à 8 lettres ou chiffres, et commencer par une lettre.";
    case "JOURNAL_HORS_PORTE":
      return "VE, AC et TR ne sont plus des portes de saisie. Choisissez un autre code.";
    case "LIBELLE_JOURNAL_REQUIS":
      return "Le libellé du journal est obligatoire.";
    case "TYPE_JOURNAL_INVALIDE":
      return "Le type de journal n’est pas reconnu.";
    case "JOURNAL_DEJA_PRESENT":
      return "Ce code de journal existe déjà.";
    default:
      return "Création du journal refusée.";
  }
}

export async function creerJournal(
  input: {
    code?: unknown;
    libelle?: unknown;
    type_journal?: unknown;
  },
  utilisateurId: string
): Promise<JournalCree> {
  await ensureSycebnlSchema();
  const journal = validerNouveauJournal(input);
  const existant = await query<{ id: string }>(
    `SELECT id FROM journaux WHERE code = $1 LIMIT 1`,
    [journal.code]
  );
  if (existant.rows[0]) {
    throw new Error("JOURNAL_DEJA_PRESENT");
  }
  const res = await query<JournalCree>(
    `INSERT INTO journaux (code, libelle, type_journal)
     VALUES ($1, $2, $3)
     RETURNING id, code, libelle, type_journal`,
    [journal.code, journal.libelle, journal.type_journal]
  );
  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
     VALUES ($1, 'creation', 'journal', $2, $3::jsonb)`,
    [
      utilisateurId,
      res.rows[0].id,
      JSON.stringify({
        code: journal.code,
        libelle: journal.libelle,
        type_journal: journal.type_journal,
      }),
    ]
  );
  return res.rows[0];
}
