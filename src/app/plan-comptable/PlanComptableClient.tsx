"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { beginSubmit, endSubmit } from "@/lib/submit-guard";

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
  devise?: string;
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
  const [libelleDraft, setLibelleDraft] = useState("");
  const [classeDraft, setClasseDraft] = useState("6");
  const [typeDraft, setTypeDraft] = useState("charge");
  const [sensDraft, setSensDraft] = useState("debiteur");
  const [deviseDraft, setDeviseDraft] = useState("CDF");
  const [erreur, setErreur] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);
  const submitLock = useRef(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editLibelle, setEditLibelle] = useState("");
  const [editBusy, setEditBusy] = useState(false);
  const editLock = useRef(false);
  const [delBusyId, setDelBusyId] = useState<string | null>(null);
  const delLock = useRef(false);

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

  function viderFormulaire() {
    setNumeroDraft("");
    setLibelleDraft("");
    setClasseDraft("6");
    setTypeDraft("charge");
    setSensDraft("debiteur");
    setDeviseDraft("CDF");
  }

  const doublon = findDoublon(numeroDraft);
  const alerteDoublon = doublon
    ? `Numéro de compte déjà utilisé${
        doublon.libelle ? ` — ${doublon.libelle}` : ""
      }.`
    : "";

  async function creer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!beginSubmit(submitLock)) return;
    setErreur("");
    setOk("");
    const payload = {
      numero: numeroDraft.trim(),
      libelle: libelleDraft.trim(),
      classe: Number(classeDraft),
      type_compte: typeDraft,
      sens_solde: sensDraft,
      devise: deviseDraft,
    };
    if (!payload.numero || !payload.libelle) {
      setErreur("Numéro et libellé sont obligatoires.");
      endSubmit(submitLock);
      return;
    }
    const existant = findDoublon(payload.numero);
    if (existant) {
      setErreur(
        `Numéro de compte déjà utilisé${
          existant.libelle ? ` — ${existant.libelle}` : ""
        }.`
      );
      endSubmit(submitLock);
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
      viderFormulaire();
      setOk(
        `Compte ${payload.numero} « ${payload.libelle} » ajouté avec succès.`
      );
      router.refresh();
    } catch (err) {
      setErreur(
        err instanceof Error ? err.message : "Création impossible (réseau)."
      );
    } finally {
      endSubmit(submitLock, setBusy);
    }
  }

  async function sauverEdit(id: string) {
    if (!beginSubmit(editLock)) return;
    setErreur("");
    setOk("");
    setEditBusy(true);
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
    } finally {
      endSubmit(editLock, setEditBusy);
    }
  }

  async function supprimer(id: string) {
    if (delLock.current) return;
    if (!confirm("Supprimer ou désactiver ce compte ?")) return;
    if (!beginSubmit(delLock)) return;
    setErreur("");
    setOk("");
    setDelBusyId(id);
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
    } finally {
      delLock.current = false;
      setDelBusyId(null);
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
              <input
                name="libelle"
                required
                value={libelleDraft}
                onChange={(e) => {
                  setLibelleDraft(e.target.value);
                  setOk("");
                }}
              />
            </label>
            <label>
              Classe
              <select
                name="classe"
                value={classeDraft}
                onChange={(e) => setClasseDraft(e.target.value)}
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Type
              <select
                name="type_compte"
                value={typeDraft}
                onChange={(e) => setTypeDraft(e.target.value)}
              >
                <option value="actif">Actif</option>
                <option value="passif">Passif</option>
                <option value="charge">Charge</option>
                <option value="produit">Produit</option>
                <option value="hors_bilan">Hors bilan</option>
              </select>
            </label>
            <label>
              Sens solde
              <select
                name="sens_solde"
                value={sensDraft}
                onChange={(e) => setSensDraft(e.target.value)}
              >
                <option value="debiteur">Débiteur</option>
                <option value="crediteur">Créditeur</option>
              </select>
            </label>
            <label>
              Devise
              <select
                name="devise"
                value={deviseDraft}
                onChange={(e) => setDeviseDraft(e.target.value)}
              >
                <option value="CDF">CDF</option>
                <option value="USD">USD</option>
              </select>
            </label>
          </div>
          {alerteDoublon ? <p className="error">{alerteDoublon}</p> : null}
          {ok ? <p className="okmsg">{ok}</p> : null}
          {erreur ? <p className="error">{erreur}</p> : null}
          <button
            className="btn"
            type="submit"
            disabled={
              busy ||
              !!doublon ||
              !numeroDraft.trim() ||
              !libelleDraft.trim()
            }
          >
            {busy ? "Ajout…" : "Ajouter"}
          </button>
        </form>
      ) : (
        <div className="panel muted">
          Lecture seule — création réservée Ordonnateur / Validateur.
        </div>
      )}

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
              <th>Devise</th>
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
                <td>{c.devise || "CDF"}</td>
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
                            disabled={editBusy}
                            onClick={() => sauverEdit(c.id)}
                          >
                            {editBusy ? "Enregistrement…" : "Enregistrer"}
                          </button>
                          <button
                            type="button"
                            className="btn secondary"
                            disabled={editBusy}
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
                            disabled={delBusyId === c.id}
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
                            disabled={delBusyId === c.id}
                            onClick={() => supprimer(c.id)}
                          >
                            {delBusyId === c.id ? "Suppression…" : "Supprimer"}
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
