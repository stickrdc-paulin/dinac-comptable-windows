import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { listAxesProjetAll } from "@/lib/axes";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { canWriteAxes } from "@/lib/roles";
import { ParametresProjetsClient } from "./ParametresProjetsClient";

export const dynamic = "force-dynamic";

export default async function ParametresProjetsPage() {
  const user = await getCurrentUser();
  await ensureSycebnlSchema();
  const axes = await listAxesProjetAll();

  return (
    <AppFrame>
      <h1>Projets (axes analytiques)</h1>
      <p className="page-sub">
        Créez et activez les projets utilisés à la saisie, au budget et dans les
        états SYCEBNL. Le projet seed <strong>PRJ-DN03</strong> reste disponible
        ; son code ne peut pas être modifié ni supprimé définitivement.
      </p>
      <ParametresProjetsClient
        axes={axes}
        canWrite={!!user && canWriteAxes(user.role)}
      />
    </AppFrame>
  );
}
