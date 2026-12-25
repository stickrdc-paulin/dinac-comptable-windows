import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getExerciceCourant } from "@/lib/exercice";
import { canSaisirEcritures, type Role } from "@/lib/roles";
import { assertJournalAutorise } from "@/lib/droits-journaux";
import {
  deviseNative,
  journalInterneDepuisSaisie,
  type LigneAssistee,
} from "@/lib/saisie-assistee";
import { messageErreurPeriode } from "@/lib/projet-periode";
import { MESSAGE_LIVRE_REEL_REFUSE } from "@/lib/livres";

export async function exigerSaisie() {
  const user = await getCurrentUser();
  if (!user) {
    return { erreur: NextResponse.json({ erreur: "Non authentifié." }, { status: 401 }) };
  }
  if (!canSaisirEcritures(user.role)) {
    return { erreur: NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 }) };
  }
  const exercice = await getExerciceCourant();
  if (exercice?.journauxClotures) {
    return { erreur: NextResponse.json({ erreur: "Les journaux sont clos." }, { status: 409 }) };
  }
  return { user };
}

export async function exigerJournalSaisie(
  user: { id: string; role: Role },
  journalCode: string
) {
  try {
    await assertJournalAutorise(user.id, user.role, journalCode);
    return null;
  } catch {
    return NextResponse.json(
      {
        erreur:
          "Ce journal n’est pas ouvert à votre compte. Demandez le droit à l’ordonnateur.",
      },
      { status: 403 }
    );
  }
}

export function lirePiece(body: Record<string, unknown> | null) {
  const lignesBrutes = Array.isArray(body?.lignes) ? body.lignes : [];
  const lignes: LigneAssistee[] = lignesBrutes.map((raw) => {
    const l = raw as Record<string, unknown>;
    return {
      compteId: String(l.compteId || ""),
      compteNumero: l.compteNumero ? String(l.compteNumero) : undefined,
      libelle: l.libelle ? String(l.libelle) : undefined,
      debit: Number(l.debit || 0),
      credit: Number(l.credit || 0),
      devise: deviseNative(String(l.devise || "CDF")),
      tiersId: l.tiersId ? String(l.tiersId) : undefined,
      axeProjetId: l.axeProjetId ? String(l.axeProjetId) : undefined,
      budgetLigneId: l.budgetLigneId ? String(l.budgetLigneId) : undefined,
      taux_cdf:
        l.taux_cdf != null && Number(l.taux_cdf) > 0 ? Number(l.taux_cdf) : undefined,
      montant_saisi: l.montant_saisi != null ? Number(l.montant_saisi) : undefined,
      devise_saisie: l.devise_saisie ? String(l.devise_saisie) : undefined,
    };
  });
  const motif =
    (body?.motifAbsence ? String(body.motifAbsence) : "") ||
    (body?.motifAbsencePiece ? String(body.motifAbsencePiece) : "");
  const reglementBrut =
    body?.reglement && typeof body.reglement === "object"
      ? (body.reglement as Record<string, unknown>)
      : null;
  return {
    journalCode: journalInterneDepuisSaisie(String(body?.journalCode || "OD")),
    dateEcriture: String(body?.dateEcriture || ""),
    piece: body?.piece ? String(body.piece) : undefined,
    libelle: String(body?.libelle || ""),
    lignes,
    axeProjetId: body?.axeProjetId ? String(body.axeProjetId) : undefined,
    budgetLigneId: body?.budgetLigneId ? String(body.budgetLigneId) : undefined,
    porteSaisie: body?.porteSaisie ? String(body.porteSaisie) : undefined,
    ligneBudgetFacultative: false,
    axeFondsId: body?.axeFondsId ? String(body.axeFondsId) : undefined,
    axeBailleurId: body?.axeBailleurId ? String(body.axeBailleurId) : undefined,
    motifAbsence: motif || undefined,
    ecritureChange: body?.ecritureChange === true,
    ecritureReglement: body?.ecritureReglement === true,
    reglement: reglementBrut
      ? {
          sens:
            String(reglementBrut.sens || "PAIEMENT") === "ENCAISSEMENT"
              ? ("ENCAISSEMENT" as const)
              : ("PAIEMENT" as const),
          compteContrepartieId: String(reglementBrut.compteContrepartieId || ""),
          compteTresoId: String(reglementBrut.compteTresoId || ""),
          montantObligation: Number(reglementBrut.montantObligation || 0),
          deviseObligation:
            String(reglementBrut.deviseObligation || "USD") === "USD"
              ? ("USD" as const)
              : ("CDF" as const),
          montantCdf: Number(reglementBrut.montantCdf || 0),
          montantUsd: Number(reglementBrut.montantUsd || 0),
        }
      : undefined,
    pieceJointeNom: body?.pieceJointeNom ? String(body.pieceJointeNom) : undefined,
    pieceJointeBase64: body?.pieceJointeBase64 ? String(body.pieceJointeBase64) : undefined,
    confirmerDoublon: body?.confirmerDoublon === true,
    achatCredit: body?.achatCredit === true,
    dateEcheance: body?.dateEcheance ? String(body.dateEcheance) : undefined,
  };
}

export function erreurJson(e: unknown) {
  const brut = e instanceof Error ? e.message : "Erreur";
  const periode = messageErreurPeriode(brut);
  const msg =
    periode !== brut
      ? periode
      : brut === "REEVAL_USD_APRES"
      ? "La réévaluation des devises est déjà enregistrée. Aucune nouvelle pièce USD n’est acceptée sur cet exercice."
      : brut === "CHANGE_FINANCIER_RESERVE"
        ? "676000 et 776000 sont réservés à la clôture des disponibilités et au règlement d’un emprunt ou d’un prêt. Le règlement commercial ne les utilise pas."
      : brut === "CHANGE_COMPTES_INVALIDES"
        ? "Pièce de change : seule la trésorerie de l’annexe SYCEBNL est autorisée."
      : brut === "COMPTE_HORS_ARBRE"
        ? "Écriture refusée : un compte n’appartient pas à l’arbre officiel SYCEBNL."
      : brut === "QUOTE_PART_SANS_EMPLOI"
        ? "Quote-part 702 refusée : elle dépasserait les charges encore en compte. Contrepasser d’abord les emplois, ou lier 702 aux charges."
        : brut;
  if (e instanceof Error && "doublon" in e && (e as { doublon?: boolean }).doublon) {
    return NextResponse.json({ erreur: msg, doublon: true }, { status: 409 });
  }
  if (brut === "JOURNAL_NON_AUTORISE") {
    return NextResponse.json(
      {
        erreur:
          "Ce journal n’est pas ouvert à votre compte. Demandez le droit à l’ordonnateur.",
      },
      { status: 403 }
    );
  }
  if (brut === "LIVRE_REEL_REFUSE") {
    return NextResponse.json(
      { erreur: MESSAGE_LIVRE_REEL_REFUSE },
      { status: 403 }
    );
  }
  return NextResponse.json({ erreur: msg }, { status: 400 });
}
