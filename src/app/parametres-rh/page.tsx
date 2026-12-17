import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { canWriteRh } from "@/lib/roles";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { buildSmigFromParams } from "@/lib/rh-smig";
import { RH_COMPTE_CLES, buildRhComptesFromParams } from "@/lib/rh-comptes";
import { ParametresRhClient } from "./ParametresRhClient";

export const dynamic = "force-dynamic";

export default async function ParametresRhPage() {
  const user = await getCurrentUser();
  await ensureSycebnlSchema();

  const [bareme, params, comptes] = await Promise.all([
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
      valeur_texte: string | null;
      devise: string;
      notes: string | null;
      modifie_le: string;
    }>(
      `SELECT cle, valeur_num::text, valeur_texte, devise, notes, modifie_le::text
       FROM rh_parametres
       WHERE cle IN ('smig_mois', 'smig_jour', 'smig_heure')
          OR cle = ANY($1::text[])`,
      [RH_COMPTE_CLES as unknown as string[]]
    ),
    query<{ id: string; numero: string; libelle: string; classe: number }>(
      `SELECT id, numero, libelle, classe FROM comptes
       WHERE actif = TRUE
         AND (classe = 5 OR numero LIKE '6%' OR numero LIKE '4%')
       ORDER BY numero`
    ),
  ]);

  const smig = buildSmigFromParams(params.rows);
  const rhComptes = buildRhComptesFromParams(params.rows);

  return (
    <AppFrame>
      <h1>Paramètres RH</h1>
      <p className="page-sub">
        SMIG, barème, et comptes (trésorerie salaires, charge, salaires à payer).
        Les paiements du mois sont dans la section RH.
      </p>
      <ParametresRhClient
        bareme={bareme.rows}
        smig={smig}
        rhComptes={rhComptes}
        comptes={comptes.rows}
        canWrite={user ? canWriteRh(user.role) : false}
      />
    </AppFrame>
  );
}
