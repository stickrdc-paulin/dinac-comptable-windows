import { AppFrame } from "@/components/AppFrame";
import { listAxes } from "@/lib/axes";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { getExerciceParCode, listExercices } from "@/lib/exercice";
import { getStatistiquesProjet } from "@/lib/statistiques-projet";
import { StatistiquesClient } from "./StatistiquesClient";

export const dynamic = "force-dynamic";

export default async function StatistiquesPage({
  searchParams,
}: {
  searchParams: Promise<{
    exercice?: string;
    debut?: string;
    fin?: string;
    projet?: string;
  }>;
}) {
  await ensureSycebnlSchema();
  const sp = await searchParams;
  const exercices = await listExercices();
  const exercice = await getExerciceParCode(sp.exercice || "");
  const dateDebut = String(sp.debut || exercice?.dateDebut || "").slice(0, 10);
  const dateFin = String(sp.fin || exercice?.dateFin || "").slice(0, 10);
  const axeProjetId = String(sp.projet || "").trim();

  const [projets, stats] = await Promise.all([
    listAxes({ typeAxe: "projet", actifsSeuls: false }),
    getStatistiquesProjet({
      exerciceId: exercice?.id || null,
      dateDebut: dateDebut || null,
      dateFin: dateFin || null,
      axeProjetId: axeProjetId || null,
    }),
  ]);

  return (
    <AppFrame>
      <h1>Statistiques et évolutions</h1>
      <p className="page-sub">
        Évaluation de projet à partir des écritures comptabilisées uniquement :
        ressources reçues, dépenses, fonds disponibles et exécution budgétaire.
        USD puis CDF natifs, montants 0,00 avec la devise. Aucune contrevaleur
        fictive.
        {exercice ? ` · Exercice ${exercice.code}` : ""}
      </p>
      <StatistiquesClient
        exerciceCode={exercice?.code || ""}
        dateDebut={dateDebut}
        dateFin={dateFin}
        axeProjetId={axeProjetId}
        exercices={exercices}
        projets={projets.map((p) => ({
          id: p.id,
          code: p.code,
          libelle: p.libelle,
        }))}
        indicateurs={stats.indicateurs}
        totaux={stats.totaux}
        evolution={stats.evolution}
        execution={stats.execution}
      />
    </AppFrame>
  );
}
