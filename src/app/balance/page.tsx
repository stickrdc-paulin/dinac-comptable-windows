import { AppFrame } from "@/components/AppFrame";
import { getBalance } from "@/lib/accounting";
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
    getBalance({
      dateDebut: dateDebut || undefined,
      dateFin: dateFin || undefined,
      exerciceId: exercice?.id,
      axeProjetId: axeProjetId || undefined,
      axeFondsId: axeFondsId || undefined,
      axeBailleurId: axeBailleurId || undefined,
      strictDates: true,
    }),
    listAxes({ typeAxe: "projet", actifsSeuls: true }),
    listAxes({ typeAxe: "fonds", actifsSeuls: true }),
    listAxes({ typeAxe: "bailleur", actifsSeuls: true }),
  ]);

  return (
    <AppFrame>
      <h1>Balance</h1>
      <p className="page-sub">
        Soldes CDF et USD sur la même ligne (natifs, sans contrevaleur).
        Trésorerie : 2 soldes possibles sur le même compte
        {exercice ? ` — exercice ${exercice.code}` : ""}
        . Filtres projet, fonds et bailleur.
      </p>
      <BalanceClient
        lignes={balance.rows}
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
