"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import { BoutonCsv } from "@/components/BoutonCsv";
import { formatMontantDevise } from "@/lib/currency";
import {
  libelleTypeLigne,
  type TypeLigneBudget,
} from "@/lib/budget-saisie-regles";
import { libellePhaseProjet } from "@/lib/projet-periode";

type BudgetLigne = {
  id: string;
  code: string;
  libelle: string;
  compte_prefixe: string;
  montant_previsionnel: number;
  montant_previsionnel_usd?: number;
  type_ligne?: TypeLigneBudget | null;
  phase_projet?: "preparation" | "execution" | null;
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

function typeAffiche(l: BudgetLigne): string {
  if (l.type_ligne === "ressource" || l.type_ligne === "depense") {
    return libelleTypeLigne(l.type_ligne);
  }
  return libelleTypeLigne(null);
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
  const [libelle, setLibelle] = useState("");
  const [typeLigne, setTypeLigne] = useState("");
  const [phaseProjet, setPhaseProjet] = useState("");
  const [montantUsd, setMontantUsd] = useState("0");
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
      [
        l.code,
        l.libelle,
        l.compte_prefixe,
        typeAffiche(l),
        libellePhaseProjet(l.phase_projet),
        l.axe_code || "",
        l.actif ? "oui" : "non",
      ]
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
        case "type":
          return typeAffiche(l);
        case "phase":
          return l.type_ligne === "depense" ? libellePhaseProjet(l.phase_projet) : "";
        case "prefixe":
          return l.compte_prefixe;
        case "projet":
          return l.axe_code || "";
        case "usd":
          return Number(l.montant_previsionnel_usd || 0);
        case "previsionnel":
          return Number(l.montant_previsionnel || 0);
        case "actif":
          return l.actif;
        default:
          return "";
      }
    },
    { usd: "nombre", previsionnel: "nombre" }
  );
  const aPreciser = lignes.filter(
    (l) => l.type_ligne !== "ressource" && l.type_ligne !== "depense"
  ).length;

  useEffect(() => {
    setLignes(initial);
  }, [initial]);

  const projets = axes.filter((a) => a.type_axe === "projet");
  const fonds = axes.filter((a) => a.type_axe === "fonds");
  const bailleurs = axes.filter((a) => a.type_axe === "bailleur");

  function resetForm() {
    setEditId(null);
    setLibelle("");
    setTypeLigne("");
    setPhaseProjet("");
    setMontantUsd("0");
    setMontant("0");
    setAxeId("");
  }

  function charger(l: BudgetLigne) {
    setEditId(l.id);
    setLibelle(l.libelle);
    setTypeLigne(
      l.type_ligne === "ressource" || l.type_ligne === "depense"
        ? l.type_ligne
        : ""
    );
    setPhaseProjet(
      l.phase_projet === "preparation" || l.phase_projet === "execution"
        ? l.phase_projet
        : ""
    );
    setMontantUsd(String(l.montant_previsionnel_usd || 0));
    setMontant(String(l.montant_previsionnel));
    setAxeId(axeValue(l));
    setMsg("");
    setErreur("");
  }

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    if (!canWrite || busy) return;
    if (typeLigne !== "ressource" && typeLigne !== "depense") {
      setErreur("Choisissez Ressource ou Dépense.");
      return;
    }
    if (
      typeLigne === "depense" &&
      phaseProjet !== "preparation" &&
      phaseProjet !== "execution"
    ) {
      setErreur("Une ligne de dépense doit indiquer Préparation ou Exécution.");
      return;
    }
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
          libelle,
          typeLigne,
          phaseProjet: typeLigne === "depense" ? phaseProjet : null,
          montantPrevisionnelUsd: Number(montantUsd),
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
            Pour chaque ligne, indiquer un <strong>libellé</strong>, le{" "}
            <strong>projet</strong> ou le financement, le type{" "}
            <strong>Ressource</strong> ou <strong>Dépense</strong>, puis les
            montants. Aucun code de compte n’est demandé. Le compte OHADA et la
            codification sont posés automatiquement. Les anciennes lignes
            restent lisibles par leur libellé.
          </li>
          <li>
            Saisir le montant prévisionnel en <strong>USD</strong> puis en{" "}
            <strong>CDF</strong>. Les deux montants restent séparés, sans
            conversion.
          </li>
          <li>
            <strong>Obligatoire</strong> : rattacher la ligne à un{" "}
            <strong>projet</strong> ou un <strong>financement</strong> (fonds /
            bailleur). Les soldes fonds reçus (décaissés / utilisés /
            disponibles) se calculent ensuite par projet dans{" "}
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
              Libellé
              <input
                value={libelle}
                onChange={(e) => setLibelle(e.target.value)}
                required
                placeholder="Achats et fournitures"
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
            <label>
              Type
              <select
                value={typeLigne}
                onChange={(e) => setTypeLigne(e.target.value)}
                required
              >
                <option value="">— Choisir —</option>
                <option value="ressource">Ressource</option>
                <option value="depense">Dépense</option>
              </select>
            </label>
            {typeLigne === "depense" ? (
              <label>
                Phase
                <select
                  value={phaseProjet}
                  onChange={(e) => setPhaseProjet(e.target.value)}
                  required
                >
                  <option value="">— Choisir —</option>
                  <option value="preparation">Préparation</option>
                  <option value="execution">Exécution</option>
                </select>
              </label>
            ) : null}
            <label>
              Montant prévisionnel (USD)
              <input
                type="number"
                min={0}
                step="0.01"
                value={montantUsd}
                onChange={(e) => setMontantUsd(e.target.value)}
                required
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
        {aPreciser > 0 ? (
          <p style={{ color: "#8b2e2e" }}>
            {aPreciser} ligne{aPreciser > 1 ? "s" : ""} sans type. Le
            responsable voit le libellé et « Type à préciser ». Aucun code de
            compte n’est demandé. Une ligne Fournisseurs, un compte d’attente
            ou un mouvement de trésorerie reste ainsi tant que le type n’est
            pas choisi. Pour enregistrer, le libellé, le projet, Ressource ou
            Dépense et les montants suffisent.
          </p>
        ) : null}
        <p className="no-print">
          <BoutonImprimer label="Imprimer le budget" />{" "}
          <label>
            Rechercher{" "}
            <input
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Libellé, type, code ou axe"
            />
          </label>{" "}
          <BoutonCsv
            label="Exporter le budget CSV"
            nomFichier="budget.csv"
            entetes={[
              "code",
              "libelle",
              "type",
              "phase",
              "prefixe",
              "axe",
              "previsionnel_usd",
              "previsionnel_cdf",
              "actif",
            ]}
            lignes={triBudget.lignesTriees.map((l) => [
              l.code,
              l.libelle,
              typeAffiche(l),
              l.type_ligne === "depense" ? libellePhaseProjet(l.phase_projet) : "",
              l.compte_prefixe,
              l.axe_code || "",
              formatMontantDevise(l.montant_previsionnel_usd || 0, "USD"),
              formatMontantDevise(l.montant_previsionnel, "CDF"),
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
              <ThTri cle="type" tri={triBudget.tri} onTri={triBudget.changerTri}>
                Type
              </ThTri>
              <ThTri cle="phase" tri={triBudget.tri} onTri={triBudget.changerTri}>
                Phase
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
                cle="usd"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
                className="num"
              >
                Prévisionnel USD
              </ThTri>
              <ThTri
                cle="previsionnel"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
                className="num"
              >
                Prévisionnel CDF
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
            {triBudget.lignesTriees.map((l) => {
              const typeOk =
                l.type_ligne === "ressource" || l.type_ligne === "depense";
              return (
                <tr key={l.id}>
                  <td>{l.code}</td>
                  <td>{l.libelle}</td>
                  <td>
                    {typeOk ? (
                      typeAffiche(l)
                    ) : (
                      <span style={{ color: "#8b2e2e" }}>Type à préciser</span>
                    )}
                  </td>
                  <td>
                    {l.type_ligne === "depense"
                      ? libellePhaseProjet(l.phase_projet)
                      : ""}
                  </td>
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
                  <td className="num">
                    {formatMontantDevise(l.montant_previsionnel_usd || 0, "USD")}
                  </td>
                  <td className="num">
                    {formatMontantDevise(l.montant_previsionnel, "CDF")}
                  </td>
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
              );
            })}
            {lignes.length === 0 ? (
              <tr>
                <td colSpan={canWrite ? 10 : 9} className="muted">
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
