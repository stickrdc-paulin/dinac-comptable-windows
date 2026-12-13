"use client";

import { FormEvent, useState } from "react";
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
  const [erreur, setErreur] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editLibelle, setEditLibelle] = useState("");

  async function creer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErreur("");
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/comptes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        numero: fd.get("numero"),
        libelle: fd.get("libelle"),
        classe: Number(fd.get("classe")),
        type_compte: fd.get("type_compte"),
        sens_solde: fd.get("sens_solde"),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Création impossible.");
      return;
    }
    e.currentTarget.reset();
    router.refresh();
  }

  async function sauverEdit(id: string) {
    setErreur("");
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
    setEditId(null);
    router.refresh();
  }

  async function supprimer(id: string) {
    if (!confirm("Supprimer ou désactiver ce compte ?")) return;
    const res = await fetch(`/api/comptes/${id}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Suppression impossible.");
      return;
    }
    router.refresh();
  }

  return (
    <>
      {canWrite ? (
        <form className="panel" onSubmit={creer}>
          <h2 style={{ marginTop: 0, fontSize: "1.05rem" }}>Nouveau compte</h2>
          <div className="grid-form">
            <label>
              Numéro
              <input name="numero" required placeholder="ex. 601100" />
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
          <button className="btn" type="submit">
            Ajouter
          </button>
        </form>
      ) : (
        <div className="panel muted">
          Lecture seule — création réservée Ordonnateur / Validateur.
        </div>
      )}

      {erreur ? <p className="error">{erreur}</p> : null}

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
            {initial.map((c) => (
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
