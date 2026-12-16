import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import {
  getTauxPairJour,
  listTauxChange,
  upsertTauxPairAdmin,
} from "@/lib/taux-change";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureSycebnlSchema();
  const url = new URL(req.url);
  const date =
    url.searchParams.get("date") || new Date().toISOString().slice(0, 10);
  const [pair, historique] = await Promise.all([
    getTauxPairJour(date),
    listTauxChange(40),
  ]);
  return NextResponse.json({
    date: pair.date,
    tauxUsdCdf: pair.tauxUsdCdf,
    tauxCdfUsd: pair.tauxCdfUsd,
    historique,
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  // Stick : seul l’ordonnateur (admin) fixe et valide les deux taux.
  if (user.role !== "administrateur") {
    return NextResponse.json(
      {
        erreur:
          "Seul l’ordonnateur peut fixer et valider les taux USD → CDF et CDF → USD (Paramètres → Taux de change).",
      },
      { status: 403 }
    );
  }
  await ensureSycebnlSchema();
  const body = await req.json().catch(() => null);
  const dateTaux = String(body?.dateTaux || "").slice(0, 10);
  const tauxUsdCdf = Number(body?.tauxUsdCdf);
  const tauxCdfUsd = Number(body?.tauxCdfUsd);
  if (!dateTaux) {
    return NextResponse.json({ erreur: "Date d’effet requise." }, { status: 400 });
  }
  if (!(tauxUsdCdf > 0) || !(tauxCdfUsd > 0)) {
    return NextResponse.json(
      {
        erreur:
          "Les deux taux sont obligatoires et doivent être > 0 (USD → CDF et CDF → USD).",
      },
      { status: 400 }
    );
  }
  try {
    const pair = await upsertTauxPairAdmin({
      dateTaux,
      tauxUsdCdf,
      tauxCdfUsd,
      sourceInfo: body?.sourceInfo
        ? String(body.sourceInfo)
        : "parametre-admin",
    });
    return NextResponse.json(
      {
        tauxUsdCdf: pair.usdCdf,
        tauxCdfUsd: pair.cdfUsd,
      },
      { status: 201 }
    );
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    const map: Record<string, string> = {
      DEVISES_IDENTIQUES: "Choisir deux devises différentes.",
      TAUX_INVALIDE: "Taux invalide (doit être > 0).",
    };
    return NextResponse.json({ erreur: map[msg] || msg }, { status: 400 });
  }
}
