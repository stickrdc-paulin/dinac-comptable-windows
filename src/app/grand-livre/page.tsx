import { AppFrame } from "@/components/AppFrame";
import { query } from "@/lib/db";
import { getGrandLivre, getGrandLivreOuverture } from "@/lib/accounting";
import { listAxes } from "@/lib/axes";
import { getExerciceCourant } from "@/lib/exercice";
import { GrandLivreClient } from "./GrandLivreClient";

export default async function GrandLivrePage({
  searchParams,
}: {
  searchParams: Promise<{
    compteId?: string;
    numero?: string;
    debut?: string;
    fin?: string;
    projet?: string;
    fonds?: string;
    bailleur?: string;
    lettrage?: string;
    q?: string;
  }>;
}) {
  const sp = await searchParams;
  const exercice = await getExerciceCourant();
  const comptesListe = await query<{ id: string; numero: string; libelle: string }>(
    `SELECT id, numero, libelle FROM comptes WHERE actif = TRUE ORDER BY numero`
  );
  const numeroDemande = String(sp.numero || "").trim();
  const compteId =
    sp.compteId ||
    comptesListe.rows.find((c) => c.numero === numeroDemande)?.id ||
    "";
  const filtreLettrage = sp.lettrage || "";
  const recherche = sp.q || "";
  const dateDebut = sp.debut || exercice?.dateDebut || "";
  const dateFin = sp.fin || exercice?.dateFin || "";
  const axeProjetId = sp.projet || "";
  const axeFondsId = sp.fonds || "";
  const axeBailleurId = sp.bailleur || "";

  const [mouvements, ouvertures, projets, fonds, bailleurs] =
    await Promise.all([
      getGrandLivre({
        compteId: compteId || undefined,
        dateDebut: dateDebut || undefined,
        dateFin: dateFin || undefined,
        exerciceId: exercice?.id,
        axeProjetId: axeProjetId || undefined,
        axeFondsId: axeFondsId || undefined,
        axeBailleurId: axeBailleurId || undefined,
      }),
      getGrandLivreOuverture({
        compteId: compteId || undefined,
        dateDebut: dateDebut || undefined,
        exerciceId: exercice?.id,
        axeProjetId: axeProjetId || undefined,
        axeFondsId: axeFondsId || undefined,
        axeBailleurId: axeBailleurId || undefined,
      }),
      listAxes({ typeAxe: "projet", actifsSeuls: true }),
      listAxes({ typeAxe: "fonds", actifsSeuls: true }),
      listAxes({ typeAxe: "bailleur", actifsSeuls: true }),
    ]);

  return (
    <AppFrame>
      <h1>Grand livre</h1>
      <p className="page-sub">
        Mouvements par compte avec solde cumulé
        {exercice ? ` — exercice ${exercice.code}` : ""}
        . Filtres projet, fonds et bailleur : CDF et USD restent séparés.
      </p>
      <GrandLivreClient
        comptes={comptesListe.rows}
        compteId={compteId}
        dateDebut={dateDebut}
        dateFin={dateFin}
        axeProjetId={axeProjetId}
        axeFondsId={axeFondsId}
        axeBailleurId={axeBailleurId}
        projets={projets}
        fonds={fonds}
        bailleurs={bailleurs}
        mouvements={mouvements.rows}
        ouvertures={ouvertures.rows}
        filtreLettrage={filtreLettrage}
        recherche={recherche}
      />
    </AppFrame>
  );
}
