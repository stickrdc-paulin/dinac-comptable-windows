import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { canWriteMetier } from "@/lib/roles";
import { getMouvementsCompte } from "@/lib/accounting";
import { query } from "@/lib/db";
import { LettrageComptesClient } from "./LettrageComptesClient";

export const dynamic = "force-dynamic";

export default async function LettrageComptesPage({
  searchParams,
}: {
  searchParams: Promise<{ compteId?: string }>;
}) {
  const user = await getCurrentUser();
  const sp = await searchParams;
  const compteId = sp.compteId || "";
  const comptes = await query<{ id: string; numero: string; libelle: string }>(
    `SELECT id, numero, libelle FROM comptes
     WHERE actif = TRUE
     ORDER BY numero`
  );
  const mouvements = compteId
    ? await getMouvementsCompte({ compteId })
    : { rows: [] };

  return (
    <AppFrame>
      <h1>Lettrage des comptes</h1>
      <p className="page-sub">
        Lettrage manuel, pré-lettrage et lettrage automatique d’un compte du
        plan. USD avec USD, CDF avec CDF, sans conversion. Un écart de
        règlement dans la même devise peut être proposé. Le lettrage des tiers
        reste dans Auxiliaire.
      </p>
      <LettrageComptesClient
        comptes={comptes.rows}
        compteId={compteId}
        mouvements={mouvements.rows}
        canWrite={Boolean(user && canWriteMetier(user.role))}
      />
    </AppFrame>
  );
}
