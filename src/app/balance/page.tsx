import { AppFrame } from "@/components/AppFrame";
import { getBalanceConsultation } from "@/lib/accounting";
import { listAxes } from "@/lib/axes";
import { getExerciceCourant } from "@/lib/exercice";
import { BalanceClient } from "./BalanceClient";

export default async function BalancePage({
  searchParams,
}: {
  searchParams: Promise<{
    debut?: string;
    fin?: string;
    projet?: string;
    fonds?: string;
    bailleur?: string;
  }>;
}) {
  const sp = await searchParams;
  const exercice = await getExerciceCourant();
  const dateDebut = sp.debut || exercice?.dateDebut || "";
  const dateFin = sp.fin || exercice?.dateFin || "";
  const axeProjetId = sp.projet || "";
  const axeFondsId = sp.fonds || "";
  const axeBailleurId = sp.bailleur || "";

  const [balance, projets, fonds, bailleurs] = await Promise.all([
    getBalanceConsultation({
      dateDebut: dateDebut || undefined,
      dateFin: dateFin || undefined,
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
      <h1>Balance</h1>
      <p className="page-sub">
        Ouverture, mouvements et clôture, USD et CDF séparés (natifs, sans contrevaleur).
        Trésorerie : 2 soldes possibles sur le même compte
        {exercice ? ` — exercice ${exercice.code}` : ""}
        . Filtres projet, fonds et bailleur.
      </p>
      <BalanceClient
        lignes={balance.rows}
        comparatifN1={balance.n1}
        dateDebut={dateDebut}
        dateFin={dateFin}
        axeProjetId={axeProjetId}
        axeFondsId={axeFondsId}
        axeBailleurId={axeBailleurId}
        projets={projets}
        fonds={fonds}
        bailleurs={bailleurs}
      />
    </AppFrame>
  );
}
