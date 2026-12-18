"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { beginSubmit, endSubmit } from "@/lib/submit-guard";
import { libelleDeviseCompte } from "@/lib/compte-hierarchie";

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
  devise?: string | null;
  parent_id?: string | null;
};

type EditDraft = {
  numero: string;
  libelle: string;
  classe: string;
  type_compte: string;
  sens_solde: string;
  devise: string;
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
  const [modeDraft, setModeDraft] = useState<"simple" | "treso_multi">(
    "simple"
  );
  const [deviseDraft, setDeviseDraft] = useState("CDF");
  const [erreur, setErreur] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);
  const submitLock = useRef(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const editLock = useRef(false);
  const [delBusyId, setDelBusyId] = useState<string | null>(null);
  const delLock = useRef(false);

  useEffect(() => {
    setComptes(initial);
  }, [initial]);

  const comptesAffiches = useMemo(() => {
    const byParent = new Map<string, Compte[]>();
    for (const c of comptes) {
      if (c.parent_id) {
        const list = byParent.get(c.parent_id) || [];
        list.push(c);
        byParent.set(c.parent_id, list);
      }
    }
    const roots = comptes
      .filter((c) => !c.parent_id)
      .sort((a, b) => a.numero.localeCompare(b.numero, "fr"));
    const out: { compte: Compte; niveau: number }[] = [];
    for (const r of roots) {
      out.push({ compte: r, niveau: 0 });
      const kids = (byParent.get(r.id) || []).sort((a, b) =>
        a.numero.localeCompare(b.numero, "fr")
      );
      for (const k of kids) out.push({ compte: k, niveau: 1 });
    }
    // Orphelins (parent manquant)
    for (const c of comptes) {
      if (c.parent_id && !comptes.some((p) => p.id === c.parent_id)) {
        out.push({ compte: c, niveau: 0 });
      }
    }
    return out;
  }, [comptes]);

  function findDoublon(numero: string, exceptId?: string | null) {
    const n = numero.trim();
    if (!n) return null;
    return (
      comptes.find(
        (c) =>
          c.id !== exceptId &&
          c.numero.trim().toLowerCase() === n.toLowerCase()
      ) || null
    );
  }

  function viderFormulaire() {
    setNumeroDraft("");
    setLibelleDraft("");
    setClasseDraft("6");
    setTypeDraft("charge");
    setSensDraft("debiteur");
    setModeDraft("simple");
    setDeviseDraft("CDF");
  }

  function ouvrirEdit(c: Compte) {
    setEditId(c.id);
    setEditDraft({
      numero: c.numero,
      libelle: c.libelle,
      classe: String(c.classe),
      type_compte: c.type_compte,
      sens_solde: c.sens_solde,
      devise:
        c.devise == null || c.devise === ""
          ? "MULTI"
          : c.devise === "USD"
            ? "USD"
            : "CDF",
    });
    setErreur("");
    setOk("");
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
    const payload: Record<string, unknown> = {
      numero: numeroDraft.trim(),
      libelle: libelleDraft.trim(),
      classe: Number(classeDraft),
      type_compte: typeDraft,
      sens_solde: sensDraft,
    };
    if (modeDraft === "treso_multi") {
      payload.mode = "treso_multi";
      payload.devise = null;
      payload.classe = 5;
    } else {
      payload.devise = deviseDraft;
    }
    if (!payload.numero || !payload.libelle) {
      setErreur("Numéro et libellé sont obligatoires.");
      endSubmit(submitLock);
      return;
    }
    const existant = findDoublon(String(payload.numero));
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
      const devisesLabel =
        modeDraft === "treso_multi" ? "CDF + USD" : deviseDraft;
      setOk(
        `Compte ${payload.numero} « ${payload.libelle} » ajouté (${devisesLabel}).`
      );
      viderFormulaire();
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
    if (!editDraft || !beginSubmit(editLock)) return;
    setErreur("");
    setOk("");
    const payload = {
      numero: editDraft.numero.trim(),
      libelle: editDraft.libelle.trim(),
      classe: Number(editDraft.classe),
      type_compte: editDraft.type_compte,
      sens_solde: editDraft.sens_solde,
      devise: editDraft.devise === "MULTI" ? null : editDraft.devise,
      actif: true,
    };
    if (!payload.numero || !payload.libelle) {
      setErreur("Numéro et libellé sont obligatoires.");
      endSubmit(editLock);
      return;
    }
    const existant = findDoublon(payload.numero, id);
    if (existant) {
      setErreur(
        `Numéro de compte déjà utilisé${
          existant.libelle ? ` — ${existant.libelle}` : ""
        }.`
      );
      endSubmit(editLock);
      return;
    }
    setEditBusy(true);
    try {
      const res = await fetch(`/api/comptes/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Modification impossible.");
        return;
      }
      const compte = data.compte as Compte | undefined;
      setComptes((prev) =>
        prev
          .map((c) => (c.id === id ? { ...c, ...(compte || payload) } : c))
          .sort((a, b) => a.numero.localeCompare(b.numero, "fr"))
      );
      setEditId(null);
      setEditDraft(null);
      setOk(
        `Compte ${payload.numero} enregistré (${libelleDeviseCompte(payload.devise)}).`
      );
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
          <p className="muted" style={{ marginTop: 0 }}>
            Trésorerie Stick : un numéro (caisse / banque / mobile money) =
            deux soldes devises (CDF + USD). Pas de sous-comptes séparés.
          </p>
          <div className="grid-form">
            <label>
              Structure
              <select
                value={modeDraft}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === "treso_multi") {
                    setModeDraft("treso_multi");
                    setClasseDraft("5");
                    setTypeDraft("actif");
                    setSensDraft("debiteur");
                  } else {
                    setModeDraft("simple");
                  }
                }}
              >
                <option value="simple">Compte simple (une devise)</option>
                <option value="treso_multi">
                  Trésorerie bi-devises (1 numéro → 2 soldes CDF + USD)
                </option>
              </select>
            </label>
            <label>
              Numéro
              <input
                name="numero"
                required
                placeholder="ex. 521000"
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
            {modeDraft === "simple" ? (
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
            ) : (
              <label>
                Soldes
                <input
                  readOnly
                  value="CDF + USD sur ce numéro (pas de sous-compte)"
                />
              </label>
            )}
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
            {busy
              ? "Ajout…"
              : modeDraft === "treso_multi"
                ? "Créer trésorerie bi-devises"
                : "Ajouter"}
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
            {comptesAffiches.map(({ compte: c, niveau }) => (
              <tr key={c.id}>
                {editId === c.id && editDraft ? (
                  <>
                    <td>
                      <input
                        value={editDraft.numero}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, numero: e.target.value })
                        }
                        aria-label="Numéro du compte"
                      />
                    </td>
                    <td>
                      <input
                        value={editDraft.libelle}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            libelle: e.target.value,
                          })
                        }
                        aria-label="Libellé du compte"
                      />
                    </td>
                    <td>
                      <select
                        value={editDraft.classe}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            classe: e.target.value,
                          })
                        }
                        aria-label="Classe"
                      >
                        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        value={editDraft.type_compte}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            type_compte: e.target.value,
                          })
                        }
                        aria-label="Type"
                      >
                        <option value="actif">Actif</option>
                        <option value="passif">Passif</option>
                        <option value="charge">Charge</option>
                        <option value="produit">Produit</option>
                        <option value="hors_bilan">Hors bilan</option>
                      </select>
                    </td>
                    <td>{c.referentiel || "SYCEBNL"}</td>
                    <td>
                      <select
                        value={editDraft.sens_solde}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            sens_solde: e.target.value,
                          })
                        }
                        aria-label="Sens solde"
                      >
                        <option value="debiteur">Débiteur</option>
                        <option value="crediteur">Créditeur</option>
                      </select>
                    </td>
                    <td>
                      <select
                        value={editDraft.devise}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            devise: e.target.value,
                          })
                        }
                        aria-label="Devise"
                        disabled={
                          c.devise == null && c.autorise_saisie === false
                        }
                      >
                        <option value="CDF">CDF</option>
                        <option value="USD">USD</option>
                        <option value="MULTI">MULTI (parent)</option>
                      </select>
                    </td>
                    <td>{c.autorise_saisie === false ? "Non" : "Oui"}</td>
                    <td>{c.actif ? "Oui" : "Non"}</td>
                    <td>
                      <div className="actions">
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
                          onClick={() => {
                            setEditId(null);
                            setEditDraft(null);
                          }}
                        >
                          Annuler
                        </button>
                      </div>
                    </td>
                  </>
                ) : (
                  <>
                    <td
                      style={
                        niveau > 0
                          ? { paddingLeft: `${1 + niveau * 1.25}rem` }
                          : undefined
                      }
                    >
                      {niveau > 0 ? "↳ " : ""}
                      {c.numero}
                    </td>
                    <td>{c.libelle}</td>
                    <td>{c.classe}</td>
                    <td>{c.type_compte}</td>
                    <td>{c.referentiel || "SYCEBNL"}</td>
                    <td>{c.sens_solde}</td>
                    <td>{libelleDeviseCompte(c.devise)}</td>
                    <td>{c.autorise_saisie === false ? "Non" : "Oui"}</td>
                    <td>{c.actif ? "Oui" : "Non"}</td>
                    {canWrite ? (
                      <td>
                        <div className="actions">
                          <button
                            type="button"
                            className="btn secondary"
                            disabled={delBusyId === c.id}
                            onClick={() => ouvrirEdit(c)}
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
                        </div>
                      </td>
                    ) : null}
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
