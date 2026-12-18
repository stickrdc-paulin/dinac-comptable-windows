"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AXE_PROJET_SEED_CODE } from "@/lib/axes-constants";

type AxeProjet = {
  id: string;
  code: string;
  libelle: string;
  type_axe: string;
  actif: boolean;
};

export function ParametresProjetsClient({
  axes: initial,
  canWrite,
}: {
  axes: AxeProjet[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [axes, setAxes] = useState(initial);
  const [editId, setEditId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [libelle, setLibelle] = useState("");
  const [actif, setActif] = useState(true);
  const [msg, setMsg] = useState("");
  const [erreur, setErreur] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setAxes(initial);
  }, [initial]);

  const editSeed =
    editId != null &&
    axes.some((a) => a.id === editId && a.code === AXE_PROJET_SEED_CODE);

  function resetForm() {
    setEditId(null);
    setCode("");
    setLibelle("");
    setActif(true);
  }

  function charger(a: AxeProjet) {
    setEditId(a.id);
    setCode(a.code);
    setLibelle(a.libelle);
    setActif(a.actif);
    setMsg("");
    setErreur("");
  }

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    if (!canWrite || busy) return;
    setBusy(true);
    setMsg("");
    setErreur("");
    try {
      const res = await fetch("/api/axes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsert",
          id: editId || undefined,
          code,
          libelle,
          actif,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Échec enregistrement.");
        return;
      }
      if (Array.isArray(data.axes)) setAxes(data.axes);
      setMsg(editId ? "Projet mis à jour." : "Projet créé.");
      resetForm();
      router.refresh();
    } catch {
      setErreur("Erreur réseau.");
    } finally {
      setBusy(false);
    }
  }

  async function desactiverOuSupprimer(a: AxeProjet) {
    if (!canWrite || busy) return;
    const estSeed = a.code === AXE_PROJET_SEED_CODE;
    const ok = confirm(
      estSeed
        ? `Désactiver ${a.code} ? Le code seed est conservé (réactivable).`
        : `Retirer ${a.code} — ${a.libelle} ? S’il est déjà utilisé, il sera seulement désactivé.`
    );
    if (!ok) return;
    setBusy(true);
    setErreur("");
    try {
      const res = await fetch("/api/axes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id: a.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Échec.");
        return;
      }
      if (Array.isArray(data.axes)) setAxes(data.axes);
      if (editId === a.id) resetForm();
      setMsg(
        data.mode === "desactive"
          ? "Projet désactivé (conservé pour l’historique)."
          : "Projet supprimé."
      );
      router.refresh();
    } catch {
      setErreur("Erreur réseau.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="panel">
        <h2>À quoi servent les projets</h2>
        <ol className="page-sub" style={{ margin: 0, paddingLeft: "1.25rem" }}>
          <li>
            Chaque projet apparaît dans les listes de{" "}
            <Link href="/ecritures">saisie d’écritures</Link>, du{" "}
            <Link href="/parametres-budget">budget prévisionnel</Link> et des{" "}
            <Link href="/etats">états financiers</Link>.
          </li>
          <li>
            Seuls les projets <strong>actifs</strong> sont proposés à la saisie
            et dans les filtres.
          </li>
          <li>
            Le projet <strong>{AXE_PROJET_SEED_CODE}</strong> (DINAC) est
            protégé : libellé et statut modifiables, code fixe.
          </li>
        </ol>
      </div>

      {canWrite ? (
        <form className="panel" onSubmit={soumettre}>
          <h2>{editId ? "Modifier le projet" : "Nouveau projet"}</h2>
          <div className="grid-form">
            <label>
              Code
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                maxLength={40}
                placeholder="PRJ-EXEMPLE"
                disabled={editSeed}
                title={
                  editSeed
                    ? "Code seed PRJ-DN03 non modifiable"
                    : "Code unique du projet"
                }
              />
            </label>
            <label>
              Libellé
              <input
                value={libelle}
                onChange={(e) => setLibelle(e.target.value)}
                required
                maxLength={200}
                placeholder="Nom du projet"
              />
            </label>
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                marginTop: "1.5rem",
              }}
            >
              <input
                type="checkbox"
                checked={actif}
                onChange={(e) => setActif(e.target.checked)}
              />
              Actif (visible dans les listes)
            </label>
          </div>
          <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem" }}>
            <button className="btn" type="submit" disabled={busy}>
              {busy
                ? "Enregistrement…"
                : editId
                  ? "Mettre à jour"
                  : "Enregistrer"}
            </button>
            {editId ? (
              <button
                className="btn secondary"
                type="button"
                onClick={resetForm}
                disabled={busy}
              >
                Annuler
              </button>
            ) : null}
          </div>
          {msg ? <p style={{ color: "#1f5c3a" }}>{msg}</p> : null}
          {erreur ? <p style={{ color: "#8b2e2e" }}>{erreur}</p> : null}
        </form>
      ) : (
        <div className="panel">
          <p className="page-sub">
            Lecture seule — seul l’ordonnateur ou le validateur peut créer ou
            modifier les projets.
          </p>
          {msg ? <p style={{ color: "#1f5c3a" }}>{msg}</p> : null}
          {erreur ? <p style={{ color: "#8b2e2e" }}>{erreur}</p> : null}
        </div>
      )}

      <div className="panel">
        <h2>Projets enregistrés</h2>
        <table className="table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Libellé</th>
              <th>Actif</th>
              {canWrite ? <th></th> : null}
            </tr>
          </thead>
          <tbody>
            {axes.map((a) => (
              <tr key={a.id}>
                <td>
                  {a.code}
                  {a.code === AXE_PROJET_SEED_CODE ? (
                    <span className="muted"> · seed</span>
                  ) : null}
                </td>
                <td>{a.libelle}</td>
                <td>{a.actif ? "oui" : "non"}</td>
                {canWrite ? (
                  <td>
                    <button
                      className="btn secondary"
                      type="button"
                      onClick={() => charger(a)}
                      disabled={busy}
                    >
                      Modifier
                    </button>{" "}
                    <button
                      className="btn secondary"
                      type="button"
                      onClick={() => desactiverOuSupprimer(a)}
                      disabled={busy}
                    >
                      {a.code === AXE_PROJET_SEED_CODE || !a.actif
                        ? "Désactiver"
                        : "Retirer"}
                    </button>
                  </td>
                ) : null}
              </tr>
            ))}
            {axes.length === 0 ? (
              <tr>
                <td colSpan={canWrite ? 4 : 3} className="muted">
                  Aucun projet — créez-en un ou laissez le seed PRJ-DN03 se
                  créer au démarrage.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
