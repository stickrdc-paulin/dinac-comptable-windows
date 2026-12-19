import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { getTauxPairJour, listTauxChange } from "@/lib/taux-change";
import { ParametresChangeClient } from "./ParametresChangeClient";

export const dynamic = "force-dynamic";

export default async function ParametresChangePage() {
  const user = await getCurrentUser();
  await ensureSycebnlSchema();
  const today = new Date().toISOString().slice(0, 10);
  const [pair, historique] = await Promise.all([
    getTauxPairJour(today),
    listTauxChange(40),
  ]);

  return (
    <AppFrame>
      <h1>Taux de change</h1>
      <p className="page-sub">
        Paramètres validés par l’ordonnateur, tous en FC pour 1 USD : taux
        d’achat, taux de vente, et taux direction (règlements croisés et
        mixtes, sans bénéfice de change). Aucune écriture ne peut les
        modifier ; la saisie les applique en lecture seule.
      </p>
      <ParametresChangeClient
        tauxAchatUsd={pair.tauxAchatUsd}
        tauxVenteUsd={pair.tauxVenteUsd}
        tauxDirectionUsd={pair.tauxDirectionUsd}
        historique={historique}
        canWrite={user?.role === "administrateur"}
        dateInitiale={today}
      />
    </AppFrame>
  );
}
