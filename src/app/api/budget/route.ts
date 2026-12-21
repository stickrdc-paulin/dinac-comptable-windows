import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  deleteBudgetLigne,
  ensureBudgetSeed,
  listBudgetLignes,
  upsertBudgetLigne,
} from "@/lib/budget";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { getExerciceParCode } from "@/lib/exercice";
import { canWriteBudget } from "@/lib/roles";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureSycebnlSchema();
  const code = new URL(req.url).searchParams.get("exercice") || "";
  const exercice = await getExerciceParCode(code);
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
  const body = await req.json().catch(() => null);
  const exercice = await getExerciceParCode(String(body?.exercice || ""));
  if (!exercice) {
    return NextResponse.json({ erreur: "Aucun exercice ouvert." }, { status: 400 });
  }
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
      montantPrevisionnelUsd: Number(
        body?.montantPrevisionnelUsd ?? body?.montant_previsionnel_usd ?? 0
      ),
      typeLigne: body?.typeLigne ?? body?.type_ligne ?? null,
      phaseProjet: body?.phaseProjet ?? body?.phase_projet ?? null,
      montantEngagement: Number(
        body?.montantEngagement ?? body?.montant_engagement ?? 0
      ),
      axeProjetId: body?.axeProjetId || body?.axe_projet_id || null,
      axeFondsId: body?.axeFondsId || body?.axe_fonds_id || null,
      axeBailleurId: body?.axeBailleurId || body?.axe_bailleur_id || null,
      axeFinancementId:
        body?.axeFinancementId || body?.axe_financement_id || null,
      axeType: body?.axeType || body?.axe_type || null,
      actif: body?.actif !== false,
    });
    const lignes = await listBudgetLignes(exercice.id);
    return NextResponse.json({ ok: true, id, lignes }, { status: 201 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    const map: Record<string, string> = {
      LIBELLE_REQUIS: "Le libellé est requis.",
      MONTANT_INVALIDE: "Montant prévisionnel invalide (≥ 0).",
      TYPE_LIGNE_REQUIS: "Choisissez Ressource ou Dépense.",
      PHASE_PROJET_REQUISE:
        "Une ligne de dépense doit indiquer Préparation ou Exécution.",
      COMPTE_BUDGET_SANS_TYPE:
        "Le compte OHADA n’a pas pu être posé pour ce type. La ligne n’est pas enregistrée.",
      LIGNE_INTROUVABLE: "Ligne budgétaire introuvable.",
      AXE_FINANCEMENT_REQUIS:
        "Chaque ligne budgétaire doit appartenir à un projet ou un financement (fonds / bailleur).",
      AXE_INTROUVABLE: "Axe projet / financement introuvable.",
      AXE_TYPE_INVALIDE: "Type d’axe invalide pour ce rattachement.",
      AXE_INACTIF: "Cet axe est inactif — réactivez-le ou choisissez-en un autre.",
      PROJET_CLOS:
        "Ce projet est clos. Le budget ne peut plus être modifié. La consultation reste ouverte.",
    };
    return NextResponse.json(
      { erreur: map[msg] || msg },
      { status: 400 }
    );
  }
}
