import { AppFrame } from "@/components/AppFrame";
import { query } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canWriteComptes } from "@/lib/roles";
import { PlanComptableClient } from "./PlanComptableClient";

export default async function PlanComptablePage() {
  const user = await getCurrentUser();

  const res = await query<{
    id: string;
    numero: string;
    libelle: string;
    classe: number;
    type_compte: string;
    sens_solde: string;
    actif: boolean;
  }>(
    `SELECT id, numero, libelle, classe, type_compte, sens_solde, actif
     FROM comptes ORDER BY numero`
  );

  return (
    <AppFrame>
      <h1>Plan comptable</h1>
      <p className="page-sub">Comptes généraux — numéro et libellé</p>
      <PlanComptableClient
        initial={res.rows}
        canWrite={user ? canWriteComptes(user.role) : false}
      />
    </AppFrame>
  );
}
