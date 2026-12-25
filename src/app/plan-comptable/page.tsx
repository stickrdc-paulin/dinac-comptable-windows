import { AppFrame } from "@/components/AppFrame";
import { query } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canWriteComptes } from "@/lib/roles";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { assurerComptesOfficielsRemplacement } from "@/lib/sycebnl-plan-ensure";
import { assurerPlanOfficiel } from "@/lib/sycebnl-plan-install";
import { compteOfficielExact } from "@/lib/sycebnl-plan-lock";
import { PlanComptableClient } from "./PlanComptableClient";

export const dynamic = "force-dynamic";

export default async function PlanComptablePage() {
  const user = await getCurrentUser();
  await ensureSycebnlSchema();
  await assurerPlanOfficiel();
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
        Le plan officiel SYCEBNL liste chaque compte par son nom. Un compte
        nouveau peut seulement prolonger un compte de cette liste. Chaque
        compte porte les dollars et les francs. La conversion se fait seulement
        sur la banque, la caisse ou le mobile money. Pour retrouver un compte,
        taper son nom ou son numéro. Le libellé officiel et le numéro restent
        affichés.
      </p>
      <PlanComptableClient
        initial={res.rows.map((c) => ({
          ...c,
          officiel: Boolean(compteOfficielExact(c.numero)),
        }))}
        canWrite={user ? canWriteComptes(user.role) : false}
      />
    </AppFrame>
  );
}
