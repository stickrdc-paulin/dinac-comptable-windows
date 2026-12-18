"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type BudgetLigne = {
  id: string;
  code: string;
  libelle: string;
  compte_prefixe: string;
  montant_previsionnel: number;
  axe_projet_id: string | null;
  actif: boolean;
};

type AxeProjet = { id: string; code: string; libelle: string };

function money(n: number) {
  return Number(n || 0).toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function ParametresBudgetClient({
  lignes: initial,
  axesProjet,
  canWrite,
  exerciceCode,
}: {
  lignes: BudgetLigne[];
  axesProjet: AxeProjet[];
  canWrite: boolean;
  exerciceCode: string;
}) {
  const router = useRouter();
  const [lignes, setLignes] = useState(initial);
  const [editId, setEditId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [libelle, setLibelle] = useState("");
  const [prefixe, setPrefixe] = useState("");
  const [montant, setMontant] = useState("0");
  const [axeProjetId, setAxeProjetId] = useState("");
  const [msg, setMsg] = useState("");
  const [erreur, setErreur] = useState("");
  const [busy, setBusy] = useState(false);

  function resetForm() {
    setEditId(null);
    setCode("");
    setLibelle("");
    setPrefixe("");
    setMontant("0");
    setAxeProjetId("");
  }

  function charger(l: BudgetLigne) {
    setEditId(l.id);
    setCode(l.code);
    setLibelle(l.libelle);
    setPrefixe(l.compte_prefixe);
    setMontant(String(l.montant_previsionnel));
    setAxeProjetId(l.axe_projet_id || "");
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
      const res = await fetch("/api/budget", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsert",
          id: editId || undefined,
          code,
          libelle,
          comptePrefixe: prefixe,
          montantPrevisionnel: Number(montant),
          axeProjetId: axeProjetId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErreur(data.erreur || "Échec enregistrement.");
        return;
      }
      if (Array.isArray(data.lignes)) setLignes(data.lignes);
      setMsg(editId ? "Ligne mise à jour." : "Ligne créée.");
      resetForm();
      router.refresh();
    } catch {
      setErreur("Erreur réseau.");
    } finally {
      setBusy(false);
    }
  }

  async function supprimer(id: string) {
    if (!canWrite || busy) return;
    if (!confirm("Supprimer cette ligne budgétaire ?")) return;
    setBusy(true);
    setErreur("");
    try {
      const res = await fetch("/api/budget", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErreur(data.erreur || "Échec suppression.");
        return;
      }
      setLignes((prev) => prev.filter((l) => l.id !== id));
      if (editId === id) resetForm();
      setMsg("Ligne supprimée.");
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
        <h2>Comment saisir le budget</h2>
        <ol className="page-sub" style={{ margin: 0, paddingLeft: "1.25rem" }}>
          <li>
            Pour chaque ligne, indiquer un <strong>code</strong> court, un{" "}
            <strong>libellé</strong> dirigeant, le{" "}
            <strong>préfixe de compte</strong> SYCEBNL (ex. 601 pour Achats,
            641 pour salaires, 701 pour subventions).
          </li>
          <li>
            Saisir le <strong>montant prévisionnel</strong> en CDF (contrevaleur
            pour la période / exercice).
          </li>
          <li>
            Optionnel : rattacher la ligne à un <strong>axe projet</strong>.
          </li>
          <li>
            Consulter le réalisé et les écarts dans{" "}
            <Link href="/etats?type=execution-budgetaire">
              Consultation → États → Exécution budgétaire
            </Link>
            .
          </li>
        </ol>
      </div>

      {canWrite ? (
        <form className="panel" onSubmit={soumettre}>
          <h2>{editId ? "Modifier la ligne" : "Nouvelle ligne budgétaire"}</h2>
          <div className="grid-form">
            <label>
              Code
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                maxLength={20}
                placeholder="ACH"
              />
            </label>
            <label>
              Libellé
              <input
                value={libelle}
                onChange={(e) => setLibelle(e.target.value)}
                required
                placeholder="Achats et fournitures"
              />
            </label>
            <label>
              Préfixe compte
              <input
                value={prefixe}
                onChange={(e) => setPrefixe(e.target.value)}
                required
                placeholder="601"
              />
            </label>
            <label>
              Montant prévisionnel (CDF)
              <input
                type="number"
                min={0}
                step="0.01"
                value={montant}
                onChange={(e) => setMontant(e.target.value)}
                required
              />
            </label>
            <label>
              Projet (optionnel)
              {axesProjet.length > 0 ? (
                <select
                  value={axeProjetId}
                  onChange={(e) => setAxeProjetId(e.target.value)}
                >
                  <option value="">—</option>
                  {axesProjet.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.libelle}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="page-sub">
                  Aucun projet actif — créez-en un dans{" "}
                  <Link href="/parametres-projets">Paramètres → Projets</Link>.
                </span>
              )}
            </label>
          </div>
          <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem" }}>
            <button className="btn" type="submit" disabled={busy}>
              {busy ? "Enregistrement…" : editId ? "Mettre à jour" : "Enregistrer"}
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
            Lecture seule — seul l’ordonnateur ou le validateur peut modifier le
            budget{exerciceCode ? ` (${exerciceCode})` : ""}.
          </p>
        </div>
      )}

      <div className="panel">
        <h2>Lignes de l’exercice</h2>
        <table className="table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Libellé</th>
              <th>Préfixe</th>
              <th className="num">Prévisionnel</th>
              <th>Actif</th>
              {canWrite ? <th></th> : null}
            </tr>
          </thead>
          <tbody>
            {lignes.map((l) => (
              <tr key={l.id}>
                <td>{l.code}</td>
                <td>{l.libelle}</td>
                <td>{l.compte_prefixe}</td>
                <td className="num">{money(l.montant_previsionnel)}</td>
                <td>{l.actif ? "oui" : "non"}</td>
                {canWrite ? (
                  <td>
                    <button
                      className="btn secondary"
                      type="button"
                      onClick={() => charger(l)}
                      disabled={busy}
                    >
                      Modifier
                    </button>{" "}
                    <button
                      className="btn secondary"
                      type="button"
                      onClick={() => supprimer(l.id)}
                      disabled={busy}
                    >
                      Supprimer
                    </button>
                  </td>
                ) : null}
              </tr>
            ))}
            {lignes.length === 0 ? (
              <tr>
                <td colSpan={canWrite ? 6 : 5} className="muted">
                  Aucune ligne — le seed se crée à l’ouverture de la page États.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
