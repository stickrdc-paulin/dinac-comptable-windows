import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canSaisirEcritures } from "@/lib/roles";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { finaliserRelance } from "@/lib/relances-finaliser-db";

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
  try {
    const saved = await finaliserRelance({
      origine: String(body?.origine || ""),
      origineId: String(body?.origineId || ""),
      tiersId: body?.tiersId ? String(body.tiersId) : null,
      devise: String(body?.devise || "CDF"),
      montant: Number(body?.montant || 0),
      dateRelance: String(body?.dateRelance || ""),
      joursRetard: Number(body?.joursRetard || 0),
      texte: String(body?.texte || ""),
      projetId: body?.projetId ? String(body.projetId) : null,
      budgetLigneId: body?.budgetLigneId ? String(body.budgetLigneId) : null,
      utilisateurId: user.id,
    });
    return NextResponse.json(
      {
        relance: saved,
        envoye: false,
        pieceEcrite: false,
        message:
          "Relance finalisée. Rien n’a été envoyé. Aucune pièce n’a été écrite. La dette reste ouverte tant que le paiement n’est pas validé.",
      },
      { status: 201 }
    );
  } catch (e: unknown) {
    const erreur = e instanceof Error ? e.message : "Relance refusée.";
    return NextResponse.json({ erreur }, { status: 400 });
  }
}
