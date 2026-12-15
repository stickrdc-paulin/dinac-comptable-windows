import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canSaisirEcritures } from "@/lib/roles";
import { createEcritureEquilibree } from "@/lib/accounting";
import { query } from "@/lib/db";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  const res = await query(
    `SELECT e.id, e.numero, e.date_ecriture::text, e.piece, e.libelle,
            j.code AS journal, u.login AS saisi_par,
            COALESCE(SUM(l.debit),0)::text AS total_debit,
            COALESCE(SUM(l.credit),0)::text AS total_credit
     FROM ecritures e
     JOIN journaux j ON j.id = e.journal_id
     JOIN utilisateurs u ON u.id = e.cree_par
     LEFT JOIN lignes_ecriture l ON l.ecriture_id = e.id
     GROUP BY e.id, j.code, u.login
     ORDER BY e.date_ecriture DESC, e.numero DESC
     LIMIT 100`
  );
  return NextResponse.json({ ecritures: res.rows });
}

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
    const lignes = Array.isArray(body?.lignes)
      ? body.lignes.map(
          (l: {
            compteId?: string;
            libelle?: string;
            debit?: number;
            credit?: number;
            tiersId?: string;
            devise?: string;
            taux_cdf?: number;
            montant_saisi?: number;
            devise_saisie?: string;
          }) => ({
            compteId: String(l.compteId || ""),
            libelle: l.libelle ? String(l.libelle) : undefined,
            debit: Number(l.debit || 0),
            credit: Number(l.credit || 0),
            tiersId: l.tiersId ? String(l.tiersId) : undefined,
            devise: l.devise ? String(l.devise) : undefined,
            taux_cdf:
              l.taux_cdf != null && Number(l.taux_cdf) > 0
                ? Number(l.taux_cdf)
                : undefined,
            montant_saisi:
              l.montant_saisi != null ? Number(l.montant_saisi) : undefined,
            devise_saisie: l.devise_saisie
              ? String(l.devise_saisie)
              : undefined,
          })
        )
      : [];
    const motif = body?.motifAbsencePiece
      ? String(body.motifAbsencePiece).trim()
      : "";
    const pieceJointeNom = body?.pieceJointeNom
      ? String(body.pieceJointeNom).trim()
      : "";
    const pieceJointeBase64 = body?.pieceJointeBase64
      ? String(body.pieceJointeBase64)
      : "";
    const piece = body?.piece ? String(body.piece).trim() : "";
    const created = await createEcritureEquilibree({
      journalCode: String(body?.journalCode || "OD"),
      dateEcriture: String(body?.dateEcriture || ""),
      piece: piece || undefined,
      libelle: String(body?.libelle || ""),
      lignes,
      utilisateurId: user.id,
      axeProjetId: body?.axeProjetId
        ? String(body.axeProjetId)
        : undefined,
      axeFondsId: body?.axeFondsId ? String(body.axeFondsId) : undefined,
      axeBailleurId: body?.axeBailleurId
        ? String(body.axeBailleurId)
        : undefined,
      pieceJointeNom: pieceJointeNom || undefined,
      pieceJointeBase64: pieceJointeBase64 || undefined,
      pieceJustifieeAbsence:
        !!body?.pieceJustifieeAbsence ||
        (!piece && !pieceJointeNom && !!motif),
      motifAbsencePiece: motif || undefined,
    });
    return NextResponse.json({ ecriture: created }, { status: 201 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    const map: Record<string, string> = {
      ECRITURE_NON_EQUILIBREE:
        "L'écriture doit être équilibrée (contrevaleur CDF : débit = crédit > 0).",
      LIGNE_INVALIDE: "Chaque ligne doit avoir soit un débit, soit un crédit.",
      AUCUN_EXERCICE: "Aucun exercice ouvert.",
      JOURNAL_INCONNU: "Journal inconnu.",
      TAUX_MANQUANT:
        "Taux du jour manquant pour convertir USD ↔ CDF. Saisir le taux avant l'écriture mixte.",
      MONTANT_INVALIDE: "Saisir une somme supérieure à zéro.",
      CONTREPARTIE_IDENTIQUE: "La contrepartie doit être un compte différent.",
    };
    return NextResponse.json(
      { erreur: map[msg] || msg },
      { status: 400 }
    );
  }
}
