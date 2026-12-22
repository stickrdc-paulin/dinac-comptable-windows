import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { canWriteRh } from "@/lib/roles";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { buildSmigFromParams } from "@/lib/rh-smig";
import { ParametresRhClient } from "./ParametresRhClient";
import { ParametresRhTaux } from "./ParametresRhTaux";

export const dynamic = "force-dynamic";

export default async function ParametresRhPage() {
  const user = await getCurrentUser();
  await ensureSycebnlSchema();

  const [bareme, params] = await Promise.all([
    query<{
      id: string;
      classification: string;
      echelon: string;
      libelle: string | null;
      coeff_smig: string | null;
      salaire_base_jour: string | null;
      salaire_base_mois: string | null;
    }>(
      `SELECT id, classification, echelon, libelle,
              coeff_smig::text,
              salaire_base_jour::text, salaire_base_mois::text
       FROM rh_bareme WHERE actif = TRUE
       ORDER BY classification, echelon`
    ),
    query<{
      cle: string;
      valeur_num: string | null;
      devise: string;
      notes: string | null;
      modifie_le: string;
    }>(
      `SELECT cle, valeur_num::text, devise, notes, modifie_le::text
       FROM rh_parametres
       WHERE cle IN ('smig_mois', 'smig_jour')`
    ),
  ]);

  const smig = buildSmigFromParams(params.rows);

  return (
    <AppFrame>
      <h1>Paramètres RH</h1>
      <p className="page-sub">
        SMIG, barème (classification / échelon) et références salariales. Les
        paiements et bulletins sont dans la section RH.
      </p>
      <ParametresRhTaux canAdmin={user?.role === "administrateur"} />
      <ParametresRhClient
        bareme={bareme.rows}
        smig={smig}
        canWrite={user ? canWriteRh(user.role) : false}
      />
    </AppFrame>
  );
}
