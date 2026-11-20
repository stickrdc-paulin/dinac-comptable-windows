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
  }>(
    `SELECT id, login, nom_complet, role, actif
     FROM utilisateurs
     ORDER BY login`
  );

  return (
    <AppFrame>
      <h1>Droits / utilisateurs</h1>
      <p className="page-sub">
        5 utilisateurs nominatifs — rôles, limites et changement de droits
      </p>
      <UtilisateursClient
        users={res.rows}
        canManage={user ? canManageUsers(user.role) : false}
        currentUserId={user?.id || ""}
      />
    </AppFrame>
  );
}
