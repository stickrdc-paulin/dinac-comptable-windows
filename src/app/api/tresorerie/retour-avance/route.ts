import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canSaisirEcritures } from "@/lib/roles";
import { creerRetourAvanceLogisticien } from "@/lib/tresorerie-ops";

export const dynamic = "force-dynamic";

/**
 * Retour avance : D charge (+ D caisse si rendu) / C 467100.
 * Pièces d’achat obligatoires.
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canSaisirEcritures(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  try {
    const result = await creerRetourAvanceLogisticien({
      utilisateurId: user.id,
      caisseCompteId: String(body?.caisseCompteId || ""),
      chargeCompteId: String(body?.chargeCompteId || ""),
      montantDepense: Number(body?.montantDepense || 0),
      montantRendu: Number(body?.montantRendu || 0),
      dateEcriture: String(body?.dateEcriture || ""),
      logisticienNom: body?.logisticienNom
        ? String(body.logisticienNom)
        : undefined,
      piece: body?.piece ? String(body.piece) : undefined,
      pieceJointeNom: body?.pieceJointeNom
        ? String(body.pieceJointeNom)
        : undefined,
      pieceJointeBase64: body?.pieceJointeBase64
        ? String(body.pieceJointeBase64)
        : undefined,
      libelle: body?.libelle ? String(body.libelle) : undefined,
      axeProjetId: body?.axeProjetId ? String(body.axeProjetId) : undefined,
      axeFondsId: body?.axeFondsId ? String(body.axeFondsId) : undefined,
      axeBailleurId: body?.axeBailleurId
        ? String(body.axeBailleurId)
        : undefined,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    const map: Record<string, string> = {
      PIECE_RECU_FONDS_REQUISE:
        "Retour avance : pièces justificatives d’achat obligatoires (n° et/ou fichier).",
      MONTANT_INVALIDE:
        "Indiquer au moins une dépense ou un solde rendu (montants ≥ 0, total > 0).",
      COMPTE_DEST_INCONNU: "Compte caisse ou charge inconnu.",
      SOURCE_PAS_CAISSE: "Le rendu doit aller sur une caisse.",
      COMPTE_PAS_CHARGE: "Le compte de dépense doit être une charge (classe 6).",
      COMPTE_467100_MANQUANT: "Compte 467100 introuvable — réessayez.",
      AXE_PROJET_REQUIS: "Axe projet requis.",
      AUCUN_EXERCICE: "Aucun exercice ouvert.",
      ECRITURE_NON_EQUILIBREE: "Écriture non équilibrée.",
    };
    let erreur = map[msg] || msg;
    if (msg.startsWith("Fonds insuffisants")) erreur = msg;
    return NextResponse.json({ erreur }, { status: 400 });
  }
}
