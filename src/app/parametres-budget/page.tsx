import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { listAxes } from "@/lib/axes";
import {
  ensureBudgetSeed,
  listBudgetLignes,
} from "@/lib/budget";
import { listAvenantsBudget } from "@/lib/budget-avenant-db";
import { listPartsBailleurs } from "@/lib/bailleur-parts";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { getExerciceParCode, listExercices } from "@/lib/exercice";
import { listProjetBailleurs } from "@/lib/projet-bailleurs";
import { canValiderAvenantDepense, canWriteBudget } from "@/lib/roles";
import { ParametresBudgetClient } from "./ParametresBudgetClient";

export const dynamic = "force-dynamic";

export default async function ParametresBudgetPage({
  searchParams,
}: {
  searchParams: Promise<{ exercice?: string }>;
}) {
  const user = await getCurrentUser();
  await ensureSycebnlSchema();
  const sp = await searchParams;
  const exercice = await getExerciceParCode(sp.exercice || "");
  const exercices = await listExercices();
  if (exercice?.id) {
    await ensureBudgetSeed(exercice.id);
  }
  const [lignes, axes, avenants, liens, parts] = await Promise.all([
    exercice ? listBudgetLignes(exercice.id) : Promise.resolve([]),
    listAxes({ actifsSeuls: true }),
    exercice ? listAvenantsBudget(exercice.id) : Promise.resolve([]),
    listProjetBailleurs(),
    exercice ? listPartsBailleurs(exercice.id) : Promise.resolve([]),
  ]);

  return (
    <AppFrame>
      <h1>Budget prévisionnel</h1>
      <p className="page-sub">
        Chaque ligne budgétaire est une <strong>Ressource</strong> ou une{" "}
        <strong>Dépense</strong>, et appartient à un <strong>projet</strong> ou à
        un <strong>financement</strong> (fonds / bailleur). Une dépense indique
        aussi la phase <strong>Préparation</strong> ou <strong>Exécution</strong>.
        Le libellé, le projet, le type et les montants suffisent. Le compte OHADA est posé
        automatiquement. Les anciennes lignes restent lisibles par leur
        libellé. Une ligne de dépense déjà enregistrée ne change plus de
        montant, de phase, de projet ou de préfixe sans un avenant validé par
        le bailleur ou par le décideur. Tant que l’avenant n’est pas validé,
        l’ancienne ligne reste en vigueur. Les montants USD passent avant les
        montants CDF, sans conversion. Le réalisé vient des écritures ; les
        soldes fonds reçus se lisent par projet dans Paramètres → Projets.
        {exercice ? ` · Exercice ${exercice.code}` : ""}
      </p>
      <p className="page-sub">
        {exercices.map((ex) => (
          <a key={ex.id} href={`/parametres-budget?exercice=${ex.code}`} style={{ marginRight: "0.75rem" }}>
            Exercice {ex.code}
          </a>
        ))}
      </p>
      <ParametresBudgetClient
        lignes={lignes}
        axes={axes.map((a) => ({
          id: a.id,
          code: a.code,
          libelle: a.libelle,
          type_axe: a.type_axe,
        }))}
        canWrite={!!user && canWriteBudget(user.role)}
        canValiderAvenant={!!user && canValiderAvenantDepense(user.role)}
        avenantsInitiaux={avenants}
        exerciceCode={exercice?.code || ""}
        liens={liens}
        parts={parts}
      />
    </AppFrame>
  );
}
