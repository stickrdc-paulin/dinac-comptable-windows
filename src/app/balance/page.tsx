import { AppFrame } from "@/components/AppFrame";
import { getBalance } from "@/lib/accounting";
import { getExerciceCourant } from "@/lib/exercice";
import { BalanceClient } from "./BalanceClient";

export default async function BalancePage({
  searchParams,
}: {
  searchParams: Promise<{ debut?: string; fin?: string; projet?: string }>;
}) {
  const sp = await searchParams;
  const exercice = await getExerciceCourant();
  const dateDebut = sp.debut || exercice?.dateDebut || "";
  const dateFin = sp.fin || exercice?.dateFin || "";
  const axeProjetId = sp.projet || "";

  const balance = await getBalance({
    dateDebut: dateDebut || undefined,
    dateFin: dateFin || undefined,
    exerciceId: exercice?.id,
    axeProjetId: axeProjetId || undefined,
    strictDates: true,
  });

  return (
    <AppFrame>
      <h1>Balance</h1>
      <p className="page-sub">
        Soldes CDF et USD sur la même ligne (natifs, sans contrevaleur).
        Trésorerie : 2 soldes possibles sur le même compte
        {exercice ? ` — exercice ${exercice.code}` : ""}
      </p>
      <BalanceClient
        lignes={balance.rows}
        dateDebut={dateDebut}
        dateFin={dateFin}
      />
    </AppFrame>
  );
}
