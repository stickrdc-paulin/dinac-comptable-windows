import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  deleteBudgetLigne,
  ensureBudgetSeed,
  listBudgetLignes,
  upsertBudgetLigne,
} from "@/lib/budget";
import {
  listAvenantsBudget,
  proposerAvenantDepense,
  refuserAvenantDepense,
  validerAvenantDepense,
} from "@/lib/budget-avenant-db";
import {
  REFUS_AVENANT_DEPENSE,
  REFUS_VALIDATION_AVENANT,
} from "@/lib/budget-avenant-regles";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { getExerciceParCode } from "@/lib/exercice";
import {
  canProposerAvenantDepense,
  canValiderAvenantDepense,
  canWriteBudget,
} from "@/lib/roles";
import {
  enregistrerPartsBailleurs,
  listPartsBailleurs,
} from "@/lib/bailleur-parts";

const erreursBudget: Record<string, string> = {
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
  PARTS_PLUSIEURS_BAILLEURS:
    "Le reste du dernier bailleur s’applique à un projet à partir de deux bailleurs.",
  PARTS_BAILLEURS_PROJET:
    "Les parts doivent porter tous les bailleurs du projet.",
  PARTS_DEPASSE:
    "La somme des bailleurs déjà saisis dépasse le total Ressource. Le dernier bailleur n’est pas mis à un montant négatif.",
  MOTIF_AVENANT_REQUIS: "Le motif de l’avenant est obligatoire.",
  AVENANT_SANS_CHANGEMENT:
    "Cet avenant ne change ni le montant, ni la phase, ni le projet, ni le préfixe.",
  AVENANT_DEJA_PROPOSE:
    "Un avenant est déjà proposé pour cette ligne. L’ancienne ligne reste en vigueur.",
  AVENANT_INTROUVABLE: "Avenant introuvable.",
  AVENANT_PLUS_PROPOSE: "Cet avenant n’est plus en proposition.",
  VALIDEUR_AVENANT_REQUIS:
    "Indiquez si l’avenant est validé par le bailleur ou par le décideur.",
  [REFUS_AVENANT_DEPENSE]: REFUS_AVENANT_DEPENSE,
};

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
  const [lignes, avenants, parts] = await Promise.all([
    listBudgetLignes(exercice.id),
    listAvenantsBudget(exercice.id),
    listPartsBailleurs(exercice.id),
  ]);
  return NextResponse.json({ exercice, lignes, avenants, parts });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureSycebnlSchema();
  const body = await req.json().catch(() => null);
  const exercice = await getExerciceParCode(String(body?.exercice || ""));
  if (!exercice) {
    return NextResponse.json({ erreur: "Aucun exercice ouvert." }, { status: 400 });
  }
  const action = String(body?.action || "upsert");

  try {
    if (action === "proposer_avenant") {
      if (!canProposerAvenantDepense(user.role)) {
        return NextResponse.json(
          { erreur: "Droits insuffisants pour proposer un avenant." },
          { status: 403 }
        );
      }
      const id = await proposerAvenantDepense({
        ligneId: String(body?.id || ""),
        motif: String(body?.motif || ""),
        typeLigne: body?.typeLigne ?? body?.type_ligne ?? null,
        phaseProjet: body?.phaseProjet ?? body?.phase_projet ?? null,
        comptePrefixe: body?.comptePrefixe || body?.compte_prefixe || null,
        montantPrevisionnel: Number(
          body?.montantPrevisionnel ?? body?.montant_previsionnel
        ),
        montantPrevisionnelUsd: Number(
          body?.montantPrevisionnelUsd ?? body?.montant_previsionnel_usd ?? 0
        ),
        axeFinancementId:
          body?.axeFinancementId ||
          body?.axe_financement_id ||
          body?.axeProjetId ||
          body?.axe_projet_id ||
          null,
        utilisateurId: user.id,
      });
      const [lignes, avenants] = await Promise.all([
        listBudgetLignes(exercice.id),
        listAvenantsBudget(exercice.id),
      ]);
      return NextResponse.json({ ok: true, id, lignes, avenants }, { status: 201 });
    }

    if (action === "valider_avenant" || action === "refuser_avenant") {
      if (!canValiderAvenantDepense(user.role)) {
        return NextResponse.json(
          { erreur: REFUS_VALIDATION_AVENANT },
          { status: 403 }
        );
      }
      const avenantId = String(body?.avenantId || body?.id || "");
      if (!avenantId) {
        return NextResponse.json({ erreur: "Identifiant requis." }, { status: 400 });
      }
      if (action === "valider_avenant") {
        await validerAvenantDepense({
          avenantId,
          validePar: String(body?.validePar || body?.valide_par || ""),
          utilisateurId: user.id,
        });
      } else {
        await refuserAvenantDepense({
          avenantId,
          utilisateurId: user.id,
        });
      }
      const [lignes, avenants] = await Promise.all([
        listBudgetLignes(exercice.id),
        listAvenantsBudget(exercice.id),
      ]);
      return NextResponse.json({ ok: true, lignes, avenants });
    }

    // Ordonnateur / Validateur paramètrent ; Préparateur/Vérificateur/Lecteur : lecture seule.
    // Le budget ne bloque jamais la saisie d’écritures (contrôle uniquement ici).
    if (!canWriteBudget(user.role)) {
      return NextResponse.json(
        { erreur: "Droits insuffisants pour modifier le budget." },
        { status: 403 }
      );
    }

    if (action === "parts_bailleurs") {
      if (!canWriteBudget(user.role)) {
        return NextResponse.json(
          { erreur: "Droits insuffisants pour enregistrer les parts." },
          { status: 403 }
        );
      }
      const parts = Array.isArray(body?.parts) ? body.parts : [];
      const enregistrees = await enregistrerPartsBailleurs({
        exerciceId: exercice.id,
        projetId: String(body?.projetId || ""),
        parts: parts.map(
          (p: {
            bailleurId?: string;
            montantUsd?: number;
            montantCdf?: number;
          }) => ({
            bailleurId: String(p?.bailleurId || ""),
            montantUsd: Number(p?.montantUsd || 0),
            montantCdf: Number(p?.montantCdf || 0),
          })
        ),
      });
      return NextResponse.json({ ok: true, parts: enregistrees });
    }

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
      montantEngagementUsd: Number(
        body?.montantEngagementUsd ?? body?.montant_engagement_usd ?? 0
      ),
      axeProjetId: body?.axeProjetId || body?.axe_projet_id || null,
      axeFondsId: body?.axeFondsId || body?.axe_fonds_id || null,
      axeBailleurId: body?.axeBailleurId || body?.axe_bailleur_id || null,
      axeFinancementId:
        body?.axeFinancementId || body?.axe_financement_id || null,
      axeType: body?.axeType || body?.axe_type || null,
      actif: body?.actif !== false,
    });
    const [lignes, avenants] = await Promise.all([
      listBudgetLignes(exercice.id),
      listAvenantsBudget(exercice.id),
    ]);
    return NextResponse.json({ ok: true, id, lignes, avenants }, { status: 201 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    return NextResponse.json(
      { erreur: erreursBudget[msg] || msg },
      { status: 400 }
    );
  }
}
