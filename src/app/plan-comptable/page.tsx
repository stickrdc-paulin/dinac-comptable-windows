import { AppFrame } from "@/components/AppFrame";
import { query } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canWriteComptes } from "@/lib/roles";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { assurerComptesOfficielsRemplacement } from "@/lib/sycebnl-plan-ensure";
import { PlanComptableClient } from "./PlanComptableClient";

export const dynamic = "force-dynamic";

export default async function PlanComptablePage() {
  const user = await getCurrentUser();
  await ensureSycebnlSchema();
  await assurerComptesOfficielsRemplacement();

  const res = await query<{
    id: string;
    numero: string;
    libelle: string;
    classe: number;
    type_compte: string;
    sens_solde: string;
    actif: boolean;
    referentiel: string;
    autorise_saisie: boolean;
    devise: string | null;
    parent_id: string | null;
  }>(
    `SELECT id, numero, libelle, classe, type_compte, sens_solde, actif,
            COALESCE(referentiel, 'SYCEBNL') AS referentiel,
            COALESCE(autorise_saisie, TRUE) AS autorise_saisie,
            devise, parent_id
     FROM comptes ORDER BY numero`
  );

  return (
    <AppFrame>
      <h1>Plan SYCEBNL</h1>
      <p className="page-sub">
        Référentiel OHADA SYCEBNL — arbre de l’Acte uniforme. Un sous-compte
        peut seulement prolonger un compte officiel. Un numéro de compte porte
        USD et CDF ; la devise de la ligne décide. Le change reste sur la trésorerie.
      </p>
      <PlanComptableClient
        initial={res.rows}
        canWrite={user ? canWriteComptes(user.role) : false}
      />
    </AppFrame>
  );
}
