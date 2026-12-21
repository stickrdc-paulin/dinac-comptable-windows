"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import { BoutonCsv } from "@/components/BoutonCsv";

type BudgetLigne = {
  id: string;
  code: string;
  libelle: string;
  compte_prefixe: string;
  montant_previsionnel: number;
  axe_projet_id: string | null;
  axe_fonds_id: string | null;
  axe_bailleur_id: string | null;
  actif: boolean;
  axe_code?: string | null;
  axe_libelle?: string | null;
  axe_type?: string | null;
};

type AxeOption = {
  id: string;
  code: string;
  libelle: string;
  type_axe: "projet" | "fonds" | "bailleur";
};

function money(n: number) {
  return Number(n || 0).toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function axeValue(l: BudgetLigne) {
  return l.axe_projet_id || l.axe_fonds_id || l.axe_bailleur_id || "";
}

function axeTypeOf(l: BudgetLigne): string {
  if (l.axe_type) return l.axe_type;
  if (l.axe_projet_id) return "projet";
  if (l.axe_fonds_id) return "fonds";
  if (l.axe_bailleur_id) return "bailleur";
  return "";
}

export function ParametresBudgetClient({
  lignes: initial,
  axes,
  canWrite,
  exerciceCode,
}: {
  lignes: BudgetLigne[];
  axes: AxeOption[];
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
  const [axeId, setAxeId] = useState("");
  const [msg, setMsg] = useState("");
  const [erreur, setErreur] = useState("");
  const [busy, setBusy] = useState(false);
  const [recherche, setRecherche] = useState("");
  const lignesFiltrees = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return lignes;
    return lignes.filter((l) =>
      [l.code, l.libelle, l.compte_prefixe, l.axe_code || "", l.actif ? "oui" : "non"]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [lignes, recherche]);
  const triBudget = useTriTableau(
    lignesFiltrees,
    (l, cle) => {
      switch (cle) {
        case "code":
          return l.code;
        case "libelle":
          return l.libelle;
        case "prefixe":
          return l.compte_prefixe;
        case "projet":
          return l.axe_code || "";
        case "previsionnel":
          return Number(l.montant_previsionnel || 0);
        case "actif":
          return l.actif;
        default:
          return "";
      }
    },
    { previsionnel: "nombre" }
  );

  useEffect(() => {
    setLignes(initial);
  }, [initial]);

  const projets = axes.filter((a) => a.type_axe === "projet");
  const fonds = axes.filter((a) => a.type_axe === "fonds");
  const bailleurs = axes.filter((a) => a.type_axe === "bailleur");

  function resetForm() {
    setEditId(null);
    setCode("");
    setLibelle("");
    setPrefixe("");
    setMontant("0");
    setAxeId("");
  }

  function charger(l: BudgetLigne) {
    setEditId(l.id);
    setCode(l.code);
    setLibelle(l.libelle);
    setPrefixe(l.compte_prefixe);
    setMontant(String(l.montant_previsionnel));
    setAxeId(axeValue(l));
    setMsg("");
    setErreur("");
  }

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    if (!canWrite || busy) return;
    if (!axeId) {
      setErreur("Choisissez un projet ou un financement (fonds / bailleur).");
      return;
    }
    const selected = axes.find((a) => a.id === axeId);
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
          axeFinancementId: axeId,
          axeType: selected?.type_axe || null,
          exercice: exerciceCode,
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
        body: JSON.stringify({ action: "delete", id, exercice: exerciceCode }),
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
            <strong>Obligatoire</strong> : rattacher la ligne à un{" "}
            <strong>projet</strong> ou un <strong>financement</strong> (fonds /
            bailleur). Les soldes fonds reçus (décaissés / utilisés /
            disponibles, CDF) se calculent ensuite par projet dans{" "}
            <Link href="/parametres-projets">Paramètres → Projets</Link> — le
            budget ne compte pas comme fonds reçus.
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
              Projet ou financement
              {axes.length > 0 ? (
                <select
                  value={axeId}
                  onChange={(e) => setAxeId(e.target.value)}
                  required
                >
                  <option value="">— Choisir —</option>
                  {projets.length > 0 ? (
                    <optgroup label="Projets">
                      {projets.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code} — {a.libelle}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                  {fonds.length > 0 ? (
                    <optgroup label="Fonds (financement)">
                      {fonds.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code} — {a.libelle}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                  {bailleurs.length > 0 ? (
                    <optgroup label="Bailleurs (financement)">
                      {bailleurs.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code} — {a.libelle}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                </select>
              ) : (
                <span className="page-sub">
                  Aucun axe actif — créez un projet dans{" "}
                  <Link href="/parametres-projets">Paramètres → Projets</Link>.
                </span>
              )}
            </label>
          </div>
          <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem" }}>
            <button
              className="btn"
              type="submit"
              disabled={busy || axes.length === 0}
            >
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
            Lecture seule — seul l’ordonnateur ou le validateur peut modifier le
            budget{exerciceCode ? ` (${exerciceCode})` : ""}.
          </p>
        </div>
      )}

      <div className="panel">
        <h2>Lignes de l’exercice</h2>
        <p className="no-print">
          <BoutonImprimer label="Imprimer le budget" />{" "}
          <label>
            Rechercher{" "}
            <input
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Code, libellé, préfixe ou axe"
            />
          </label>{" "}
          <BoutonCsv
            label="Exporter le budget CSV"
            nomFichier="budget.csv"
            entetes={["code", "libelle", "prefixe", "axe", "previsionnel", "actif"]}
            lignes={triBudget.lignesTriees.map((l) => [
              l.code,
              l.libelle,
              l.compte_prefixe,
              l.axe_code || "",
              money(l.montant_previsionnel),
              l.actif ? "oui" : "non",
            ])}
          />
        </p>
        <table className="table">
          <thead>
            <tr>
              <ThTri cle="code" tri={triBudget.tri} onTri={triBudget.changerTri}>
                Code
              </ThTri>
              <ThTri
                cle="libelle"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
              >
                Libellé
              </ThTri>
              <ThTri
                cle="prefixe"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
              >
                Préfixe
              </ThTri>
              <ThTri
                cle="projet"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
              >
                Projet / financement
              </ThTri>
              <ThTri
                cle="previsionnel"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
                className="num"
              >
                Prévisionnel
              </ThTri>
              <ThTri
                cle="actif"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
              >
                Actif
              </ThTri>
              {canWrite ? <th></th> : null}
            </tr>
          </thead>
          <tbody>
            {triBudget.lignesTriees.map((l) => (
              <tr key={l.id}>
                <td>{l.code}</td>
                <td>{l.libelle}</td>
                <td>{l.compte_prefixe}</td>
                <td>
                  {l.axe_code ? (
                    <>
                      {l.axe_code}
                      {l.axe_type ? (
                        <span className="muted"> · {axeTypeOf(l)}</span>
                      ) : null}
                    </>
                  ) : (
                    <span style={{ color: "#8b2e2e" }}>À rattacher</span>
                  )}
                </td>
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
                <td colSpan={canWrite ? 7 : 6} className="muted">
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
