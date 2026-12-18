import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canSaisirEcritures } from "@/lib/roles";
import { creerRetourCaisseBanque } from "@/lib/tresorerie-ops";

export const dynamic = "force-dynamic";

/** Remise / retour caisse → banque (D banque / C caisse), pièce obligatoire. */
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
    const result = await creerRetourCaisseBanque({
      utilisateurId: user.id,
      caisseCompteId: String(body?.caisseCompteId || ""),
      banqueCompteId: String(body?.banqueCompteId || ""),
      montant: Number(body?.montant || 0),
      dateEcriture: String(body?.dateEcriture || ""),
      piece: body?.piece ? String(body.piece) : undefined,
      pieceJointeNom: body?.pieceJointeNom
        ? String(body.pieceJointeNom)
        : undefined,
      pieceJointeBase64: body?.pieceJointeBase64
        ? String(body.pieceJointeBase64)
        : undefined,
      libelle: body?.libelle ? String(body.libelle) : undefined,
      axeProjetId: body?.axeProjetId ? String(body.axeProjetId) : undefined,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    const map: Record<string, string> = {
      PIECE_RECU_FONDS_REQUISE:
        "Retour caisse : pièce obligatoire (n° ou fichier justificatif).",
      MONTANT_INVALIDE: "Saisir un montant strictement positif.",
      CONTREPARTIE_IDENTIQUE: "Caisse et banque doivent être distinctes.",
      COMPTE_DEST_INCONNU: "Compte caisse ou banque inconnu.",
      SOURCE_PAS_CAISSE:
        "La source doit être un compte caisse (ou mobile money assimilé).",
      DEST_PAS_BANQUE: "La destination doit être un compte banque (52x).",
      PIECE_REQUISE: "Pièce obligatoire pour le journal banque.",
      AXE_PROJET_REQUIS: "Axe projet requis pour ce profil.",
      AUCUN_EXERCICE: "Aucun exercice ouvert.",
    };
    let erreur = map[msg] || msg;
    if (msg.startsWith("Fonds insuffisants")) {
      erreur = msg;
    }
    return NextResponse.json({ erreur }, { status: 400 });
  }
}
