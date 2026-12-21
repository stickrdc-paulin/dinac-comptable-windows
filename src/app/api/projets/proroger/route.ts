import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteAxes } from "@/lib/roles";
import { listAxesProjetAll } from "@/lib/axes";
import { listProrogationsProjet, prorogerProjet } from "@/lib/projet-prorogation";
import { messageErreurPeriode } from "@/lib/projet-periode";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  const url = new URL(req.url);
  const projet = url.searchParams.get("projet");
  return NextResponse.json({
    prorogations: await listProrogationsProjet(projet),
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteAxes(user.role)) {
    return NextResponse.json(
      { erreur: "La prorogation est réservée à l’Ordonnateur et au Validateur." },
      { status: 403 }
    );
  }
  const body = await req.json().catch(() => null);
  try {
    const axe = await prorogerProjet({
      axeProjetId: String(body?.axeProjetId || body?.projetId || ""),
      nouvelleDateFin: String(body?.nouvelleDateFin || body?.dateFin || ""),
      motif: String(body?.motif || ""),
      utilisateurId: user.id,
    });
    return NextResponse.json({
      ok: true,
      axe,
      axes: await listAxesProjetAll(),
      prorogations: await listProrogationsProjet(axe?.id),
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    return NextResponse.json(
      { erreur: messageErreurPeriode(msg) },
      { status: 400 }
    );
  }
}
