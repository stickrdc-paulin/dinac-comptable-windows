import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteRh } from "@/lib/roles";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { loadTauxPaie, sauverTauxPaie } from "@/lib/rh-paie-db";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureSycebnlSchema();
  return NextResponse.json({ taux: await loadTauxPaie() });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteRh(user.role) || user.role !== "administrateur") {
    return NextResponse.json(
      { erreur: "Seul l’administrateur peut modifier les taux." },
      { status: 403 }
    );
  }
  await ensureSycebnlSchema();
  const body = (await req.json().catch(() => null)) || {};
  try {
    const taux = await sauverTauxPaie(body as Record<string, unknown>);
    return NextResponse.json({ taux });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    return NextResponse.json({ erreur: msg }, { status: 400 });
  }
}
