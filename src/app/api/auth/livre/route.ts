import { NextResponse } from "next/server";
import { changerLivreSession } from "@/lib/auth";
import { LIVRE_LABELS } from "@/lib/livres";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  try {
    const user = await changerLivreSession(body?.livre, req);
    return NextResponse.json({
      utilisateur: user,
      livre: user.livre,
      libelle: LIVRE_LABELS[user.livre],
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Erreur";
    if (msg === "NON_AUTHENTIFIE") {
      return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
    }
    return NextResponse.json(
      { erreur: "Ce compte reste dans le livre d’exercice." },
      { status: 403 }
    );
  }
}
