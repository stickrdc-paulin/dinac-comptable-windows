import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { listAxesProjetAll } from "@/lib/axes";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { getExerciceCourant } from "@/lib/exercice";
import { getSoldesFondsParProjets } from "@/lib/projet-fonds";
import { canWriteAxes } from "@/lib/roles";
import { ParametresProjetsClient } from "./ParametresProjetsClient";

export const dynamic = "force-dynamic";

export default async function ParametresProjetsPage() {
  const user = await getCurrentUser();
  await ensureSycebnlSchema();
  const exercice = await getExerciceCourant();
  const [axes, soldes] = await Promise.all([
    listAxesProjetAll(),
    getSoldesFondsParProjets(exercice?.id || null, {
      dateDebut: exercice?.dateDebut,
      dateFin: exercice?.dateFin,
    }),
  ]);

  return (
    <AppFrame>
      <h1>Projets (axes analytiques)</h1>
      <p className="page-sub">
        Créez et activez les projets utilisés à la saisie, au budget et dans les
        états SYCEBNL. Pour chaque projet :{" "}
        <strong>fonds reçus</strong>, <strong>fonds utilisés</strong>
        , <strong>fonds disponibles</strong> (écritures ; CDF | USD natifs ;
        disponible ≥ 0).
        Le seed <strong>PRJ-DN03</strong> reste protégé.
        {exercice ? ` · Exercice ${exercice.code}` : ""}
      </p>
      <ParametresProjetsClient
        axes={axes}
        soldes={soldes}
        canWrite={!!user && canWriteAxes(user.role)}
        exerciceCode={exercice?.code || ""}
      />
    </AppFrame>
  );
}
