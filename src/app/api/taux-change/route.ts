import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import {
  getTauxPairJour,
  listTauxChange,
  upsertTauxDirection,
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
    tauxAchatUsd: pair.tauxAchatUsd,
    tauxVenteUsd: pair.tauxVenteUsd,
    tauxDirectionUsd: pair.tauxDirectionUsd,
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
          "Seul l’ordonnateur peut fixer et valider les taux d’achat et de vente USD (Paramètres → Taux de change).",
      },
      { status: 403 }
    );
  }
  await ensureSycebnlSchema();
  const body = await req.json().catch(() => null);
  const dateTaux = String(body?.dateTaux || "").slice(0, 10);
  const tauxAchatUsd = Number(body?.tauxAchatUsd);
  const tauxVenteUsd = Number(body?.tauxVenteUsd);
  const tauxDirectionUsd = Number(
    body?.tauxDirectionUsd != null && body?.tauxDirectionUsd !== ""
      ? body.tauxDirectionUsd
      : tauxAchatUsd
  );
  if (!dateTaux) {
    return NextResponse.json({ erreur: "Date d’effet requise." }, { status: 400 });
  }
  if (!(tauxAchatUsd > 0) || !(tauxVenteUsd > 0) || !(tauxDirectionUsd > 0)) {
    return NextResponse.json(
      {
        erreur:
          "Les taux sont obligatoires et doivent être > 0 (achat, vente et direction : FC pour 1 USD).",
      },
      { status: 400 }
    );
  }
  try {
    const pair = await upsertTauxPairAdmin({
      dateTaux,
      tauxAchatUsd,
      tauxVenteUsd,
      sourceInfo: body?.sourceInfo
        ? String(body.sourceInfo)
        : "parametre-admin",
    });
    const direction = await upsertTauxDirection({
      dateTaux,
      tauxDirectionUsd,
      sourceInfo: body?.sourceInfo
        ? `direction|${String(body.sourceInfo)}`
        : "direction|parametre-admin",
    });
    return NextResponse.json(
      {
        tauxAchatUsd: pair.achat,
        tauxVenteUsd: pair.vente,
        tauxDirectionUsd: direction,
      },
      { status: 201 }
    );
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    const map: Record<string, string> = {
      DEVISES_IDENTIQUES: "Choisir deux devises différentes.",
      TAUX_INVALIDE: "Taux invalide (doit être > 0).",
      TAUX_FC_PAR_USD_ATTENDU:
        "Indiquer les taux en FC pour 1 USD (ex. achat 2300, vente 2280) — plus de taux inverse.",
    };
    return NextResponse.json({ erreur: map[msg] || msg }, { status: 400 });
  }
}
