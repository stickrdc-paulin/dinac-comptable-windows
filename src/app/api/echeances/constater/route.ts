import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createEcritureEquilibree } from "@/lib/accounting";
import { CANAL_JOURNAL } from "@/lib/canal-journal";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { canEcrireDirectement } from "@/lib/roles";
import { messageEcheance, porterEcheanceAuBilan } from "@/lib/echeances-db";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canEcrireDirectement(user.role)) {
    return NextResponse.json(
      {
        erreur:
          "La constatation d’échéance dans les livres est réservée à l’ordonnateur et au validateur.",
      },
      { status: 403 }
    );
  }
  await ensureSycebnlSchema();
  const body = await req.json().catch(() => null);
  const id = String(body?.id || "").trim();
  if (!id) {
    return NextResponse.json({ erreur: "Échéance manquante." }, { status: 400 });
  }
  try {
    const created = await porterEcheanceAuBilan(id, async (prep) => {
      return createEcritureEquilibree({
        canal: CANAL_JOURNAL,
        journalCode: "OD",
        dateEcriture: prep.row.date_echeance,
        piece: `ECH-${prep.row.id}`,
        libelle: `Échéance — ${prep.row.libelle}`,
        lignes: prep.lignes.map((l) => ({
          compteId: l.compteId,
          libelle: l.libelle,
          debit: l.debit,
          credit: l.credit,
          devise: l.devise,
        })),
        utilisateurId: user.id,
        axeProjetId: prep.row.axe_projet_id || undefined,
        budgetLigneId: prep.row.budget_ligne_id || undefined,
        requireBudgetLigne: true,
        pieceJustifieeAbsence: true,
        motifAbsencePiece: "Constatation d’échéance due — pièce interne",
      });
    });
    return NextResponse.json({ ecriture: created }, { status: 201 });
  } catch (e: unknown) {
    const code = e instanceof Error ? e.message : "Erreur";
    return NextResponse.json(
      { erreur: messageEcheance(code) },
      { status: 400 }
    );
  }
}
