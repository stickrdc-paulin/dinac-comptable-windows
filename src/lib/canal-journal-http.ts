import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { MESSAGE_HORS_CANAL } from "@/lib/canal-journal";

export async function reponseHorsCanalJournal() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  return NextResponse.json(
    {
      erreur: MESSAGE_HORS_CANAL,
      canal: "journal",
      saisie: "/saisie-assistee",
    },
    { status: 410 }
  );
}
