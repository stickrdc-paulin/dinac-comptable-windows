import { reponseHorsCanalJournal } from "@/lib/canal-journal-http";

export const dynamic = "force-dynamic";

/** Ancienne remise caisse → banque — fermée : saisie uniquement via le journal unique. */
export async function POST() {
  return reponseHorsCanalJournal();
}
