import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createEcritureEquilibree } from "@/lib/accounting";
import { CANAL_JOURNAL } from "@/lib/canal-journal";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { canSaisirEcritures } from "@/lib/roles";
import {
  marquerPorte,
  messageEcheance,
  preparerConstatation,
} from "@/lib/echeances-db";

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
  const id = String(body?.id || "").trim();
  if (!id) {
    return NextResponse.json({ erreur: "Échéance manquante." }, { status: 400 });
  }
  try {
    const prep = await preparerConstatation(id);
    if (!prep.row.axe_projet_id) {
      return NextResponse.json(
        { erreur: "Axe projet obligatoire pour porter au bilan." },
        { status: 400 }
      );
    }
    const created = await createEcritureEquilibree({
      canal: CANAL_JOURNAL,
      journalCode: "OD",
      dateEcriture: prep.row.date_echeance,
      piece: `ECH-${prep.row.date_echeance}`,
      libelle: `Échéance — ${prep.row.libelle}`,
      lignes: prep.lignes.map((l) => ({
        compteId: l.compteId,
        libelle: l.libelle,
        debit: l.debit,
        credit: l.credit,
        devise: l.devise,
      })),
      utilisateurId: user.id,
      axeProjetId: prep.row.axe_projet_id,
      pieceJustifieeAbsence: true,
      motifAbsencePiece: "Constatation d’échéance due — pièce interne",
    });
    const ecritureId = created?.id ? String(created.id) : "";
    if (ecritureId) await marquerPorte(id, ecritureId);
    return NextResponse.json({ ecriture: created }, { status: 201 });
  } catch (e: unknown) {
    const code = e instanceof Error ? e.message : "Erreur";
    return NextResponse.json(
      { erreur: messageEcheance(code) },
      { status: 400 }
    );
  }
}
