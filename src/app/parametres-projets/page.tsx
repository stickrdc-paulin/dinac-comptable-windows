import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { listAxesBailleurAll, listAxesProjetAll } from "@/lib/axes";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { getExerciceParCode, listExercices } from "@/lib/exercice";
import { listProjetBailleurs } from "@/lib/projet-bailleurs";
import { getSoldesFondsParProjets } from "@/lib/projet-fonds";
import { dateJourLubumbashi } from "@/lib/projet-periode";
import { listProrogationsProjet } from "@/lib/projet-prorogation";
import { listAutorisationsEngagement } from "@/lib/engagement-avant-fonds-db";
import {
  lireEtatClotureProjet,
  listProjetsCloture,
} from "@/lib/cloture-projet-db";
import { canChoisirFondsCloture, canWriteAxes, canWriteComptes } from "@/lib/roles";
import { ParametresProjetsClient } from "./ParametresProjetsClient";
import { ClotureProjetClient } from "../cloture-projet/ClotureProjetClient";

export const dynamic = "force-dynamic";

export default async function ParametresProjetsPage({
  searchParams,
}: {
  searchParams: Promise<{
    exercice?: string;
    projet?: string;
    date?: string;
    cloture?: string;
  }>;
}) {
  const user = await getCurrentUser();
  await ensureSycebnlSchema();
  const sp = await searchParams;
  const exercice = await getExerciceParCode(sp.exercice || "");
  const exercices = await listExercices();
  const [axes, soldes, bailleurs, liens, prorogations, projetsCloture, autorisations] =
    await Promise.all([
      listAxesProjetAll(),
      getSoldesFondsParProjets(exercice?.id || null, {
        dateDebut: exercice?.dateDebut,
        dateFin: exercice?.dateFin,
      }),
      listAxesBailleurAll(),
      listProjetBailleurs(),
      listProrogationsProjet(),
      listProjetsCloture(),
      listAutorisationsEngagement(),
    ]);
  const projetClotureId =
    sp.projet ||
    projetsCloture.find((p) => !p.clos)?.id ||
    projetsCloture[0]?.id ||
    "";
  const projetCloture = projetsCloture.find((p) => p.id === projetClotureId);
  const dateClotureInitiale =
    sp.date ||
    (projetCloture?.clos && projetCloture.date_cloture
      ? projetCloture.date_cloture
      : projetCloture?.date_fin || "");
  const etatCloture = await lireEtatClotureProjet(
    projetClotureId,
    dateClotureInitiale
  );

  return (
    <AppFrame>
      <h1>Projets</h1>
      <p className="page-sub">
        Cycle du projet au même endroit : dates, préparation, prorogation, suivi
        et clôture. Un projet actif doit avoir au moins un bailleur, y
        compris DINAC pour les fonds propres, et quatre dates : ouverture,
        début de préparation, début d’exécution, fin. Avant l’exécution, les
        fonds peuvent être reçus et seules les dépenses de préparation sont
        permises. Pour chaque projet :{" "}
        <strong>fonds reçus</strong>, <strong>fonds utilisés</strong>
        , <strong>fonds disponibles</strong> (écritures ; USD puis CDF natifs ;
        disponible ≥ 0). La clôture d’exercice reste un geste distinct.
        Les projets déjà en base restent dans le livre d’exercice. Le livre réel commence sans projet.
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
        autorisations={autorisations}
        canWrite={!!user && canWriteAxes(user.role)}
        exerciceCode={exercice?.code || ""}
        aujourdhui={dateJourLubumbashi()}
      />
      <section id="cloture-projet">
        <h2>Clôture de projet</h2>
        <p className="page-sub">
          Distincte de la clôture d’exercice. Le logiciel produit d’abord le
          rapport d’exécution en dépenses et produits, consultable, exportable
          et imprimable. Soldes natifs USD puis CDF. S’il reste des fonds non
          utilisés, l’ordonnateur choisit le retour au bailleur, la
          réaffectation aux fonds propres avec accord du bailleur, ou le
          transfert vers un autre projet. Sans reliquat, aucun choix n’est
          exigé. Un projet clos n’accepte plus d’écriture. La consultation
          reste ouverte.
        </p>
        <ClotureProjetClient
          key={`${projetClotureId}-${dateClotureInitiale}`}
          projets={projetsCloture.map((p) => ({
            id: p.id,
            code: p.code,
            libelle: p.libelle,
            clos: Boolean(p.clos),
            dateFin: p.date_fin || "",
            dateCloture: p.date_cloture || "",
          }))}
          initial={etatCloture}
          canClose={user ? canWriteComptes(user.role) : false}
          canChooseFonds={user ? canChoisirFondsCloture(user.role) : false}
        />
      </section>
    </AppFrame>
  );
}
