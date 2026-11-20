import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { canWriteRh } from "@/lib/roles";
import { query } from "@/lib/db";
import { RhClient } from "./RhClient";

export default async function RhPage({
  searchParams,
}: {
  searchParams: Promise<{ periode?: string; statut?: string }>;
}) {
  const user = await getCurrentUser();
  const sp = await searchParams;
  const periode = sp.periode || "";
  const statut = sp.statut || "";

  const [agents, paiements, comptes] = await Promise.all([
    query<{
      id: string;
      code: string;
      nom: string;
      type_agent: string;
      matricule: string | null;
      telephone: string | null;
      actif: boolean;
    }>(
      `SELECT id, code, nom, type_agent, matricule, telephone, actif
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
    }>(
      `SELECT p.id, p.agent_id, p.periode, p.type_element, p.libelle,
              p.montant::text, p.statut, p.date_prevue::text, p.date_paiement::text,
              p.notes, p.ecriture_id,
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
  ]);

  return (
    <AppFrame>
      <h1>RH — paiements agents</h1>
      <p className="page-sub">
        Module bonus : préparation et suivi des salaires / primes (agents &amp;
        fonctionnaires). Écriture type Préparateur, limitée à ce module (pas de
        6ᵉ login).
      </p>
      <RhClient
        agents={agents.rows}
        paiements={paiements.rows}
        comptes={comptes.rows}
        periode={periode}
        statut={statut}
        canWrite={user ? canWriteRh(user.role) : false}
      />
    </AppFrame>
  );
}
