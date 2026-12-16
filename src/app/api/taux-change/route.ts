import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteComptes } from "@/lib/roles";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { isDevise, normalizeDevise } from "@/lib/currency";
import {
  getTauxUsdCdf,
  listTauxChange,
  upsertTauxChange,
} from "@/lib/taux-change";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureSycebnlSchema();
  const url = new URL(req.url);
  const date = url.searchParams.get("date") || new Date().toISOString().slice(0, 10);
  const [tauxUsdCdf, historique] = await Promise.all([
    getTauxUsdCdf(date),
    listTauxChange(40),
  ]);
  return NextResponse.json({
    date,
    tauxUsdCdf,
    historique,
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  // Paramètre admin / validateur uniquement — pas de fixation depuis /ecritures.
  if (!canWriteComptes(user.role)) {
    return NextResponse.json(
      {
        erreur:
          "Seul l’ordonnateur ou le validateur peut fixer le taux USD → CDF (Paramètres → Taux de change).",
      },
      { status: 403 }
    );
  }
  await ensureSycebnlSchema();
  const body = await req.json().catch(() => null);
  const dateTaux = String(body?.dateTaux || "").slice(0, 10);
  const deviseSource = normalizeDevise(body?.deviseSource || "USD");
  const deviseCible = normalizeDevise(body?.deviseCible || "CDF");
  const taux = Number(body?.taux);
  if (!dateTaux || !isDevise(deviseSource) || !isDevise(deviseCible)) {
    return NextResponse.json({ erreur: "Champs incomplets." }, { status: 400 });
  }
  try {
    const row = await upsertTauxChange({
      dateTaux,
      deviseSource,
      deviseCible,
      taux,
      sourceInfo: body?.sourceInfo ? String(body.sourceInfo) : "saisie",
    });
    return NextResponse.json({ taux: row }, { status: 201 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    const map: Record<string, string> = {
      DEVISES_IDENTIQUES: "Choisir deux devises différentes.",
      TAUX_INVALIDE: "Taux invalide (doit être > 0).",
    };
    return NextResponse.json({ erreur: map[msg] || msg }, { status: 400 });
  }
}
