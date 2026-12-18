import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canSaisirEcritures } from "@/lib/roles";
import {
  constaterFondsNonConsommes,
  extournerFondsNonConsommes,
} from "@/lib/cloture-fonds-projet";

export const dynamic = "force-dynamic";

/**
 * App. 8 §5 — clôture / extourne fonds non consommés (162 ↔ 165).
 * POST { action: "constater" | "extourner", montant?, dateEcriture?, axeProjetId? }
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canSaisirEcritures(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const action = String(body?.action || "constater");
  const opts = {
    utilisateurId: user.id,
    montant:
      body?.montant != null && body.montant !== ""
        ? Number(body.montant)
        : undefined,
    dateEcriture: body?.dateEcriture
      ? String(body.dateEcriture)
      : undefined,
    piece: body?.piece ? String(body.piece) : undefined,
    axeProjetId: body?.axeProjetId ? String(body.axeProjetId) : undefined,
    exerciceId: body?.exerciceId ? String(body.exerciceId) : undefined,
  };

  try {
    if (action === "extourner") {
      const result = await extournerFondsNonConsommes(opts);
      return NextResponse.json(result);
    }
    if (action === "constater") {
      const result = await constaterFondsNonConsommes(opts);
      return NextResponse.json(result);
    }
    return NextResponse.json(
      { erreur: "Action invalide : constater | extourner." },
      { status: 400 }
    );
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    const map: Record<string, string> = {
      AUCUN_EXERCICE: "Aucun exercice ouvert.",
      COMPTES_162_165_MANQUANTS: "Comptes 162000 / 165000 manquants.",
      MONTANT_INVALIDE: "Montant invalide.",
    };
    return NextResponse.json(
      { erreur: map[msg] || msg },
      { status: 400 }
    );
  }
}
