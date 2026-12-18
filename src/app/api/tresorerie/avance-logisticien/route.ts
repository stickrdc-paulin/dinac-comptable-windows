import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canSaisirEcritures } from "@/lib/roles";
import { creerAvanceLogisticien } from "@/lib/tresorerie-ops";

export const dynamic = "force-dynamic";

/** Mise à disposition : D 467100 / C caisse — pièce obligatoire. */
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
    const result = await creerAvanceLogisticien({
      utilisateurId: user.id,
      caisseCompteId: String(body?.caisseCompteId || ""),
      montant: Number(body?.montant || 0),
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
        "Mise à disposition : pièce obligatoire (bon de caisse / reçu logisticien).",
      MONTANT_INVALIDE: "Saisir un montant strictement positif.",
      COMPTE_DEST_INCONNU: "Compte caisse inconnu.",
      SOURCE_PAS_CAISSE: "La source doit être une caisse (ou mobile money).",
      COMPTE_467100_MANQUANT:
        "Compte 467100 (avances logisticiens) introuvable — réessayez.",
      PIECE_REQUISE: "Pièce obligatoire pour le journal de trésorerie.",
      AXE_PROJET_REQUIS: "Axe projet requis.",
      AUCUN_EXERCICE: "Aucun exercice ouvert.",
    };
    let erreur = map[msg] || msg;
    if (msg.startsWith("Fonds insuffisants")) erreur = msg;
    return NextResponse.json({ erreur }, { status: 400 });
  }
}
