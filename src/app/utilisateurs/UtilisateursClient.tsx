"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ROLE_GUIDES,
  ROLE_LABELS,
  ROLE_RANK,
  ROLES,
  type Role,
} from "@/lib/roles";

type UserRow = {
  id: string;
  login: string;
  nom_complet: string;
  role: Role;
  actif: boolean;
};

export function UtilisateursClient({
  users,
  canManage,
  currentUserId,
}: {
  users: UserRow[];
  canManage: boolean;
  currentUserId: string;
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [erreur, setErreur] = useState("");
  const [ok, setOk] = useState("");

  async function changerRole(userId: string, role: Role) {
    setErreur("");
    setOk("");
    setPendingId(userId);
    const res = await fetch("/api/utilisateurs/role", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, role }),
    });
    const data = await res.json().catch(() => ({}));
    setPendingId(null);
    if (!res.ok) {
      setErreur(data.erreur || "Changement de rôle impossible.");
      return;
    }
    setOk(
      data.inchange
        ? "Rôle déjà en place."
        : `Rôle de ${data.utilisateur.login} → ${data.utilisateur.label}.`
    );
    router.refresh();
  }

  function roleOptionsFor(u: UserRow) {
    return ROLES.map((r) => ({
      value: r,
      label: ROLE_LABELS[r],
      rank: ROLE_RANK[r],
      current: r === u.role,
    }));
  }

  return (
    <>
      <div className="panel">
        <h2>Guide des rôles</h2>
        <p className="page-sub" style={{ marginTop: 0 }}>
          Chaque compte a un seul rôle. L’administrateur peut monter
          (upgrade) ou descendre (downgrade) le rôle d’un utilisateur.
        </p>
        <div className="role-guides">
          {ROLES.map((role) => {
            const g = ROLE_GUIDES[role];
            return (
              <div key={role} className="role-card">
                <h3>
                  {ROLE_LABELS[role]}
                  <span className="badge">{role}</span>
                </h3>
                <p>{g.resume}</p>
                <div className="role-cols">
                  <div>
                    <strong>Peut</strong>
                    <ul>
                      {g.peut.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <strong>Ne peut pas</strong>
                    <ul>
                      {g.nePeutPas.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {erreur ? <p className="error">{erreur}</p> : null}
      {ok ? <p className="muted">{ok}</p> : null}

      <div className="panel">
        <h2>Comptes nominatifs (5)</h2>
        <table className="table">
          <thead>
            <tr>
              <th>Login</th>
              <th>Nom</th>
              <th>Rôle actuel</th>
              <th>Actif</th>
              {canManage ? <th>Changer le rôle</th> : null}
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.login}</td>
                <td>
                  {u.nom_complet}
                  {u.id === currentUserId ? (
                    <span className="muted"> (vous)</span>
                  ) : null}
                </td>
                <td>
                  <span className="badge">{ROLE_LABELS[u.role]}</span>
                </td>
                <td>{u.actif ? "Oui" : "Non"}</td>
                {canManage ? (
                  <td>
                    <div className="actions">
                      <select
                        key={`${u.id}-${u.role}`}
                        aria-label={`Rôle de ${u.login}`}
                        value={u.role}
                        disabled={pendingId === u.id}
                        onChange={(e) =>
                          changerRole(u.id, e.target.value as Role)
                        }
                      >
                        {roleOptionsFor(u).map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                            {o.rank < ROLE_RANK[u.role]
                              ? " ↑ upgrade"
                              : o.rank > ROLE_RANK[u.role]
                                ? " ↓ downgrade"
                                : " (actuel)"}
                          </option>
                        ))}
                      </select>
                    </div>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
        {!canManage ? (
          <p className="muted" style={{ marginBottom: 0 }}>
            Consultation seule — seul un administrateur peut modifier les
            rôles.
          </p>
        ) : null}
      </div>
    </>
  );
}
