import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canManageUsers } from "@/lib/roles";
import {
  listerSoldesTresorerie,
  resetSoldesTresorerie,
} from "@/lib/tresorerie-ops";

export const dynamic = "force-dynamic";

/** Ordonnateur uniquement — remet à zéro les soldes classe 5 (exercice ouvert). */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canManageUsers(user.role)) {
    return NextResponse.json(
      { erreur: "Seul l’ordonnateur peut vider les caisses." },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  try {
    const avant = await listerSoldesTresorerie();
    const result = await resetSoldesTresorerie({
      utilisateurId: user.id,
      confirmation: String(body?.confirmation || ""),
    });
    const apres = await listerSoldesTresorerie();
    return NextResponse.json({
      ...result,
      soldesAvant: avant,
      soldesApres: apres,
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    if (msg === "CONFIRMATION_REQUISE") {
      return NextResponse.json(
        {
          erreur:
            "Confirmation requise : saisir VIDER pour remettre les soldes trésorerie à zéro.",
        },
        { status: 400 }
      );
    }
    if (msg === "AUCUN_EXERCICE") {
      return NextResponse.json(
        { erreur: "Aucun exercice ouvert." },
        { status: 400 }
      );
    }
    if (msg.startsWith("Fonds insuffisants")) {
      return NextResponse.json({ erreur: msg }, { status: 400 });
    }
    return NextResponse.json({ erreur: msg }, { status: 400 });
  }
}
