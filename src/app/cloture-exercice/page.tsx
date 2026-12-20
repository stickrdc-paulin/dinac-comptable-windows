import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { lireEtatClotureExercice } from "@/lib/cloture-exercice-db";
import { canWriteComptes } from "@/lib/roles";
import { ClotureExerciceClient } from "./ClotureExerciceClient";

export const dynamic = "force-dynamic";

export default async function ClotureExercicePage() {
  const user = await getCurrentUser();
  const etat = await lireEtatClotureExercice();
  return (
    <AppFrame>
      <h1>Clôture d’exercice</h1>
      <p className="page-sub">
        Réévaluer les devises, clôturer les journaux de l’exercice, préparer
        les reports à-nouveaux, puis ouvrir l’exercice suivant avec ces
        reports. Chaque report garde le projet d’origine. Soldes CDF et USD
        natifs, sans conversion. Référentiel SYCEBNL.
      </p>
      <ClotureExerciceClient
        initial={etat}
        canClose={user ? canWriteComptes(user.role) : false}
      />
    </AppFrame>
  );
}
