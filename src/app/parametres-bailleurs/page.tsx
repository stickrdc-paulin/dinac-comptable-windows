import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { listAxesBailleurAll, listAxesProjetAll } from "@/lib/axes";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { listProjetBailleurs } from "@/lib/projet-bailleurs";
import { canWriteAxes } from "@/lib/roles";
import { ParametresBailleursClient } from "./ParametresBailleursClient";

export const dynamic = "force-dynamic";

export default async function ParametresBailleursPage() {
  const user = await getCurrentUser();
  await ensureSycebnlSchema();
  const [bailleurs, projets, liens] = await Promise.all([
    listAxesBailleurAll(),
    listAxesProjetAll(),
    listProjetBailleurs(),
  ]);

  return (
    <AppFrame>
      <h1>Bailleurs</h1>
      <p className="page-sub">
        Créez, modifiez et listez les bailleurs. DINAC est un bailleur parmi les
        autres, même s’il est l’exécutant : les fonds propres passent par le
        bailleur DINAC. Un bailleur peut être rattaché à un ou plusieurs
        projets.
      </p>
      <ParametresBailleursClient
        bailleurs={bailleurs}
        projets={projets}
        liens={liens}
        canWrite={!!user && canWriteAxes(user.role)}
      />
    </AppFrame>
  );
}
