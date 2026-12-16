import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { canWriteComptes } from "@/lib/roles";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { getTauxUsdCdf, listTauxChange } from "@/lib/taux-change";
import { ParametresChangeClient } from "./ParametresChangeClient";

export const dynamic = "force-dynamic";

export default async function ParametresChangePage() {
  const user = await getCurrentUser();
  await ensureSycebnlSchema();
  const today = new Date().toISOString().slice(0, 10);
  const [tauxDuJour, historique] = await Promise.all([
    getTauxUsdCdf(today),
    listTauxChange(40),
  ]);

  return (
    <AppFrame>
      <h1>Taux de change</h1>
      <p className="page-sub">
        Paramètre administrateur : taux USD → CDF du jour. Appliqué
        automatiquement à la saisie d’écritures (lecture seule pour le
        préparateur).
      </p>
      <ParametresChangeClient
        tauxDuJour={tauxDuJour}
        historique={historique}
        canWrite={user ? canWriteComptes(user.role) : false}
        dateInitiale={today}
      />
    </AppFrame>
  );
}
