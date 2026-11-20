import { AppFrame } from "@/components/AppFrame";
import { query } from "@/lib/db";

export default async function TracabilitePage() {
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
     LIMIT 80`
  );

  return (
    <AppFrame>
      <h1>Traçabilité</h1>
      <p className="page-sub">
        Journal d&apos;audit — connexions, comptes, écritures
      </p>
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
            {audit.rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="muted">
                  Aucun événement.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </AppFrame>
  );
}
