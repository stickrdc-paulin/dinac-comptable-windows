import { reponseHorsCanalJournal } from "@/lib/canal-journal-http";

export const dynamic = "force-dynamic";

/** Ancien reset des soldes trésorerie — fermé : aucune OD hors journal. */
export async function POST() {
  return reponseHorsCanalJournal();
}
