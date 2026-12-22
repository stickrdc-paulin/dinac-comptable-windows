import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { canWriteMetier } from "@/lib/roles";
import { getMouvementsTiers } from "@/lib/accounting";
import { query } from "@/lib/db";
import { AuxiliaireClient } from "./AuxiliaireClient";

export default async function AuxiliairePage({
  searchParams,
}: {
  searchParams: Promise<{ tiersId?: string }>;
}) {
  const user = await getCurrentUser();
  const sp = await searchParams;
  const selectedId = sp.tiersId || "";

  const [comptes, tiers] = await Promise.all([
    query<{ id: string; numero: string; libelle: string }>(
      `SELECT id, numero, libelle FROM comptes
       WHERE actif = TRUE
         AND (numero LIKE '4%' OR numero LIKE '46%')
       ORDER BY numero`
    ),
    query<{
      id: string;
      code: string;
      nom: string;
      type_tiers: string;
      actif: boolean;
      telephone: string | null;
      email: string | null;
      compte_id: string | null;
      compte_numero: string | null;
      compte_libelle: string | null;
    }>(
      `SELECT t.id, t.code, t.nom, t.type_tiers, t.actif, t.telephone, t.email,
              t.compte_id, c.numero AS compte_numero, c.libelle AS compte_libelle
       FROM tiers t
       LEFT JOIN comptes c ON c.id = t.compte_id
       ORDER BY t.code`
    ),
  ]);

  const selected = tiers.rows.find((t) => t.id === selectedId);
  const mouvements = selected
    ? await getMouvementsTiers({
        tiersId: selected.id,
        compteId: selected.compte_id || undefined,
      })
    : { rows: [] };

  return (
    <AppFrame>
      <h1>Auxiliaire (tiers)</h1>
      <p className="page-sub">
        Fournisseurs, clients, prestataires et autres tiers — compte collectif et
        lettrage manuel, pré-lettrage et lettrage automatique. Le personnel se
        crée dans Paramètres RH ou dans RH — paiements des salaires. Les anciens
        tiers Agent restent consultables.
      </p>
      <AuxiliaireClient
        comptes={comptes.rows}
        tiers={tiers.rows}
        selectedId={selectedId}
        mouvements={mouvements.rows}
        canWrite={user ? canWriteMetier(user.role) : false}
      />
    </AppFrame>
  );
}
