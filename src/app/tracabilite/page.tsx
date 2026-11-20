import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { StubModule } from "@/components/StubModule";
import { query } from "@/lib/db";

export default async function TracabilitePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const audit = await query<{
    action: string;
    entite: string;
    entite_id: string | null;
    cree_le: string;
    login: string | null;
  }>(
    `SELECT a.action, a.entite, a.entite_id, a.cree_le::text, u.login
     FROM journal_audit a
     LEFT JOIN utilisateurs u ON u.id = a.utilisateur_id
     ORDER BY a.id DESC
     LIMIT 30`
  );

  return (
    <AppShell user={user}>
      <StubModule
        numero={10}
        titre="Historique et traçabilité"
        description="Journal d'audit déjà alimenté (connexion, comptes, écritures)."
      />
      <div className="panel">
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Utilisateur</th>
              <th>Action</th>
              <th>Entité</th>
            </tr>
          </thead>
          <tbody>
            {audit.rows.map((r, i) => (
              <tr key={i}>
                <td>{r.cree_le}</td>
                <td>{r.login || "—"}</td>
                <td>{r.action}</td>
                <td>
                  {r.entite}
                  {r.entite_id ? ` (${String(r.entite_id).slice(0, 8)}…)` : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
