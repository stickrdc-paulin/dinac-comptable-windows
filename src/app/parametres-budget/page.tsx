import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import {
  ensureBudgetSeed,
  listBudgetLignes,
} from "@/lib/budget";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { listAxesProjet } from "@/lib/etats-sycebnl";
import { getExerciceCourant } from "@/lib/exercice";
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
    listAxesProjet(),
  ]);

  return (
    <AppFrame>
      <h1>Budget prévisionnel</h1>
      <p className="page-sub">
        Paramétrage des lignes budgétaires pour le tableau d’exécution
        SYCEBNL. Chaque ligne lie un préfixe de compte (ex. 601) à un montant
        prévisionnel ; le réalisé est calculé automatiquement depuis les
        écritures.
        {exercice ? ` · Exercice ${exercice.code}` : ""}
      </p>
      <ParametresBudgetClient
        lignes={lignes}
        axesProjet={axes.rows}
        canWrite={
          user?.role === "administrateur" || user?.role === "validateur"
        }
        exerciceCode={exercice?.code || ""}
      />
    </AppFrame>
  );
}
