import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { getExerciceCourant } from "@/lib/exercice";
import { canSaisirEcritures } from "@/lib/roles";
import {
  creerEcheance,
  listEcheancesSuivi,
  messageEcheance,
} from "@/lib/echeances-db";

export async function GET(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureSycebnlSchema();
  const exercice = await getExerciceCourant();
  const data = await listEcheancesSuivi(exercice?.id || null);
  return NextResponse.json(data);
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canSaisirEcritures(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  await ensureSycebnlSchema();
  const body = await req.json().catch(() => null);
  try {
    const created = await creerEcheance({
      type: String(body?.type || ""),
      libelle: String(body?.libelle || "").trim(),
      devise: String(body?.devise || "CDF"),
      montantPrincipal: Number(body?.montantPrincipal || 0),
      avecInteret: !!body?.avecInteret,
      montantInteret: Number(body?.montantInteret || 0),
      montantPenalite: Number(body?.montantPenalite || 0),
      comptePrincipalId: body?.comptePrincipalId
        ? String(body.comptePrincipalId)
        : undefined,
      compteChargeId: body?.compteChargeId
        ? String(body.compteChargeId)
        : undefined,
      compteDetteId: body?.compteDetteId ? String(body.compteDetteId) : undefined,
      compteChargeInteretId: body?.compteChargeInteretId
        ? String(body.compteChargeInteretId)
        : undefined,
      compteChargePenaliteId: body?.compteChargePenaliteId
        ? String(body.compteChargePenaliteId)
        : undefined,
      compteDetteAccessoireId: body?.compteDetteAccessoireId
        ? String(body.compteDetteAccessoireId)
        : undefined,
      dateEcheance: String(body?.dateEcheance || ""),
      dateRappel: body?.dateRappel ? String(body.dateRappel) : undefined,
      budgetLigneId: body?.budgetLigneId
        ? String(body.budgetLigneId)
        : undefined,
      rhPaiementId: body?.rhPaiementId ? String(body.rhPaiementId) : undefined,
      axeProjetId: body?.axeProjetId ? String(body.axeProjetId) : undefined,
      notes: body?.notes ? String(body.notes) : undefined,
      utilisateurId: user.id,
    });
    return NextResponse.json({ echeance: created }, { status: 201 });
  } catch (e: unknown) {
    const code = e instanceof Error ? e.message : "Erreur";
    return NextResponse.json(
      { erreur: messageEcheance(code) },
      { status: 400 }
    );
  }
}
