import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import {
  lireEtatClotureProjet,
  listProjetsCloture,
} from "@/lib/cloture-projet-db";
import { canWriteComptes } from "@/lib/roles";
import { ClotureProjetClient } from "./ClotureProjetClient";

export const dynamic = "force-dynamic";

export default async function ClotureProjetPage({
  searchParams,
}: {
  searchParams: Promise<{ projet?: string; date?: string }>;
}) {
  const user = await getCurrentUser();
  const sp = await searchParams;
  const projets = await listProjetsCloture();
  const projetId = sp.projet || projets[0]?.id || "";
  const projetChoisi = projets.find((p) => p.id === projetId);
  const dateInitiale =
    sp.date ||
    (projetChoisi?.clos && projetChoisi.date_cloture
      ? projetChoisi.date_cloture
      : projetChoisi?.date_fin || "");
  const etat = await lireEtatClotureProjet(projetId, dateInitiale);
  return (
    <AppFrame>
      <h1>Clôture de projet</h1>
      <p className="page-sub">
        Distincte de la clôture d’exercice. Soldes natifs USD puis CDF, fonds
        non consommés, engagements ouverts. Les pièces passent par le journal
        unique, sans conversion. Un projet clos n’accepte plus d’écriture. La
        consultation reste ouverte.
      </p>
      <ClotureProjetClient
        projets={projets.map((p) => ({
          id: p.id,
          code: p.code,
          libelle: p.libelle,
          clos: Boolean(p.clos),
          dateFin: p.date_fin || "",
          dateCloture: p.date_cloture || "",
        }))}
        initial={etat}
        canClose={user ? canWriteComptes(user.role) : false}
      />
    </AppFrame>
  );
}
