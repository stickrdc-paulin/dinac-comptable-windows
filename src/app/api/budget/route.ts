import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  deleteBudgetLigne,
  ensureBudgetSeed,
  listBudgetLignes,
  upsertBudgetLigne,
} from "@/lib/budget";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { getExerciceCourant } from "@/lib/exercice";
import { canWriteBudget } from "@/lib/roles";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureSycebnlSchema();
  const exercice = await getExerciceCourant();
  if (!exercice) {
    return NextResponse.json({ erreur: "Aucun exercice ouvert." }, { status: 400 });
  }
  await ensureBudgetSeed(exercice.id);
  const lignes = await listBudgetLignes(exercice.id);
  return NextResponse.json({ exercice, lignes });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  // Ordonnateur / Validateur paramètrent ; Préparateur/Vérificateur/Lecteur : lecture seule.
  // Le budget ne bloque jamais la saisie d’écritures (contrôle uniquement ici).
  if (!canWriteBudget(user.role)) {
    return NextResponse.json(
      { erreur: "Droits insuffisants pour modifier le budget." },
      { status: 403 }
    );
  }
  await ensureSycebnlSchema();
  const exercice = await getExerciceCourant();
  if (!exercice) {
    return NextResponse.json({ erreur: "Aucun exercice ouvert." }, { status: 400 });
  }
  const body = await req.json().catch(() => null);
  const action = String(body?.action || "upsert");

  try {
    if (action === "delete") {
      const id = String(body?.id || "");
      if (!id) {
        return NextResponse.json({ erreur: "Identifiant requis." }, { status: 400 });
      }
      await deleteBudgetLigne(id);
      return NextResponse.json({ ok: true });
    }

    const id = await upsertBudgetLigne({
      id: body?.id ? String(body.id) : undefined,
      exerciceId: exercice.id,
      code: String(body?.code || ""),
      libelle: String(body?.libelle || ""),
      comptePrefixe: String(body?.comptePrefixe || body?.compte_prefixe || ""),
      montantPrevisionnel: Number(body?.montantPrevisionnel ?? body?.montant_previsionnel),
      axeProjetId: body?.axeProjetId || body?.axe_projet_id || null,
      actif: body?.actif !== false,
    });
    const lignes = await listBudgetLignes(exercice.id);
    return NextResponse.json({ ok: true, id, lignes }, { status: 201 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    const map: Record<string, string> = {
      CODE_LIBELLE_PREFIXE_REQUIS: "Code, libellé et préfixe de compte sont requis.",
      MONTANT_INVALIDE: "Montant prévisionnel invalide (≥ 0).",
      LIGNE_INTROUVABLE: "Ligne budgétaire introuvable.",
    };
    return NextResponse.json(
      { erreur: map[msg] || msg },
      { status: 400 }
    );
  }
}
