import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canSaisirEcritures } from "@/lib/roles";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { preciserEcheanceAchat } from "@/lib/achat-credit-echeance-db";
import { messageEcheance } from "@/lib/echeances";
import { MSG_ECHEANCE_ACHAT } from "@/lib/achat-credit-echeance";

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
    const id = await preciserEcheanceAchat({
      ecritureId: body?.ecritureId ? String(body.ecritureId) : undefined,
      brouillardId: body?.brouillardId ? String(body.brouillardId) : undefined,
      dateEcheance: String(body?.dateEcheance || ""),
      utilisateurId: user.id,
    });
    return NextResponse.json({ id }, { status: 201 });
  } catch (e: unknown) {
    const brut = e instanceof Error ? e.message : "Erreur";
    const erreur =
      brut === MSG_ECHEANCE_ACHAT ? MSG_ECHEANCE_ACHAT : messageEcheance(brut) || brut;
    return NextResponse.json({ erreur }, { status: 400 });
  }
}
