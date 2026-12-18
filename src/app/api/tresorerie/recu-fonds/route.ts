import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canSaisirEcritures } from "@/lib/roles";
import {
  creerRecuFonds,
  type ContrepartieDepot,
} from "@/lib/tresorerie-ops";

export const dynamic = "force-dynamic";

const CONTREPARTIES: ContrepartieDepot[] = [
  "fonds_propres",
  "emprunt_161",
  "bailleur_408",
  "bailleur_162_462",
  "bailleur_701", // legacy alias → 162/462
];

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canSaisirEcritures(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const contrepartie = String(body?.contrepartie || "") as ContrepartieDepot;
  if (!CONTREPARTIES.includes(contrepartie)) {
    return NextResponse.json(
      {
        erreur:
          "Contrepartie invalide : bailleur_162_462 (App. 8), emprunt_161, bailleur_408, fonds_propres.",
      },
      { status: 400 }
    );
  }

  try {
    const result = await creerRecuFonds({
      utilisateurId: user.id,
      destinationCompteId: String(body?.destinationCompteId || ""),
      contrepartie,
      montant: Number(body?.montant || 0),
      devise: body?.devise ? String(body.devise) : undefined,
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
      axeFondsId: body?.axeFondsId ? String(body.axeFondsId) : undefined,
      axeBailleurId: body?.axeBailleurId
        ? String(body.axeBailleurId)
        : undefined,
      ratioInvestissement:
        body?.ratioInvestissement != null
          ? Number(body.ratioInvestissement)
          : undefined,
      montantInvestissement:
        body?.montantInvestissement != null
          ? Number(body.montantInvestissement)
          : undefined,
      montantAdministration:
        body?.montantAdministration != null
          ? Number(body.montantAdministration)
          : undefined,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    const map: Record<string, string> = {
      PIECE_RECU_FONDS_REQUISE:
        "Reçu de fonds : pièce obligatoire (n° de pièce et/ou fichier justificatif). Pas de motif d’absence.",
      MONTANT_INVALIDE: "Saisir un montant strictement positif.",
      REPARTITION_162_462_INVALIDE:
        "Répartition 162/462 invalide : investissement + administration doit égaler le montant.",
      COMPTE_DEST_INCONNU: "Compte de destination inconnu ou inactif.",
      SOUS_COMPTE_DEVISE_MANQUANT:
        "Compte parent sans sous-compte pour cette devise — créez les sous-comptes CDF et USD.",
      DEVISE_COMPTE_INCOMPATIBLE:
        "La devise du paiement ne correspond pas au compte (utilisez le sous-compte CDF ou USD).",
      DEST_PAS_TRESORERIE:
        "La destination doit être un compte de trésorerie (caisse, banque ou mobile money).",
      PIECE_REQUISE:
        "Pièce jointe obligatoire pour ce journal de trésorerie.",
      AXE_PROJET_REQUIS: "Axe projet requis pour ce profil.",
      ECRITURE_NON_EQUILIBREE: "Écriture non équilibrée.",
      AUCUN_EXERCICE: "Aucun exercice ouvert.",
      JOURNAL_INCONNU: "Journal inconnu (CA / BQ / MM).",
    };
    let erreur = map[msg] || msg;
    if (msg.startsWith("CONTREPARTIE_MANQUANTE:")) {
      erreur = `Compte de contrepartie manquant (${msg.slice("CONTREPARTIE_MANQUANTE:".length)}).`;
    } else if (msg.startsWith("Fonds insuffisants")) {
      erreur = msg;
    }
    return NextResponse.json({ erreur }, { status: 400 });
  }
}
