import { NextResponse } from "next/server";
import { preparerExtourne } from "@/lib/saisie-assistee-db";
import { dateDuJourLubumbashi } from "@/lib/saisie-assistee";
import { erreurJson, exigerSaisie } from "@/lib/saisie-assistee-api";

export async function POST(req: Request) {
  const acces = await exigerSaisie();
  if (acces.erreur) return acces.erreur;
  const body = (await req.json().catch(() => null)) as {
    ecritureId?: string;
    dateEcriture?: string;
  } | null;
  try {
    const id = await preparerExtourne(
      String(body?.ecritureId || ""),
      String(body?.dateEcriture || dateDuJourLubumbashi()),
      acces.user.id
    );
    return NextResponse.json({ id, livres: false }, { status: 201 });
  } catch (e) {
    return erreurJson(e);
  }
}
