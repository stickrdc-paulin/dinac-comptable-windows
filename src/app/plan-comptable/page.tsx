import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { query } from "@/lib/db";
import { canWriteComptes } from "@/lib/roles";
import { PlanComptableClient } from "./PlanComptableClient";

export default async function PlanComptablePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const res = await query<{
    id: string;
    numero: string;
    libelle: string;
    classe: number;
    type_compte: string;
    sens_solde: string;
    actif: boolean;
  }>(
    `SELECT id, numero, libelle, classe, type_compte, sens_solde, actif
     FROM comptes ORDER BY numero`
  );

  return (
    <AppShell user={user}>
      <h1>Module 1 — Plan comptable</h1>
      <PlanComptableClient
        initial={res.rows}
        canWrite={canWriteComptes(user.role)}
      />
    </AppShell>
  );
}
