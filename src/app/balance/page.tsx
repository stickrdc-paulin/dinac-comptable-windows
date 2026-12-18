import { AppFrame } from "@/components/AppFrame";
import { getBalance } from "@/lib/accounting";
import { getExerciceCourant } from "@/lib/exercice";
import { BalanceClient } from "./BalanceClient";

export default async function BalancePage({
  searchParams,
}: {
  searchParams: Promise<{ debut?: string; fin?: string }>;
}) {
  const sp = await searchParams;
  const exercice = await getExerciceCourant();
  const dateDebut = sp.debut || exercice?.dateDebut || "";
  const dateFin = sp.fin || exercice?.dateFin || "";

  const balance = await getBalance({
    dateDebut: dateDebut || undefined,
    dateFin: dateFin || undefined,
    exerciceId: exercice?.id,
  });

  return (
    <AppFrame>
      <h1>Balance</h1>
      <p className="page-sub">
        Soldes débit / crédit — balances CDF et USD par compte feuille (les
        parents MULTI n’ont pas de solde) ; y compris solde 0 / sans mouvement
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
