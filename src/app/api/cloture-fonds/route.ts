import { reponseHorsCanalJournal } from "@/lib/canal-journal-http";

export const dynamic = "force-dynamic";

/**
 * Clôture / extourne 162 ↔ 165 : plus de post automatique.
 * Saisir D 162 / C 165 (ou l’extourne) dans le journal unique.
 */
export async function POST() {
  return reponseHorsCanalJournal();
}
