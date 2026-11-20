import { AppFrame } from "@/components/AppFrame";
import { query } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canSaisirEcritures } from "@/lib/roles";
import { EcrituresClient } from "./EcrituresClient";

export default async function EcrituresPage({
  searchParams,
}: {
  searchParams: Promise<{ journal?: string }>;
}) {
  const user = await getCurrentUser();
  const sp = await searchParams;
  const journalInitial = sp.journal || "";

  const [comptes, journaux, ecritures] = await Promise.all([
    query<{ id: string; numero: string; libelle: string }>(
      `SELECT id, numero, libelle FROM comptes WHERE actif = TRUE ORDER BY numero`
    ),
    query<{ code: string; libelle: string }>(
      `SELECT code, libelle FROM journaux ORDER BY code`
    ),
    query<{
      id: string;
      numero: number;
      date_ecriture: string;
      piece: string | null;
      libelle: string;
      journal: string;
      saisi_par: string;
      total_debit: string;
      total_credit: string;
    }>(
      `SELECT e.id, e.numero, e.date_ecriture::text, e.piece, e.libelle,
              j.code AS journal, u.login AS saisi_par,
              COALESCE(SUM(l.debit),0)::text AS total_debit,
              COALESCE(SUM(l.credit),0)::text AS total_credit
       FROM ecritures e
       JOIN journaux j ON j.id = e.journal_id
       JOIN utilisateurs u ON u.id = e.cree_par
       LEFT JOIN lignes_ecriture l ON l.ecriture_id = e.id
       GROUP BY e.id, j.code, u.login
       ORDER BY e.date_ecriture DESC, e.numero DESC
       LIMIT 50`
    ),
  ]);

  return (
    <AppFrame>
      <h1>Saisie d&apos;écritures</h1>
      <p className="page-sub">Comptabilité en partie double — débit = crédit</p>
      <EcrituresClient
        comptes={comptes.rows}
        journaux={journaux.rows}
        ecritures={ecritures.rows}
        canWrite={user ? canSaisirEcritures(user.role) : false}
        journalInitial={journalInitial}
      />
    </AppFrame>
  );
}
