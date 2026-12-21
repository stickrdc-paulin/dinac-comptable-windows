import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { listAxes } from "@/lib/axes";
import {
  ensureBudgetSeed,
  listBudgetLignes,
} from "@/lib/budget";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { getExerciceParCode, listExercices } from "@/lib/exercice";
import { canWriteBudget } from "@/lib/roles";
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
  const [lignes, axes] = await Promise.all([
    exercice ? listBudgetLignes(exercice.id) : Promise.resolve([]),
    listAxes({ actifsSeuls: true }),
  ]);

  return (
    <AppFrame>
      <h1>Budget prévisionnel</h1>
      <p className="page-sub">
        Chaque projet a deux lignes de ressources, créées avec le projet :
        les fonds reçus du bailleur, et les ressources propres de
        l’organisation. Les autres lignes sont des dépenses. Le libellé, le
        projet et les montants suffisent. Le compte OHADA est posé
        automatiquement. Les montants USD passent avant les montants CDF, sans
        conversion. Le réalisé vient des écritures ; les soldes fonds reçus se
        lisent par projet dans Paramètres → Projets.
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
        exerciceCode={exercice?.code || ""}
      />
    </AppFrame>
  );
}
