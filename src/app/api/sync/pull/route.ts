import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { pullEntity, SYNC_ENTITIES } from "@/lib/sync";

export async function GET(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }

  const url = new URL(req.url);
  const entity = url.searchParams.get("entity") || "all";
  const since = url.searchParams.get("since");

  try {
    await ensureSycebnlSchema();
    const result = await pullEntity(entity, since);
    return NextResponse.json({
      ...result,
      serveur_heure: new Date().toISOString(),
      since: since || null,
      entities_disponibles: ["all", ...SYNC_ENTITIES],
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur pull";
    const status = msg.includes("inconnue") ? 400 : 500;
    return NextResponse.json({ erreur: msg }, { status });
  }
}
