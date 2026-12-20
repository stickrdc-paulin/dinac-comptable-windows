import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getExerciceCourant } from "@/lib/exercice";
import { canSaisirEcritures } from "@/lib/roles";
import {
  deviseNative,
  journalInterneDepuisSaisie,
  type LigneAssistee,
} from "@/lib/saisie-assistee";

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
    };
  });
  return {
    journalCode: journalInterneDepuisSaisie(String(body?.journalCode || "OD")),
    dateEcriture: String(body?.dateEcriture || ""),
    piece: body?.piece ? String(body.piece) : undefined,
    libelle: String(body?.libelle || ""),
    lignes,
    axeProjetId: body?.axeProjetId ? String(body.axeProjetId) : undefined,
    axeFondsId: body?.axeFondsId ? String(body.axeFondsId) : undefined,
    axeBailleurId: body?.axeBailleurId ? String(body.axeBailleurId) : undefined,
    motifAbsence: body?.motifAbsence ? String(body.motifAbsence) : undefined,
    pieceJointeNom: body?.pieceJointeNom ? String(body.pieceJointeNom) : undefined,
    pieceJointeBase64: body?.pieceJointeBase64 ? String(body.pieceJointeBase64) : undefined,
    confirmerDoublon: body?.confirmerDoublon === true,
  };
}

export function erreurJson(e: unknown) {
  const brut = e instanceof Error ? e.message : "Erreur";
  const msg =
    brut === "REEVAL_USD_APRES"
      ? "La réévaluation des devises est déjà enregistrée. Aucune nouvelle pièce USD n’est acceptée sur cet exercice."
      : brut;
  if (e instanceof Error && "doublon" in e && (e as { doublon?: boolean }).doublon) {
    return NextResponse.json({ erreur: msg, doublon: true }, { status: 409 });
  }
  return NextResponse.json({ erreur: msg }, { status: 400 });
}
