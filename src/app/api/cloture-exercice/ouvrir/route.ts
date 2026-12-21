import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ouvrirExerciceSuivantAvecReports } from "@/lib/cloture-exercice-db";
import { canWriteComptes } from "@/lib/roles";

function messageErreur(code: string) {
  const map: Record<string, string> = {
    AUCUN_EXERCICE: "Aucun exercice ouvert.",
    JOURNAUX_ENCORE_OUVERTS:
      "Clôturez d’abord les journaux de l’exercice, puis ouvrez l’exercice suivant.",
    REPORTS_NON_PRETS:
      "Les reports à-nouveaux ne sont pas prêts : chaque devise doit équilibrer, sans conversion.",
    EXERCICE_SUIVANT_INCONNU: "Exercice suivant introuvable.",
    EXERCICE_SUIVANT_EXISTE: "L’exercice suivant existe déjà.",
    EXERCICE_SUIVANT_CLOTURE:
      "L’exercice suivant est déjà clôturé. Les reports ne peuvent pas y être écrits.",
    EXERCICE_DEJA_CLOTURE: "Cet exercice est déjà clôturé.",
    REPORTS_DEJA_FAITS: "Les reports à-nouveaux de cet exercice sont déjà enregistrés.",
    CONFIRMATION_OUVERTURE:
      "Pour reporter les soldes, recopiez exactement la phrase demandée.",
    JOURNAUX_CLOTURES:
      "Les journaux de l’exercice ouvert sont clos. Aucune nouvelle pièce n’est acceptée.",
    ECRITURE_NON_EQUILIBREE_NATIF:
      "Reports refusés : chaque devise native doit équilibrer.",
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
    const resultat = await ouvrirExerciceSuivantAvecReports({
      utilisateurId: user.id,
      confirmation: String(body?.confirmation || ""),
      exerciceCode: String(body?.exercice || ""),
    });
    return NextResponse.json({ ok: true, ...resultat });
  } catch (e: unknown) {
    const code = e instanceof Error ? e.message : "Erreur";
    return NextResponse.json({ erreur: messageErreur(code) }, { status: 400 });
  }
}
