import { reponseHorsCanalJournal } from "@/lib/canal-journal-http";

export const dynamic = "force-dynamic";

/** Ancien retour d’avance — fermé : saisie uniquement via le journal unique. */
export async function POST() {
  return reponseHorsCanalJournal();
}
