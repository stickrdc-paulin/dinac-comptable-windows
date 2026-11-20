import { AppFrame } from "@/components/AppFrame";
import { query } from "@/lib/db";
import { ROLE_LABELS, type Role } from "@/lib/roles";

export default async function UtilisateursPage() {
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
    <AppFrame>
      <h1>Droits / utilisateurs</h1>
      <p className="page-sub">
        5 utilisateurs nominatifs — administrateur, validateur, saisie,
        consultation
      </p>
      <div className="panel">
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
    </AppFrame>
  );
}
