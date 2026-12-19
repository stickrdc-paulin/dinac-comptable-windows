/**
 * App. 8 §5 — clôture 162 → 165 et extourne N+1.
 * Plus de post automatique : la pièce se saisit dans le journal unique.
 */

import { throwHorsCanalJournal } from "./canal-journal";

export async function constaterFondsNonConsommes(opts: {
  utilisateurId: string;
  exerciceId?: string;
  dateEcriture?: string;
  montant?: number;
  piece?: string;
  axeProjetId?: string;
}): Promise<never> {
  void opts;
  throwHorsCanalJournal();
}

export async function extournerFondsNonConsommes(opts: {
  utilisateurId: string;
  exerciceId?: string;
  dateEcriture?: string;
  montant?: number;
  piece?: string;
  axeProjetId?: string;
}): Promise<never> {
  void opts;
  throwHorsCanalJournal();
}
