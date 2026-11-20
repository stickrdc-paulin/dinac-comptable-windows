import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { pullComptes } from "@/lib/sync";

export async function GET(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }

  const url = new URL(req.url);
  const entity = (url.searchParams.get("entity") || "comptes").toLowerCase();
  const since = url.searchParams.get("since");

  if (entity !== "comptes" && entity !== "compte") {
    return NextResponse.json(
      { erreur: `Entité non supportée (tranche 1): ${entity}` },
      { status: 400 }
    );
  }

  try {
    const records = await pullComptes(since);
    return NextResponse.json({
      entity: "comptes",
      serveur_heure: new Date().toISOString(),
      since: since || null,
      count: records.length,
      records,
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur pull";
    return NextResponse.json({ erreur: msg }, { status: 500 });
  }
}
