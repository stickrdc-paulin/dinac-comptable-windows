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
import { ThTri, useTriTableau } from "@/components/TriTableau";
import { journalLibelleAvecCode } from "@/lib/saisie-journal";

type UserRow = {
  id: string;
  login: string;
  nom_complet: string;
  role: Role;
  actif: boolean;
  email?: string | null;
  auth_provider?: string | null;
  inscription_statut?: string | null;
};

type DemandeRow = {
  id: string;
  login: string;
  nomComplet: string;
  email: string | null;
  roleProvisoire: Role;
  authProvider: string;
  creeLe: string;
};

export function UtilisateursClient({
  users,
  demandes,
  canManage,
  currentUserId,
  journauxParUser,
  journaux,
  projetsParUser,
  projets,
}: {
  users: UserRow[];
  demandes: DemandeRow[];
  canManage: boolean;
  currentUserId: string;
  journauxParUser: Record<string, string[]>;
  journaux: { code: string; libelle: string }[];
  projetsParUser: Record<string, string[]>;
  projets: { id: string; code: string; libelle: string }[];
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [erreur, setErreur] = useState("");
  const [ok, setOk] = useState("");
  const [rolesChoisis, setRolesChoisis] = useState<Record<string, Role>>({});
  const [journauxChoisis, setJournauxChoisis] = useState<Record<string, string[]>>(
    journauxParUser
  );
  const [projetsChoisis, setProjetsChoisis] = useState<Record<string, string[]>>(
    projetsParUser
  );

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

  async function enregistrerJournaux(userId: string) {
    setErreur("");
    setOk("");
    setPendingId(userId);
    const res = await fetch("/api/utilisateurs/journaux", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId,
        journaux: journauxChoisis[userId] || [],
      }),
    });
    const data = await res.json().catch(() => ({}));
    setPendingId(null);
    if (!res.ok) {
      setErreur(data.erreur || "Droits de journal impossibles à enregistrer.");
      return;
    }
    setOk(
      data.restreint
        ? "Journaux enregistrés pour ce compte."
        : "Aucune restriction : tous les journaux restent ouverts."
    );
    router.refresh();
  }

  async function enregistrerProjets(userId: string) {
    setErreur("");
    setOk("");
    setPendingId(userId);
    const res = await fetch("/api/utilisateurs/projets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId,
        projets: projetsChoisis[userId] || [],
      }),
    });
    const data = await res.json().catch(() => ({}));
    setPendingId(null);
    if (!res.ok) {
      setErreur(data.erreur || "Affectation des projets impossible.");
      return;
    }
    const n = Array.isArray(data.projets) ? data.projets.length : 0;
    setOk(
      n
        ? `${n} projet${n > 1 ? "s" : ""} affecté${n > 1 ? "s" : ""} à ce compte.`
        : "Aucun projet affecté : le Lecteur ne voit aucun projet."
    );
    router.refresh();
  }

  async function traiterDemande(
    userId: string,
    action: "valider" | "refuser"
  ) {
    setErreur("");
    setOk("");
    if (action === "valider") {
      const role = rolesChoisis[userId];
      if (!role) {
        setErreur(
          "Choisissez un des 5 niveaux (Ordonnateur, Validateur, Préparateur, Vérificateur ou Lecteur) avant de valider."
        );
        return;
      }
    }
    setPendingId(userId);
    const role = rolesChoisis[userId];
    const res = await fetch("/api/utilisateurs/inscriptions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        action === "valider" ? { userId, action, role } : { userId, action }
      ),
    });
    const data = await res.json().catch(() => ({}));
    setPendingId(null);
    if (!res.ok) {
      setErreur(data.erreur || "Action impossible.");
      return;
    }
    if (action === "valider") {
      setOk(
        `Compte ${data.utilisateur.login} validé — rôle ${data.utilisateur.label} attribué.`
      );
    } else {
      setOk(`Demande refusée (${data.utilisateur.login}).`);
    }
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

  const comptesActifs = users.filter(
    (u) => u.inscription_statut !== "en_attente"
  );
  const triDemandes = useTriTableau(
    demandes,
    (d, cle) => {
      switch (cle) {
        case "demande":
          return d.nomComplet;
        case "email":
          return d.email || "";
        case "source":
          return d.authProvider;
        case "niveau":
          return ROLE_LABELS[d.roleProvisoire] || d.roleProvisoire;
        default:
          return "";
      }
    }
  );
  const triComptes = useTriTableau(
    comptesActifs,
    (u, cle) => {
      switch (cle) {
        case "login":
          return u.login;
        case "nom":
          return u.nom_complet;
        case "role":
          return ROLE_LABELS[u.role];
        case "actif":
          return u.actif;
        default:
          return "";
      }
    }
  );

  return (
    <>
      <div className="panel">
        <h2>Guide des rôles</h2>
        <p className="page-sub" style={{ marginTop: 0 }}>
          Chaque compte a un seul rôle. Pour une inscription Gmail, l’Ordonnateur
          choisit le rôle au moment de la validation (aucun rôle opérationnel
          automatique).
        </p>
        <div className="role-guides">
          {ROLES.map((role) => {
            const g = ROLE_GUIDES[role];
            return (
              <div key={role} className="role-card">
                <h3>{ROLE_LABELS[role]}</h3>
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

      {canManage ? (
        <div className="panel">
          <h2>
            Demandes d’enregistrement
            {demandes.length > 0 ? (
              <span className="badge" style={{ marginLeft: "0.5rem" }}>
                {demandes.length} en attente
              </span>
            ) : null}
          </h2>
          <p className="page-sub" style={{ marginTop: 0 }}>
            Comptes Gmail (ou autre) non opérationnels tant que vous n’avez pas
            validé et attribué un des 5 niveaux : Ordonnateur, Validateur,
            Préparateur, Vérificateur, Lecteur.
          </p>
          {demandes.length === 0 ? (
            <p className="muted" style={{ marginBottom: 0 }}>
              Aucune demande en attente.
            </p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <ThTri
                    cle="demande"
                    tri={triDemandes.tri}
                    onTri={triDemandes.changerTri}
                  >
                    Demande
                  </ThTri>
                  <ThTri
                    cle="email"
                    tri={triDemandes.tri}
                    onTri={triDemandes.changerTri}
                  >
                    E-mail
                  </ThTri>
                  <ThTri
                    cle="source"
                    tri={triDemandes.tri}
                    onTri={triDemandes.changerTri}
                  >
                    Source
                  </ThTri>
                  <ThTri
                    cle="niveau"
                    tri={triDemandes.tri}
                    onTri={triDemandes.changerTri}
                  >
                    Niveau à attribuer
                  </ThTri>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {triDemandes.lignesTriees.map((d) => {
                  const roleSel = rolesChoisis[d.id] || "";
                  return (
                    <tr key={d.id}>
                      <td>
                        <strong>{d.nomComplet}</strong>
                        <div className="muted">{d.login}</div>
                        <div className="muted">
                          {d.creeLe
                            ? new Date(d.creeLe).toLocaleString("fr-FR")
                            : ""}
                        </div>
                      </td>
                      <td>{d.email || "—"}</td>
                      <td>
                        <span className="badge">
                          {d.authProvider === "google"
                            ? "Gmail"
                            : d.authProvider === "unesco"
                              ? "UNESCO"
                              : d.authProvider}
                        </span>
                      </td>
                      <td>
                        <select
                          aria-label={`Niveau pour ${d.login}`}
                          value={roleSel}
                          disabled={pendingId === d.id}
                          onChange={(e) =>
                            setRolesChoisis((prev) => ({
                              ...prev,
                              [d.id]: e.target.value as Role,
                            }))
                          }
                        >
                          <option value="">Choisir un niveau…</option>
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABELS[r]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <div className="actions">
                          <button
                            type="button"
                            className="btn"
                            disabled={pendingId === d.id || !roleSel}
                            onClick={() => void traiterDemande(d.id, "valider")}
                          >
                            Valider
                          </button>
                          <button
                            type="button"
                            className="btn danger"
                            disabled={pendingId === d.id}
                            onClick={() => void traiterDemande(d.id, "refuser")}
                          >
                            Refuser
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : null}

      <div className="panel">
        <h2>Comptes</h2>
        <table className="table">
          <thead>
            <tr>
              <ThTri
                cle="login"
                tri={triComptes.tri}
                onTri={triComptes.changerTri}
              >
                Login
              </ThTri>
              <ThTri cle="nom" tri={triComptes.tri} onTri={triComptes.changerTri}>
                Nom
              </ThTri>
              <ThTri
                cle="role"
                tri={triComptes.tri}
                onTri={triComptes.changerTri}
              >
                Rôle actuel
              </ThTri>
              <ThTri
                cle="actif"
                tri={triComptes.tri}
                onTri={triComptes.changerTri}
              >
                Actif
              </ThTri>
              {canManage ? <th>Changer le rôle</th> : null}
            </tr>
          </thead>
          <tbody>
            {triComptes.lignesTriees.map((u) => (
              <tr key={u.id}>
                <td>
                  {u.login}
                  {u.auth_provider === "google" ? (
                    <span className="muted"> · Gmail</span>
                  ) : null}
                  {u.auth_provider === "unesco" ? (
                    <span className="muted"> · UNESCO</span>
                  ) : null}
                </td>
                <td>
                  {u.nom_complet}
                  {u.id === currentUserId ? (
                    <span className="muted"> (vous)</span>
                  ) : null}
                  {u.email ? (
                    <div className="muted">{u.email}</div>
                  ) : null}
                </td>
                <td>
                  <span className="badge">{ROLE_LABELS[u.role]}</span>
                  {u.inscription_statut === "refuse" ? (
                    <span className="badge">refusé</span>
                  ) : null}
                </td>
                <td>{u.actif ? "Oui" : "Non"}</td>
                {canManage ? (
                  <td>
                    <div className="actions">
                      <select
                        key={`${u.id}-${u.role}`}
                        aria-label={`Rôle de ${u.login}`}
                        value={u.role}
                        disabled={pendingId === u.id || !u.actif}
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
            Lecture seule — seul un Ordonnateur peut modifier les rôles et
            valider les inscriptions.
          </p>
        ) : null}
      </div>

      <div className="panel">
        <h2>Droits par journal</h2>
        <p className="page-sub" style={{ marginTop: 0 }}>
          Cochez les journaux ouverts à chaque compte. Aucune case cochée :
          tous les journaux de saisie restent ouverts. L’ordonnateur n’est pas
          limité.
        </p>
        <table className="table">
          <thead>
            <tr>
              <th>Compte</th>
              {journaux.map((j) => (
                <th key={j.code}>{journalLibelleAvecCode(j.code, j.libelle)}</th>
              ))}
              {canManage ? <th></th> : null}
            </tr>
          </thead>
          <tbody>
            {users
              .filter((u) => u.actif)
              .map((u) => {
                const choisis = journauxChoisis[u.id] || [];
                return (
                  <tr key={`j-${u.id}`}>
                    <td>
                      {u.login}
                      <div className="muted">{ROLE_LABELS[u.role]}</div>
                    </td>
                    {journaux.map((j) => (
                      <td key={j.code}>
                        <input
                          type="checkbox"
                          aria-label={`${journalLibelleAvecCode(j.code, j.libelle)} pour ${u.login}`}
                          checked={choisis.includes(j.code)}
                          disabled={!canManage || u.role === "administrateur"}
                          onChange={(e) => {
                            const suivant = e.target.checked
                              ? [...choisis, j.code]
                              : choisis.filter((c) => c !== j.code);
                            setJournauxChoisis((prev) => ({
                              ...prev,
                              [u.id]: suivant,
                            }));
                          }}
                        />
                      </td>
                    ))}
                    {canManage ? (
                      <td>
                        <button
                          type="button"
                          className="btn secondary"
                          disabled={pendingId === u.id || u.role === "administrateur"}
                          onClick={() => void enregistrerJournaux(u.id)}
                        >
                          Enregistrer
                        </button>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>

      <div className="panel">
        <h2>Projets affectés</h2>
        <p className="page-sub" style={{ marginTop: 0 }}>
          Cochez les projets de chaque compte, sauf l’administrateur. Aucune
          case cochée : le compte ne voit aucun projet, même en demandant son
          identifiant. L’administrateur voit et contrôle tous les projets, sans
          affectation. L’affectation se fait ici, puis se lit aussi dans la
          Saisie des écritures, les journaux, le grand livre, la balance, les
          états, le budget et les exports.
        </p>
        <table className="table">
          <thead>
            <tr>
              <th>Compte</th>
              {projets.map((p) => (
                <th key={p.id}>
                  {p.code}
                  <div className="muted">{p.libelle}</div>
                </th>
              ))}
              {canManage ? <th></th> : null}
            </tr>
          </thead>
          <tbody>
            {users
              .filter((u) => u.actif)
              .map((u) => {
                const choisis = projetsChoisis[u.id] || [];
                const limite = u.role !== "administrateur";
                return (
                  <tr key={`p-${u.id}`}>
                    <td>
                      {u.login}
                      <div className="muted">{ROLE_LABELS[u.role]}</div>
                    </td>
                    {projets.map((p) => (
                      <td key={p.id}>
                        {limite ? (
                          <input
                            type="checkbox"
                            aria-label={`${p.code} pour ${u.login}`}
                            checked={choisis.includes(p.id)}
                            disabled={!canManage}
                            onChange={(e) => {
                              const suivant = e.target.checked
                                ? [...choisis, p.id]
                                : choisis.filter((c) => c !== p.id);
                              setProjetsChoisis((prev) => ({
                                ...prev,
                                [u.id]: suivant,
                              }));
                            }}
                          />
                        ) : (
                          <span className="muted">Tous</span>
                        )}
                      </td>
                    ))}
                    {canManage ? (
                      <td>
                        <button
                          type="button"
                          className="btn secondary"
                          disabled={pendingId === u.id || !limite}
                          onClick={() => void enregistrerProjets(u.id)}
                        >
                          Enregistrer
                        </button>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    </>
  );
}
