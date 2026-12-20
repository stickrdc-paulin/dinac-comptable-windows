import { NextResponse } from "next/server";
import { genererAbonnementsDus } from "@/lib/saisie-assistee-db";
import { dateDuJourLubumbashi } from "@/lib/saisie-assistee";
import { erreurJson, exigerSaisie } from "@/lib/saisie-assistee-api";

export async function POST() {
  const acces = await exigerSaisie();
  if (acces.erreur) return acces.erreur;
  try {
    const crees = await genererAbonnementsDus(acces.user.id, dateDuJourLubumbashi());
    return NextResponse.json({ crees, livres: false });
  } catch (e) {
    return erreurJson(e);
  }
}
