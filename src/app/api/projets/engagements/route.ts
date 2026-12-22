import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canAutoriserEngagement } from "@/lib/roles";
import { getExerciceCourant } from "@/lib/exercice";
import {
  autoriserEngagement,
  engagementsConstatesParProjet,
  listAutorisationsEngagement,
  plafondsEngagementParProjet,
} from "@/lib/engagement-avant-fonds-db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  const url = new URL(req.url);
  const projet = url.searchParams.get("projet");
  const exercice = await getExerciceCourant();
  return NextResponse.json({
    autorisations: await listAutorisationsEngagement(projet),
    plafonds: await plafondsEngagementParProjet(),
    engagements: await engagementsConstatesParProjet(exercice?.id || null),
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canAutoriserEngagement(user.role)) {
    return NextResponse.json(
      {
        erreur:
          "L’autorisation d’engagement est réservée à l’Ordonnateur et au Validateur.",
      },
      { status: 403 }
    );
  }
  const body = await req.json().catch(() => null);
  try {
    const exercice = await getExerciceCourant();
    const autorisation = await autoriserEngagement({
      axeProjetId: String(body?.axeProjetId || body?.projetId || ""),
      devise: String(body?.devise || "CDF"),
      montant: Number(body?.montant || 0),
      source: String(body?.source || ""),
      motif: String(body?.motif || ""),
      utilisateurId: user.id,
      exerciceId: exercice?.id || null,
    });
    return NextResponse.json({
      ok: true,
      autorisation,
      autorisations: await listAutorisationsEngagement(),
      plafonds: await plafondsEngagementParProjet(),
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    return NextResponse.json({ erreur: msg }, { status: 400 });
  }
}
