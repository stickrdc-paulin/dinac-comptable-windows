import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { query } from "@/lib/db";
import { canSaisirEcritures } from "@/lib/roles";
import { EcrituresClient } from "./EcrituresClient";

export default async function EcrituresPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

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
    <AppShell user={user}>
      <h1>Module 2 — Comptabilité en partie double</h1>
      <EcrituresClient
        comptes={comptes.rows}
        journaux={journaux.rows}
        ecritures={ecritures.rows}
        canWrite={canSaisirEcritures(user.role)}
      />
    </AppShell>
  );
}
