import { reponseHorsCanalJournal } from "@/lib/canal-journal-http";

export const dynamic = "force-dynamic";

/** Ancien reçu de fonds — fermé : saisie uniquement via le journal unique. */
export async function POST() {
  return reponseHorsCanalJournal();
}
