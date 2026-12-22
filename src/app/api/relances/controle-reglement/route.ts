import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canSaisirEcritures } from "@/lib/roles";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { getExerciceCourant } from "@/lib/exercice";
import { getSoldesFondsParProjets } from "@/lib/projet-fonds";
import { normalizeDevise } from "@/lib/currency";
import { controleReglement } from "@/lib/relances-suivi";
import { soldeOuvertTiers, tresorerieDisponibleParDevise } from "@/lib/relances-db";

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
  const devise = normalizeDevise(body?.devise);
  const montant = Number(body?.montant || 0);
  const tiersId = body?.tiersId ? String(body.tiersId) : "";
  const projetId = body?.projetId ? String(body.projetId) : "";
  const porte = String(body?.porte || "SORTIE");
  const soldeDemande = Number(body?.soldeOuvert || 0);
  const soldeOuvert = tiersId
    ? (await soldeOuvertTiers(tiersId, devise)) || Math.abs(soldeDemande)
    : Math.abs(soldeDemande);
  const tresorerie = await tresorerieDisponibleParDevise();
  let projetDisponible = 0;
  if (projetId) {
    const exercice = await getExerciceCourant();
    const soldes = await getSoldesFondsParProjets(exercice?.id || null);
    const natif = soldes[projetId]?.natif;
    projetDisponible =
      devise === "USD"
        ? Number(natif?.disponibleUsd || 0)
        : Number(natif?.disponibleCdf || 0);
  }
  const controle = controleReglement({
    montant,
    soldeOuvert: soldeOuvert || Math.abs(soldeDemande) || montant,
    devise,
    tresorerieDisponible: porte === "ENTREE" ? Number.POSITIVE_INFINITY : tresorerie[devise],
    projetDisponible,
    consommeFondsProjet: porte === "SORTIE" && Boolean(projetId),
  });
  if (!controle.ok) {
    return NextResponse.json({ erreur: controle.erreur, ok: false }, { status: 400 });
  }
  return NextResponse.json({
    ok: true,
    pieceEcrite: false,
    message: "Le règlement peut être ouvert. Rien n’est écrit avant confirmation.",
  });
}
