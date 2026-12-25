import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canChoisirFondsCloture, canWriteComptes } from "@/lib/roles";
import {
  cloturerProjet,
  lireEtatClotureProjet,
  listProjetsCloture,
} from "@/lib/cloture-projet-db";
import { messageErreurClotureProjet } from "@/lib/cloture-projet";
import { messageErreurPeriode } from "@/lib/projet-periode";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  const url = new URL(req.url);
  const projet = url.searchParams.get("projet");
  const date = url.searchParams.get("date");
  return NextResponse.json({
    projets: await listProjetsCloture(),
    etat: await lireEtatClotureProjet(projet, date),
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteComptes(user.role)) {
    return NextResponse.json(
      { erreur: "La clôture de projet est réservée à l’Ordonnateur et au Validateur." },
      { status: 403 }
    );
  }
  const body = await req.json().catch(() => null);
  const etatLu = await lireEtatClotureProjet(
    String(body?.axeProjetId || ""),
    String(body?.dateCloture || "")
  );
  if (etatLu.reliquat.aReliquat && !canChoisirFondsCloture(user.role)) {
    return NextResponse.json(
      {
        erreur:
          "Le choix des fonds non utilisés est réservé à l’ordonnateur.",
      },
      { status: 403 }
    );
  }
  try {
    const etat = await cloturerProjet({
      axeProjetId: String(body?.axeProjetId || ""),
      dateCloture: String(body?.dateCloture || ""),
      confirmation: String(body?.confirmation || ""),
      utilisateurId: user.id,
      motif: String(body?.motif || ""),
      choixFonds: String(body?.choixFonds || ""),
      accordBailleur: String(body?.accordBailleur || ""),
      projetCibleId: String(body?.projetCibleId || ""),
    });
    return NextResponse.json({ ok: true, etat });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    const erreur =
      messageErreurClotureProjet(msg) || messageErreurPeriode(msg);
    return NextResponse.json({ erreur }, { status: 400 });
  }
}
