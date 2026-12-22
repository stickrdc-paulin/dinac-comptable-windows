import Link from "next/link";
import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { canWriteRh } from "@/lib/roles";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { buildSmigFromParams } from "@/lib/rh-smig";
import { getTauxVenteUsd } from "@/lib/taux-change";
import { filtrerAxesProjet, idsProjetsRestriction } from "@/lib/droits-projets";
import { personnelVisible } from "@/lib/rh-personnel";
import { ParametresRhClient } from "./ParametresRhClient";
import { ParametresRhTaux } from "./ParametresRhTaux";
import { PersonnelRhClient } from "./PersonnelRhClient";

export const dynamic = "force-dynamic";

export default async function ParametresRhPage() {
  const user = await getCurrentUser();
  await ensureSycebnlSchema();

  const [bareme, params, personnel, axes] = await Promise.all([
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
    query<{
      id: string;
      code: string;
      nom: string;
      fonction: string | null;
      departement: string | null;
      matricule: string | null;
      telephone: string | null;
      actif: boolean;
      salaire_base_jour: string | null;
      salaire_base_mois: string | null;
      indemnite_logement: string | null;
      indemnite_transport: string | null;
      jours_ouvrables_defaut: number;
      devise: string;
      axe_projet_id: string | null;
    }>(
      `SELECT id, code, nom, fonction, departement, matricule, telephone, actif,
              salaire_base_jour::text, salaire_base_mois::text,
              indemnite_logement::text, indemnite_transport::text,
              COALESCE(jours_ouvrables_defaut, 26) AS jours_ouvrables_defaut,
              COALESCE(devise, 'CDF') AS devise,
              axe_projet_id::text AS axe_projet_id
       FROM rh_agents
       ORDER BY code`
    ),
    query<{ id: string; code: string; libelle: string; type_axe: string }>(
      `SELECT id, code, libelle, type_axe FROM axes_analytiques
       WHERE actif = TRUE ORDER BY type_axe, code`
    ),
  ]);

  const smig = buildSmigFromParams(params.rows);
  const tauxVenteUsd = await getTauxVenteUsd(new Date().toISOString().slice(0, 10));
  const idsRestriction = await idsProjetsRestriction();
  const axesVisibles = filtrerAxesProjet(axes.rows, idsRestriction);
  const personnelVisibleListe = personnel.rows.filter((f) =>
    personnelVisible(idsRestriction, f.axe_projet_id)
  );
  const peutEcrire = user ? canWriteRh(user.role) : false;

  return (
    <AppFrame>
      <h1>Paramètres RH</h1>
      <p className="page-sub">
        Quatre blocs : personnel, SMIG, barème, références. La paie se fait dans{" "}
        <Link href="/rh">RH — paiements des salaires</Link>. Le personnel
        s’ajoute ici, hors Auxiliaire.
      </p>
      <nav className="rh-sommaire" aria-label="Blocs Paramètres RH">
        <a href="#personnel">1. Personnel</a>
        <a href="#smig">2. SMIG</a>
        <a href="#bareme">3. Barème</a>
        <a href="#references">4. Références</a>
        <Link href="/rh">Paie : RH — paiements des salaires</Link>
      </nav>
      <PersonnelRhClient
        personnel={personnelVisibleListe}
        axes={axesVisibles}
        canWrite={peutEcrire}
      />
      <ParametresRhClient
        bareme={bareme.rows}
        smig={smig}
        tauxVenteUsd={tauxVenteUsd}
        canWrite={peutEcrire}
      />
      <ParametresRhTaux canAdmin={user?.role === "administrateur"} />
      <p className="muted">
        La paie se fait dans{" "}
        <Link href="/rh">RH — paiements des salaires</Link>. Les bulletins,
        l’ordre et les comptes 641 et 421 restent sur cet écran RH.
      </p>
    </AppFrame>
  );
}
