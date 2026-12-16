import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { canManageUsers, type Role } from "@/lib/roles";
import { UtilisateursClient } from "./UtilisateursClient";

export default async function UtilisateursPage() {
  const user = await getCurrentUser();
  const res = await query<{
    id: string;
    login: string;
    nom_complet: string;
    role: Role;
    actif: boolean;
    email: string | null;
    auth_provider: string;
    inscription_statut: string;
  }>(
    `SELECT id, login, nom_complet, role, actif,
            email, auth_provider, inscription_statut
     FROM utilisateurs
     ORDER BY login`
  );

  const demandesFull = await query<{
    id: string;
    login: string;
    nom_complet: string;
    email: string | null;
    role: Role;
    auth_provider: string;
    cree_le: string;
  }>(
    `SELECT id, login, nom_complet, email, role, auth_provider, cree_le
     FROM utilisateurs
     WHERE inscription_statut = 'en_attente'
     ORDER BY cree_le ASC`
  );

  return (
    <AppFrame>
      <h1>Droits / utilisateurs</h1>
      <p className="page-sub">
        Comptes nominatifs, demandes d’enregistrement Gmail, attribution des
        rôles par l’Ordonnateur
      </p>
      <UtilisateursClient
        users={res.rows}
        demandes={demandesFull.rows.map((r) => ({
          id: r.id,
          login: r.login,
          nomComplet: r.nom_complet,
          email: r.email,
          roleProvisoire: r.role,
          authProvider: r.auth_provider,
          creeLe: r.cree_le,
        }))}
        canManage={user ? canManageUsers(user.role) : false}
        currentUserId={user?.id || ""}
      />
    </AppFrame>
  );
}
