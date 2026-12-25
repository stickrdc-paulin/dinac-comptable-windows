import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { enregistrerReevaluationDevises } from "@/lib/cloture-exercice-db";
import { canWriteComptes } from "@/lib/roles";

function messageErreur(code: string) {
  const map: Record<string, string> = {
    AUCUN_EXERCICE: "Aucun exercice ouvert.",
    EXERCICE_DEJA_CLOTURE: "Cet exercice est déjà clôturé.",
    JOURNAUX_CLOTURES:
      "Les journaux de l’exercice sont clos. La réévaluation se fait avant cette clôture.",
    REEVAL_DEJA_FAITE: "La réévaluation de cet exercice est déjà enregistrée.",
    AUCUN_ECART_REEVAL:
      "Aucun écart à enregistrer. Les soldes USD restent en USD.",
    REEVAL_SANS_GAIN_CHANGE:
      "La clôture des devises suit le chapitre 22.",
    CONFIRMATION_REEVAL:
      "Pour réévaluer les devises, recopiez exactement la phrase demandée.",
    COMPTES_REEVAL_MANQUANTS:
      "Comptes officiels de clôture des devises manquants (676, 776, écarts de conversion, provision).",
    AXE_PROJET_REQUIS: "Axe projet obligatoire sur chaque écriture.",
    TAUX_MANQUANT: "Taux d’achat USD manquant.",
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
    const etat = await enregistrerReevaluationDevises({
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
