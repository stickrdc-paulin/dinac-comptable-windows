import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { canWriteRh } from "@/lib/roles";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { buildSmigFromParams } from "@/lib/rh-smig";
import { RH_COMPTE_CLES, buildRhComptesFromParams } from "@/lib/rh-comptes";
import { RhClient } from "./RhClient";

export const dynamic = "force-dynamic";

export default async function RhPage({
  searchParams,
}: {
  searchParams: Promise<{ periode?: string; statut?: string; agent?: string }>;
}) {
  const user = await getCurrentUser();
  await ensureSycebnlSchema();
  const sp = await searchParams;
  const periode = sp.periode || "";
  const statut = sp.statut || "";
  const agentId = sp.agent || "";

  const [agents, paiements, comptes, axes, bareme, params] = await Promise.all([
    query<{
      id: string;
      code: string;
      nom: string;
      type_agent: string;
      matricule: string | null;
      telephone: string | null;
      actif: boolean;
      fonction: string | null;
      departement: string | null;
      bareme_id: string | null;
      salaire_base_jour: string | null;
      salaire_base_mois: string | null;
      indemnite_logement: string | null;
      indemnite_transport: string | null;
      jours_ouvrables_defaut: number;
    }>(
      `SELECT id, code, nom, type_agent, matricule, telephone, actif,
              fonction, departement, bareme_id,
              salaire_base_jour::text, salaire_base_mois::text,
              indemnite_logement::text, indemnite_transport::text,
              COALESCE(jours_ouvrables_defaut, 26) AS jours_ouvrables_defaut
       FROM rh_agents
       ORDER BY code`
    ),
    query<{
      id: string;
      agent_id: string;
      periode: string;
      type_element: string;
      libelle: string;
      montant: string;
      statut: string;
      date_prevue: string | null;
      date_paiement: string | null;
      notes: string | null;
      ecriture_id: string | null;
      agent_code: string;
      agent_nom: string;
      type_agent: string;
      jours_pointes: string | null;
      net_a_payer: string | null;
    }>(
      `SELECT p.id, p.agent_id, p.periode, p.type_element, p.libelle,
              p.montant::text, p.statut, p.date_prevue::text, p.date_paiement::text,
              p.notes, p.ecriture_id,
              p.jours_pointes::text, p.net_a_payer::text,
              a.code AS agent_code, a.nom AS agent_nom, a.type_agent
       FROM rh_paiements p
       JOIN rh_agents a ON a.id = p.agent_id
       WHERE ($1 = '' OR p.periode = $1)
         AND ($2 = '' OR p.statut = $2)
       ORDER BY p.periode DESC, a.code, p.cree_le DESC`,
      [periode, statut]
    ),
    query<{ id: string; numero: string; libelle: string }>(
      `SELECT id, numero, libelle FROM comptes
       WHERE actif = TRUE
         AND (numero LIKE '6%' OR numero LIKE '4%' OR numero LIKE '5%')
       ORDER BY numero`
    ),
    query<{ id: string; code: string; libelle: string; type_axe: string }>(
      `SELECT id, code, libelle, type_axe FROM axes_analytiques
       WHERE actif = TRUE ORDER BY type_axe, code`
    ),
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
  ]);

  const smig = buildSmigFromParams(params.rows);
  const rhComptes = buildRhComptesFromParams(params.rows);

  return (
    <AppFrame>
      <h1>RH — paiements salaires</h1>
      <p className="page-sub">
        Paiement du mois (ordre masse → finances), fiches agents et bulletins.
        SMIG, barème et compte trésorerie salaires →{" "}
        <a href="/parametres-rh">Paramètres RH</a>.
      </p>
      <RhClient
        agents={agents.rows}
        paiements={paiements.rows}
        comptes={comptes.rows}
        axes={axes.rows}
        bareme={bareme.rows}
        smig={smig}
        rhComptes={rhComptes}
        periode={periode}
        statut={statut}
        initialAgentId={agentId}
        canWrite={user ? canWriteRh(user.role) : false}
      />
    </AppFrame>
  );
}
