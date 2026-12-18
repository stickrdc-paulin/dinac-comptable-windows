import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { listAxes } from "@/lib/axes";
import {
  ensureBudgetSeed,
  listBudgetLignes,
} from "@/lib/budget";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { getExerciceCourant } from "@/lib/exercice";
import { canWriteBudget } from "@/lib/roles";
import { ParametresBudgetClient } from "./ParametresBudgetClient";

export const dynamic = "force-dynamic";

export default async function ParametresBudgetPage() {
  const user = await getCurrentUser();
  await ensureSycebnlSchema();
  const exercice = await getExerciceCourant();
  if (exercice?.id) {
    await ensureBudgetSeed(exercice.id);
  }
  const [lignes, axes] = await Promise.all([
    exercice ? listBudgetLignes(exercice.id) : Promise.resolve([]),
    listAxes({ actifsSeuls: true }),
  ]);

  return (
    <AppFrame>
      <h1>Budget prévisionnel</h1>
      <p className="page-sub">
        Chaque ligne budgétaire appartient à un <strong>projet</strong> ou à un{" "}
        <strong>financement</strong> (fonds / bailleur). Le réalisé vient des
        écritures ; les soldes fonds reçus (décaissés / utilisés / disponibles) se
        lisent par projet dans Paramètres → Projets.
        {exercice ? ` · Exercice ${exercice.code}` : ""}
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
        exerciceCode={exercice?.code || ""}
      />
    </AppFrame>
  );
}
