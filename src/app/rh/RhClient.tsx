"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  RH_AGENT_TYPE_LABELS,
  RH_ELEMENT_TYPE_LABELS,
  RH_STATUT_LABELS,
  type RhStatut,
} from "@/lib/rh";

type Agent = {
  id: string;
  code: string;
  nom: string;
  type_agent: string;
  matricule: string | null;
  telephone: string | null;
  actif: boolean;
};

type Paiement = {
  id: string;
  agent_id: string;
  periode: string;
  type_element: string;
  libelle: string;
  montant: string;
  statut: string;
  date_prevue: string | null;
  date_paiement: string | null;
  notes: string | null;
  ecriture_id: string | null;
  agent_code: string;
  agent_nom: string;
  type_agent: string;
};

type Compte = { id: string; numero: string; libelle: string };

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function currentPeriode() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function RhClient({
  agents,
  paiements,
  comptes,
  periode,
  statut,
  canWrite,
}: {
  agents: Agent[];
  paiements: Paiement[];
  comptes: Compte[];
  periode: string;
  statut: string;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [erreur, setErreur] = useState("");
  const [selected, setSelected] = useState<string[]>([]);

  const actifs = useMemo(() => agents.filter((a) => a.actif), [agents]);
  const charges = comptes.filter((c) => c.numero.startsWith("6"));
  const reglements = comptes.filter(
    (c) => c.numero.startsWith("4") || c.numero.startsWith("5")
  );

  function toggle(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function creerAgent(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErreur("");
    setMsg("");
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/rh/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: fd.get("code"),
        nom: fd.get("nom"),
        typeAgent: fd.get("typeAgent"),
        matricule: fd.get("matricule") || null,
        telephone: fd.get("telephone") || null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Création agent impossible.");
      return;
    }
    e.currentTarget.reset();
    setMsg("Agent enregistré.");
    router.refresh();
  }

  async function creerPaiement(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErreur("");
    setMsg("");
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/rh/paiements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agentId: fd.get("agentId"),
        periode: fd.get("periode"),
        typeElement: fd.get("typeElement"),
        libelle: fd.get("libelle"),
        montant: Number(fd.get("montant")),
        datePrevue: fd.get("datePrevue") || null,
        notes: fd.get("notes") || null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Création paiement impossible.");
      return;
    }
    e.currentTarget.reset();
    setMsg("Élément de paiement préparé.");
    router.refresh();
  }

  async function changerStatut(id: string, next: RhStatut) {
    setErreur("");
    setMsg("");
    const res = await fetch(`/api/rh/paiements/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ statut: next }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Changement de statut impossible.");
      return;
    }
    setMsg(`Statut → ${RH_STATUT_LABELS[next]}.`);
    router.refresh();
  }

  async function comptabiliser(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErreur("");
    setMsg("");
    if (!selected.length) {
      setErreur("Sélectionnez au moins un paiement validé.");
      return;
    }
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/rh/paiements/comptabiliser", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        paiementIds: selected,
        compteChargeId: fd.get("compteChargeId"),
        compteReglementId: fd.get("compteReglementId"),
        dateEcriture: fd.get("dateEcriture"),
        journalCode: "OD",
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Comptabilisation impossible.");
      return;
    }
    setSelected([]);
    setMsg(
      `Comptabilisé : ${data.paiements} paiement(s), total ${data.total}. Écriture n°${data.ecriture?.numero}.`
    );
    router.refresh();
  }

  return (
    <>
      {erreur ? <p className="error">{erreur}</p> : null}
      {msg ? <p className="muted">{msg}</p> : null}

      <div className="panel">
        <h2>Agents / fonctionnaires</h2>
        <table className="table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Nom</th>
              <th>Type</th>
              <th>Matricule</th>
              <th>Statut</th>
            </tr>
          </thead>
          <tbody>
            {agents.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted">
                  Aucun agent — créez le premier ci-dessous.
                </td>
              </tr>
            ) : (
              agents.map((a) => (
                <tr key={a.id}>
                  <td>{a.code}</td>
                  <td>{a.nom}</td>
                  <td>
                    {RH_AGENT_TYPE_LABELS[
                      a.type_agent as keyof typeof RH_AGENT_TYPE_LABELS
                    ] || a.type_agent}
                  </td>
                  <td>{a.matricule || "—"}</td>
                  <td>
                    {a.actif ? (
                      <span className="badge ok">Actif</span>
                    ) : (
                      <span className="badge warn">Inactif</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {canWrite ? (
          <form className="grid-form" onSubmit={creerAgent} style={{ marginTop: "0.75rem" }}>
            <label>
              Code
              <input name="code" required placeholder="AG001" />
            </label>
            <label>
              Nom complet
              <input name="nom" required placeholder="Nom Prénom" />
            </label>
            <label>
              Type
              <select name="typeAgent" defaultValue="agent">
                <option value="agent">Agent</option>
                <option value="fonctionnaire">Fonctionnaire</option>
              </select>
            </label>
            <label>
              Matricule
              <input name="matricule" placeholder="optionnel" />
            </label>
            <label>
              Téléphone
              <input name="telephone" placeholder="optionnel" />
            </label>
            <div className="actions">
              <button className="btn" type="submit">
                Ajouter l’agent
              </button>
            </div>
          </form>
        ) : (
          <p className="muted">
            Lecture seule — préparation réservée Ordonnateur / Validateur /
            Préparateur.
          </p>
        )}
      </div>

      <div className="panel">
        <h2>Préparation des paiements</h2>
        <form className="grid-form" method="get" style={{ marginBottom: "0.75rem" }}>
          <label>
            Période
            <input name="periode" defaultValue={periode} placeholder="AAAA-MM" />
          </label>
          <label>
            Statut
            <select name="statut" defaultValue={statut}>
              <option value="">Tous</option>
              {Object.entries(RH_STATUT_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <div className="actions">
            <button className="btn secondary" type="submit">
              Filtrer
            </button>
            <Link className="btn secondary" href="/rh">
              Réinitialiser
            </Link>
          </div>
        </form>

        <table className="table">
          <thead>
            <tr>
              {canWrite ? <th></th> : null}
              <th>Période</th>
              <th>Agent</th>
              <th>Type</th>
              <th>Libellé</th>
              <th>Montant</th>
              <th>Statut</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paiements.length === 0 ? (
              <tr>
                <td colSpan={canWrite ? 8 : 7} className="muted">
                  Aucun élément pour ces filtres.
                </td>
              </tr>
            ) : (
              paiements.map((p) => (
                <tr key={p.id}>
                  {canWrite ? (
                    <td>
                      <input
                        type="checkbox"
                        disabled={p.statut !== "valide" || !!p.ecriture_id}
                        checked={selected.includes(p.id)}
                        onChange={() => toggle(p.id)}
                      />
                    </td>
                  ) : null}
                  <td>{p.periode}</td>
                  <td>
                    {p.agent_code} — {p.agent_nom}
                  </td>
                  <td>
                    {RH_ELEMENT_TYPE_LABELS[
                      p.type_element as keyof typeof RH_ELEMENT_TYPE_LABELS
                    ] || p.type_element}
                  </td>
                  <td>{p.libelle}</td>
                  <td>{Number(p.montant).toLocaleString("fr-FR")}</td>
                  <td>
                    <span
                      className={`badge ${
                        p.statut === "paye"
                          ? "ok"
                          : p.statut === "annule"
                            ? "warn"
                            : ""
                      }`}
                    >
                      {RH_STATUT_LABELS[p.statut as RhStatut] || p.statut}
                    </span>
                    {p.ecriture_id ? (
                      <>
                        {" "}
                        <Link href={`/ecritures/${p.ecriture_id}`}>écriture</Link>
                      </>
                    ) : null}
                  </td>
                  <td>
                    {canWrite && p.statut === "prepare" ? (
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => changerStatut(p.id, "valide")}
                      >
                        Valider
                      </button>
                    ) : null}
                    {canWrite && p.statut === "valide" && !p.ecriture_id ? (
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => changerStatut(p.id, "paye")}
                      >
                        Marquer payé
                      </button>
                    ) : null}
                    {canWrite && (p.statut === "prepare" || p.statut === "valide") ? (
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => changerStatut(p.id, "annule")}
                      >
                        Annuler
                      </button>
                    ) : null}
                    {!canWrite ? <span className="muted">—</span> : null}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {canWrite ? (
          <>
            <h3 style={{ marginTop: "1rem" }}>Nouvel élément</h3>
            <form className="grid-form" onSubmit={creerPaiement}>
              <label>
                Agent
                <select name="agentId" required defaultValue="">
                  <option value="" disabled>
                    Choisir…
                  </option>
                  {actifs.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.nom}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Période
                <input name="periode" required defaultValue={currentPeriode()} placeholder="AAAA-MM" />
              </label>
              <label>
                Type
                <select name="typeElement" defaultValue="salaire">
                  <option value="salaire">Salaire</option>
                  <option value="prime">Prime</option>
                  <option value="autre">Autre</option>
                </select>
              </label>
              <label>
                Libellé
                <input name="libelle" required placeholder="Salaire novembre" />
              </label>
              <label>
                Montant
                <input name="montant" type="number" step="0.01" min="0.01" required />
              </label>
              <label>
                Date prévue
                <input name="datePrevue" type="date" />
              </label>
              <label>
                Notes
                <input name="notes" placeholder="optionnel" />
              </label>
              <div className="actions">
                <button className="btn" type="submit">
                  Préparer
                </button>
              </div>
            </form>

            <h3 style={{ marginTop: "1rem" }}>Comptabiliser la sélection (validés)</h3>
            <p className="muted">
              Crée une écriture OD équilibrée (charge ↔ règlement) et passe les
              lignes en « Payé ».
            </p>
            <form className="grid-form" onSubmit={comptabiliser}>
              <label>
                Compte de charge (débit)
                <select name="compteChargeId" required defaultValue="">
                  <option value="" disabled>
                    Choisir…
                  </option>
                  {charges.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.numero} — {c.libelle}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Compte de règlement (crédit)
                <select name="compteReglementId" required defaultValue="">
                  <option value="" disabled>
                    Choisir…
                  </option>
                  {reglements.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.numero} — {c.libelle}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Date d’écriture
                <input name="dateEcriture" type="date" required defaultValue={todayIso()} />
              </label>
              <div className="actions">
                <button className="btn" type="submit" disabled={!selected.length}>
                  Comptabiliser ({selected.length})
                </button>
              </div>
            </form>
          </>
        ) : null}
      </div>
    </>
  );
}
