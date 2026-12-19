import { reponseHorsCanalJournal } from "@/lib/canal-journal-http";

export const dynamic = "force-dynamic";

/**
 * RH ne poste plus d’écriture. Préparer les paiements ici,
 * saisir la pièce dans le journal, puis lier l’écriture.
 */
export async function POST() {
  return reponseHorsCanalJournal();
}
