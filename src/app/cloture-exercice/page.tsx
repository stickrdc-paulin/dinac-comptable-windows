import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { lireEtatClotureExercice } from "@/lib/cloture-exercice-db";
import { listExercices } from "@/lib/exercice";
import { canWriteComptes } from "@/lib/roles";
import { ClotureExerciceClient } from "./ClotureExerciceClient";

export const dynamic = "force-dynamic";

export default async function ClotureExercicePage({
  searchParams,
}: {
  searchParams: Promise<{ exercice?: string }>;
}) {
  const user = await getCurrentUser();
  const sp = await searchParams;
  const exercices = await listExercices();
  const etat = await lireEtatClotureExercice(sp.exercice);
  return (
    <AppFrame>
      <h1>Clôture d’exercice</h1>
      <p className="page-sub">
        Réévaluer les devises, clôturer les journaux de l’exercice, préparer
        les reports à-nouveaux, puis les enregistrer dans l’exercice suivant.
        Si l’exercice suivant est déjà ouvert, les reports s’y ajoutent sans
        effacer ses écritures. Chaque report garde le projet d’origine. Soldes
        USD et CDF natifs, sans conversion. Référentiel SYCEBNL.
      </p>
      <ClotureExerciceClient
        initial={etat}
        canClose={user ? canWriteComptes(user.role) : false}
        exercices={exercices.map((e) => ({
          code: e.code,
          cloture: e.cloture,
        }))}
      />
    </AppFrame>
  );
}
