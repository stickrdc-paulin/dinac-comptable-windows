import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { listAxes } from "@/lib/axes";
import { query } from "@/lib/db";
import { canManageUsers, type Role } from "@/lib/roles";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { journauxDepuisDroit } from "@/lib/droits-journaux";
import { journauxVisiblesSaisie } from "@/lib/saisie-journal";
import { UtilisateursClient } from "./UtilisateursClient";

export default async function UtilisateursPage() {
  const user = await getCurrentUser();
  await ensureSycebnlSchema();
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

  const journaux = await query<{ code: string; libelle: string }>(
    `SELECT code, libelle FROM journaux ORDER BY code`
  );
  const droits = await query<{ utilisateur_id: string; journal_code: string }>(
    `SELECT utilisateur_id::text, journal_code FROM utilisateur_journaux`
  );
  const journauxParUser: Record<string, string[]> = {};
  for (const row of droits.rows) {
    journauxParUser[row.utilisateur_id] = [
      ...new Set([
        ...(journauxParUser[row.utilisateur_id] || []),
        ...journauxDepuisDroit(row.journal_code),
      ]),
    ];
  }

  const projets = await listAxes({ typeAxe: "projet", actifsSeuls: true });
  const affectations = await query<{
    utilisateur_id: string;
    axe_projet_id: string;
  }>(
    `SELECT utilisateur_id::text, axe_projet_id::text FROM utilisateur_projets`
  );
  const projetsParUser: Record<string, string[]> = {};
  for (const row of affectations.rows) {
    projetsParUser[row.utilisateur_id] = [
      ...(projetsParUser[row.utilisateur_id] || []),
      row.axe_projet_id,
    ];
  }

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
        journauxParUser={journauxParUser}
        journaux={journauxVisiblesSaisie(journaux.rows)}
        projetsParUser={projetsParUser}
        projets={projets.map((p) => ({
          id: p.id,
          code: p.code,
          libelle: p.libelle,
        }))}
      />
    </AppFrame>
  );
}
