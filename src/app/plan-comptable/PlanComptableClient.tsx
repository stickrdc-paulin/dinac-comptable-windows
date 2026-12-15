"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Compte = {
  id: string;
  numero: string;
  libelle: string;
  classe: number;
  type_compte: string;
  sens_solde: string;
  actif: boolean;
  referentiel?: string;
  autorise_saisie?: boolean;
};

export function PlanComptableClient({
  initial,
  canWrite,
}: {
  initial: Compte[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [comptes, setComptes] = useState<Compte[]>(initial);
  const [numeroDraft, setNumeroDraft] = useState("");
  const [erreur, setErreur] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editLibelle, setEditLibelle] = useState("");

  useEffect(() => {
    setComptes(initial);
  }, [initial]);

  function findDoublon(numero: string) {
    const n = numero.trim();
    if (!n) return null;
    return (
      comptes.find((c) => c.numero.trim().toLowerCase() === n.toLowerCase()) ||
      null
    );
  }

  const doublon = findDoublon(numeroDraft);
  const alerteDoublon = doublon
    ? `Numéro de compte déjà utilisé${
        doublon.libelle ? ` — ${doublon.libelle}` : ""
      }.`
    : "";

  async function creer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setErreur("");
    setOk("");
    const fd = new FormData(form);
    const payload = {
      numero: String(fd.get("numero") || "").trim(),
      libelle: String(fd.get("libelle") || "").trim(),
      classe: Number(fd.get("classe")),
      type_compte: String(fd.get("type_compte") || ""),
      sens_solde: String(fd.get("sens_solde") || ""),
    };
    const existant = findDoublon(payload.numero);
    if (existant) {
      setErreur(
        `Numéro de compte déjà utilisé${
          existant.libelle ? ` — ${existant.libelle}` : ""
        }.`
      );
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/comptes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Création impossible.");
        return;
      }
      const compte = data.compte as Compte | undefined;
      if (compte?.id) {
        setComptes((prev) =>
          [...prev.filter((c) => c.id !== compte.id), compte].sort((a, b) =>
            a.numero.localeCompare(b.numero, "fr")
          )
        );
      }
      form.reset();
      setNumeroDraft("");
      setOk(`Compte ${payload.numero} ajouté.`);
      router.refresh();
    } catch (err) {
      setErreur(
        err instanceof Error ? err.message : "Création impossible (réseau)."
      );
    } finally {
      setBusy(false);
    }
  }

  async function sauverEdit(id: string) {
    setErreur("");
    setOk("");
    try {
      const res = await fetch(`/api/comptes/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ libelle: editLibelle, actif: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Modification impossible.");
        return;
      }
      setComptes((prev) =>
        prev.map((c) => (c.id === id ? { ...c, libelle: editLibelle } : c))
      );
      setEditId(null);
      setOk("Libellé enregistré.");
      router.refresh();
    } catch (err) {
      setErreur(
        err instanceof Error ? err.message : "Modification impossible (réseau)."
      );
    }
  }

  async function supprimer(id: string) {
    if (!confirm("Supprimer ou désactiver ce compte ?")) return;
    setErreur("");
    setOk("");
    try {
      const res = await fetch(`/api/comptes/${id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Suppression impossible.");
        return;
      }
      setComptes((prev) =>
        prev.map((c) => (c.id === id ? { ...c, actif: false } : c))
      );
      setOk("Compte désactivé.");
      router.refresh();
    } catch (err) {
      setErreur(
        err instanceof Error ? err.message : "Suppression impossible (réseau)."
      );
    }
  }

  return (
    <>
      {canWrite ? (
        <form className="panel" onSubmit={creer}>
          <h2 style={{ marginTop: 0, fontSize: "1.05rem" }}>Nouveau compte</h2>
          <div className="grid-form">
            <label>
              Numéro
              <input
                name="numero"
                required
                placeholder="ex. 601100"
                value={numeroDraft}
                aria-invalid={!!doublon}
                onChange={(e) => {
                  setNumeroDraft(e.target.value);
                  setErreur("");
                  setOk("");
                }}
              />
            </label>
            <label>
              Libellé
              <input name="libelle" required />
            </label>
            <label>
              Classe
              <select name="classe" defaultValue="6">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Type
              <select name="type_compte" defaultValue="charge">
                <option value="actif">Actif</option>
                <option value="passif">Passif</option>
                <option value="charge">Charge</option>
                <option value="produit">Produit</option>
                <option value="hors_bilan">Hors bilan</option>
              </select>
            </label>
            <label>
              Sens solde
              <select name="sens_solde" defaultValue="debiteur">
                <option value="debiteur">Débiteur</option>
                <option value="crediteur">Créditeur</option>
              </select>
            </label>
          </div>
          {alerteDoublon ? <p className="error">{alerteDoublon}</p> : null}
          <button
            className="btn"
            type="submit"
            disabled={busy || !!doublon || !numeroDraft.trim()}
          >
            {busy ? "Ajout…" : "Ajouter"}
          </button>
        </form>
      ) : (
        <div className="panel muted">
          Lecture seule — création réservée Ordonnateur / Validateur.
        </div>
      )}

      {erreur ? <p className="error">{erreur}</p> : null}
      {ok ? <p className="okmsg">{ok}</p> : null}

      <div className="panel">
        <table className="table">
          <thead>
            <tr>
              <th>Numéro</th>
              <th>Libellé</th>
              <th>Classe</th>
              <th>Type</th>
              <th>Réf.</th>
              <th>Sens</th>
              <th>Saisie</th>
              <th>Actif</th>
              {canWrite ? <th>Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {comptes.map((c) => (
              <tr key={c.id}>
                <td>{c.numero}</td>
                <td>
                  {editId === c.id ? (
                    <input
                      value={editLibelle}
                      onChange={(e) => setEditLibelle(e.target.value)}
                    />
                  ) : (
                    c.libelle
                  )}
                </td>
                <td>{c.classe}</td>
                <td>{c.type_compte}</td>
                <td>{c.referentiel || "SYCEBNL"}</td>
                <td>{c.sens_solde}</td>
                <td>{c.autorise_saisie === false ? "Non" : "Oui"}</td>
                <td>{c.actif ? "Oui" : "Non"}</td>
                {canWrite ? (
                  <td>
                    <div className="actions">
                      {editId === c.id ? (
                        <>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => sauverEdit(c.id)}
                          >
                            Enregistrer
                          </button>
                          <button
                            type="button"
                            className="btn secondary"
                            onClick={() => setEditId(null)}
                          >
                            Annuler
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="btn secondary"
                            onClick={() => {
                              setEditId(c.id);
                              setEditLibelle(c.libelle);
                            }}
                          >
                            Modifier
                          </button>
                          <button
                            type="button"
                            className="btn danger"
                            onClick={() => supprimer(c.id)}
                          >
                            Supprimer
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
