import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { listAxesBailleurAll, listAxesProjetAll } from "@/lib/axes";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { getExerciceParCode, listExercices } from "@/lib/exercice";
import { listProjetBailleurs } from "@/lib/projet-bailleurs";
import { getSoldesFondsParProjets } from "@/lib/projet-fonds";
import { dateJourLubumbashi } from "@/lib/projet-periode";
import { listProrogationsProjet } from "@/lib/projet-prorogation";
import { canWriteAxes } from "@/lib/roles";
import { ParametresProjetsClient } from "./ParametresProjetsClient";

export const dynamic = "force-dynamic";

export default async function ParametresProjetsPage({
  searchParams,
}: {
  searchParams: Promise<{ exercice?: string }>;
}) {
  const user = await getCurrentUser();
  await ensureSycebnlSchema();
  const sp = await searchParams;
  const exercice = await getExerciceParCode(sp.exercice || "");
  const exercices = await listExercices();
  const [axes, soldes, bailleurs, liens, prorogations] = await Promise.all([
    listAxesProjetAll(),
    getSoldesFondsParProjets(exercice?.id || null, {
      dateDebut: exercice?.dateDebut,
      dateFin: exercice?.dateFin,
    }),
    listAxesBailleurAll(),
    listProjetBailleurs(),
    listProrogationsProjet(),
  ]);

  return (
    <AppFrame>
      <h1>Projets (axes analytiques)</h1>
      <p className="page-sub">
        Créez et activez les projets utilisés à la saisie, au budget et dans les
        états SYCEBNL. Un projet actif doit avoir au moins un bailleur, y
        compris DINAC pour les fonds propres, et quatre dates : ouverture,
        début de préparation, début d’exécution, fin. Avant l’exécution, les
        fonds peuvent être reçus et seules les dépenses de préparation sont
        permises. Pour chaque projet :{" "}
        <strong>fonds reçus</strong>, <strong>fonds utilisés</strong>
        , <strong>fonds disponibles</strong> (écritures ; USD puis CDF natifs ;
        disponible ≥ 0).
        Le seed <strong>PRJ-DN03</strong> reste protégé.
        {exercice ? ` · Exercice ${exercice.code}` : ""}
      </p>
      <p className="page-sub">
        {exercices.map((ex) => (
          <a key={ex.id} href={`/parametres-projets?exercice=${ex.code}`} style={{ marginRight: "0.75rem" }}>
            Exercice {ex.code}
          </a>
        ))}
      </p>
      <ParametresProjetsClient
        axes={axes}
        soldes={soldes}
        bailleurs={bailleurs}
        liens={liens}
        prorogations={prorogations}
        canWrite={!!user && canWriteAxes(user.role)}
        exerciceCode={exercice?.code || ""}
        aujourdhui={dateJourLubumbashi()}
      />
    </AppFrame>
  );
}
