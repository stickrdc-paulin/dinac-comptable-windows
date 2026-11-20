import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { query } from "@/lib/db";
import { ROLE_LABELS, type Role } from "@/lib/roles";

export default async function UtilisateursPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const res = await query<{
    login: string;
    nom_complet: string;
    role: Role;
    actif: boolean;
  }>(
    `SELECT login, nom_complet, role, actif
     FROM utilisateurs
     ORDER BY login`
  );

  return (
    <AppShell user={user}>
      <h1>Module 9 — Droits / utilisateurs</h1>
      <div className="panel">
        <p className="muted">
          DAO : 5 utilisateurs nominatifs. Rôles : administrateur, validateur,
          saisie, consultation.
        </p>
        <table className="table">
          <thead>
            <tr>
              <th>Login</th>
              <th>Nom</th>
              <th>Rôle</th>
              <th>Actif</th>
            </tr>
          </thead>
          <tbody>
            {res.rows.map((u) => (
              <tr key={u.login}>
                <td>{u.login}</td>
                <td>{u.nom_complet}</td>
                <td>{ROLE_LABELS[u.role]}</td>
                <td>{u.actif ? "Oui" : "Non"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
