import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canValiderPaie, canWriteRh } from "@/lib/roles";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { isPeriodeRh } from "@/lib/rh";
import {
  cloturerMoisPaie,
  controlerEtablirOrdre,
  cumulsAnnee,
  fondsSalaires,
  historiqueBases,
  listerBulletins,
  livrePaie,
  majPointage,
  modeleEcritureMois,
  periodeEstClose,
  preparerMois,
  validerBulletin,
} from "@/lib/rh-paie-db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureSycebnlSchema();
  const url = new URL(req.url);
  const periode = url.searchParams.get("periode") || "";
  const vue = url.searchParams.get("vue") || "mois";
  if (periode && !isPeriodeRh(periode)) {
    return NextResponse.json({ erreur: "Période AAAA-MM invalide." }, { status: 400 });
  }
  try {
    if (vue === "livre") {
      return NextResponse.json({ livre: await livrePaie(periode) });
    }
    if (vue === "cumuls") {
      const annee = url.searchParams.get("annee") || periode.slice(0, 4);
      return NextResponse.json({ cumuls: await cumulsAnnee(annee) });
    }
    if (vue === "historique") {
      return NextResponse.json({
        historique: await historiqueBases(url.searchParams.get("agent") || ""),
      });
    }
    if (vue === "modele") {
      return NextResponse.json(await modeleEcritureMois(periode));
    }
    const [bulletins, fonds, close] = await Promise.all([
      listerBulletins(periode),
      fondsSalaires(),
      periode ? periodeEstClose(periode) : Promise.resolve(false),
    ]);
    return NextResponse.json({ bulletins, fonds, cloture: close, periode });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    return NextResponse.json({ erreur: msg }, { status: 400 });
  }
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteRh(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  await ensureSycebnlSchema();
  const body = await req.json().catch(() => null);
  const action = String(body?.action || "");
  const periode = String(body?.periode || "").trim();
  const actions = ["preparer", "pointage", "valider", "ordre", "cloturer"] as const;
  type ActionPaie = (typeof actions)[number];
  if (!(actions as readonly string[]).includes(action)) {
    return NextResponse.json({ erreur: "Action inconnue." }, { status: 400 });
  }
  const act = action as ActionPaie;
  if (
    (act === "valider" || act === "ordre" || act === "cloturer") &&
    !canValiderPaie(user.role)
  ) {
    return NextResponse.json(
      {
        erreur:
          "La validation du bulletin, l’ordre de paiement et la clôture du mois sont réservés à l’ordonnateur et au validateur.",
      },
      { status: 403 }
    );
  }
  try {
    switch (act) {
      case "preparer":
        return NextResponse.json(await preparerMois(periode, user.id));
      case "pointage":
        return NextResponse.json({
          bulletin: await majPointage({
            bulletinId: String(body?.bulletinId || ""),
            joursPointes: Number(body?.joursPointes),
          }),
        });
      case "valider":
        return NextResponse.json({
          bulletin: await validerBulletin(String(body?.bulletinId || "")),
        });
      case "ordre":
        return NextResponse.json(await controlerEtablirOrdre(periode, user.id));
      case "cloturer":
        return NextResponse.json(await cloturerMoisPaie(periode, user.id));
      default: {
        const _exhaustive: never = act;
        return NextResponse.json(
          { erreur: `Action inconnue (${String(_exhaustive)}).` },
          { status: 400 }
        );
      }
    }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    return NextResponse.json({ erreur: msg }, { status: 400 });
  }
}
