import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { canManageUsers, canSaisirEcritures } from "@/lib/roles";
import {
  ensureComptesTresorerieCles,
  listerComptesCharges,
  listerSoldesTresorerie,
} from "@/lib/tresorerie-ops";
import { TresorerieClient } from "./TresorerieClient";

export const dynamic = "force-dynamic";

export default async function TresoreriePage() {
  const user = await getCurrentUser();
  await ensureSycebnlSchema();
  if (user) {
    await ensureComptesTresorerieCles(user.id);
  }
  const [soldes, charges] = await Promise.all([
    listerSoldesTresorerie(),
    listerComptesCharges(),
  ]);
  const axes = await query<{
    id: string;
    code: string;
    libelle: string;
    type_axe: string;
  }>(
    `SELECT id, code, libelle, type_axe FROM axes_analytiques
     WHERE actif = TRUE ORDER BY type_axe, code`
  );
  const today = new Date().toISOString().slice(0, 10);

  return (
    <AppFrame>
      <h1>Trésorerie — reçu de fonds &amp; avances</h1>
      <p className="page-sub">
        Approvisionner caisse/banque (fonds propres ou don bailleur), mise à
        disposition logisticien (467100), retour justifié (charges + solde
        rendu), remise caisse → banque. Pièce obligatoire.
      </p>
      <TresorerieClient
        soldesInitial={soldes}
        charges={charges}
        axes={axes.rows}
        canWrite={user ? canSaisirEcritures(user.role) : false}
        canReset={user ? canManageUsers(user.role) : false}
        dateInitiale={today}
      />
    </AppFrame>
  );
}
