import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { query } from "@/lib/db";
import { getGrandLivre } from "@/lib/accounting";
import { GrandLivreClient } from "./GrandLivreClient";

export default async function GrandLivrePage({
  searchParams,
}: {
  searchParams: Promise<{ compteId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const sp = await searchParams;
  const compteId = sp.compteId || "";

  const [comptes, mouvements] = await Promise.all([
    query<{ id: string; numero: string; libelle: string }>(
      `SELECT id, numero, libelle FROM comptes WHERE actif = TRUE ORDER BY numero`
    ),
    getGrandLivre(compteId || undefined),
  ]);

  return (
    <AppShell user={user}>
      <h1>Module 4 — Grand livre</h1>
      <GrandLivreClient
        comptes={comptes.rows}
        compteId={compteId}
        mouvements={mouvements.rows}
      />
    </AppShell>
  );
}
