import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { cloturerJournauxExercice } from "@/lib/cloture-exercice-db";
import { canWriteComptes } from "@/lib/roles";

function messageErreur(code: string) {
  const map: Record<string, string> = {
    AUCUN_EXERCICE: "Aucun exercice ouvert.",
    EXERCICE_DEJA_CLOTURE: "Cet exercice est déjà clôturé.",
    JOURNAUX_DEJA_CLOTURES: "Les journaux de cet exercice sont déjà clos.",
    REEVAL_DUE:
      "La réévaluation des devises doit être enregistrée avant de clôturer les journaux.",
    CONFIRMATION_JOURNAUX:
      "Pour clôturer les journaux, recopiez exactement la phrase demandée.",
  };
  return map[code] || code;
}

export async function POST(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteComptes(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  try {
    const etat = await cloturerJournauxExercice({
      utilisateurId: user.id,
      confirmation: String(body?.confirmation || ""),
      exerciceCode: String(body?.exercice || ""),
    });
    return NextResponse.json({ ok: true, etat });
  } catch (e: unknown) {
    const code = e instanceof Error ? e.message : "Erreur";
    return NextResponse.json({ erreur: messageErreur(code) }, { status: 400 });
  }
}
