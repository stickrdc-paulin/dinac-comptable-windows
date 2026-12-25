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
import { modificationExigeAvenant } from "@/lib/budget-avenant-regles";
import { ComplementBailleursBudget } from "./ComplementBailleursBudget";
import type { LienProjetBailleur } from "@/lib/projet-bailleurs-regles";

type AvenantBudget = {
  id: string;
  budget_ligne_id: string;
  statut: "propose" | "valide" | "refuse";
  motif: string;
  code: string;
  libelle: string;
  ancien_montant_previsionnel: number;
  ancien_montant_previsionnel_usd: number;
  ancien_phase_projet: string | null;
  ancien_compte_prefixe: string;
  ancien_axe_code: string | null;
  montant_previsionnel: number;
  montant_previsionnel_usd: number;
  phase_projet: string | null;
  compte_prefixe: string;
  axe_code: string | null;
  montant_engagement: number;
  montant_engagement_usd: number;
  valide_par: string | null;
};

type BudgetLigne = {
  id: string;
  code: string;
  libelle: string;
  compte_prefixe: string;
  montant_previsionnel: number;
  montant_previsionnel_usd?: number;
  montant_engagement?: number;
  montant_engagement_usd?: number;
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
  canValiderAvenant = false,
  avenantsInitiaux = [],
  exerciceCode,
  liens = [],
  parts = [],
}: {
  lignes: BudgetLigne[];
  axes: AxeOption[];
  canWrite: boolean;
  canValiderAvenant?: boolean;
  avenantsInitiaux?: AvenantBudget[];
  exerciceCode: string;
  liens?: LienProjetBailleur[];
  parts?: {
    axe_projet_id: string;
    axe_bailleur_id: string;
    montant_usd: number;
    montant_cdf: number;
  }[];
}) {
  const router = useRouter();
  const [lignes, setLignes] = useState(initial);
  const [avenants, setAvenants] = useState(avenantsInitiaux);
  const [editId, setEditId] = useState<string | null>(null);
  const [libelle, setLibelle] = useState("");
  const [typeLigne, setTypeLigne] = useState("");
  const [phaseProjet, setPhaseProjet] = useState("");
  const [montantUsd, setMontantUsd] = useState("0");
  const [montant, setMontant] = useState("0");
  const [engagementUsd, setEngagementUsd] = useState("0");
  const [engagement, setEngagement] = useState("0");
  const [axeId, setAxeId] = useState("");
  const [motifAvenant, setMotifAvenant] = useState("");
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
        case "engUsd":
          return Number(l.montant_engagement_usd || 0);
        case "engCdf":
          return Number(l.montant_engagement || 0);
        case "actif":
          return l.actif;
        default:
          return "";
      }
    },
    {
      usd: "nombre",
      previsionnel: "nombre",
      engUsd: "nombre",
      engCdf: "nombre",
    }
  );
  const aPreciser = lignes.filter(
    (l) => l.type_ligne !== "ressource" && l.type_ligne !== "depense"
  ).length;

  useEffect(() => {
    setLignes(initial);
  }, [initial]);
  useEffect(() => {
    setAvenants(avenantsInitiaux);
  }, [avenantsInitiaux]);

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
    setEngagementUsd("0");
    setEngagement("0");
    setAxeId("");
    setMotifAvenant("");
  }

  const ligneEditee = editId ? lignes.find((l) => l.id === editId) : null;
  const avenantRequis = Boolean(
    ligneEditee &&
      modificationExigeAvenant(
        {
          typeLigne: ligneEditee.type_ligne,
          comptePrefixe: ligneEditee.compte_prefixe,
          montantPrevisionnel: ligneEditee.montant_previsionnel,
          montantPrevisionnelUsd: ligneEditee.montant_previsionnel_usd,
          phaseProjet: ligneEditee.phase_projet,
          axeProjetId: ligneEditee.axe_projet_id,
          axeFondsId: ligneEditee.axe_fonds_id,
          axeBailleurId: ligneEditee.axe_bailleur_id,
        },
        {
          typeLigne,
          comptePrefixe: ligneEditee.compte_prefixe,
          montantPrevisionnel: Number(montant),
          montantPrevisionnelUsd: Number(montantUsd),
          phaseProjet: typeLigne === "depense" ? phaseProjet : null,
          axeProjetId:
            axes.find((a) => a.id === axeId)?.type_axe === "projet" ? axeId : null,
          axeFondsId:
            axes.find((a) => a.id === axeId)?.type_axe === "fonds" ? axeId : null,
          axeBailleurId:
            axes.find((a) => a.id === axeId)?.type_axe === "bailleur"
              ? axeId
              : null,
        }
      )
  );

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
    setEngagementUsd(String(l.montant_engagement_usd || 0));
    setEngagement(String(l.montant_engagement || 0));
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
    if (avenantRequis && !motifAvenant.trim()) {
      setErreur("Le motif de l’avenant est obligatoire.");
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
        body: JSON.stringify(
          avenantRequis
            ? {
                action: "proposer_avenant",
                id: editId,
                motif: motifAvenant,
                typeLigne,
                phaseProjet: typeLigne === "depense" ? phaseProjet : null,
                montantPrevisionnelUsd: Number(montantUsd),
                montantPrevisionnel: Number(montant),
                axeFinancementId: axeId,
                exercice: exerciceCode,
              }
            : {
                action: "upsert",
                id: editId || undefined,
                libelle,
                typeLigne,
                phaseProjet: typeLigne === "depense" ? phaseProjet : null,
                montantPrevisionnelUsd: Number(montantUsd),
                montantPrevisionnel: Number(montant),
                montantEngagementUsd: Number(engagementUsd),
                montantEngagement: Number(engagement),
                axeFinancementId: axeId,
                axeType: selected?.type_axe || null,
                exercice: exerciceCode,
              }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        setErreur(data.erreur || "Échec enregistrement.");
        return;
      }
      if (Array.isArray(data.lignes)) setLignes(data.lignes);
      if (Array.isArray(data.avenants)) setAvenants(data.avenants);
      setMsg(
        avenantRequis
          ? "Avenant proposé. L’ancienne ligne reste en vigueur jusqu’à validation."
          : editId
            ? "Ligne mise à jour."
            : "Ligne créée."
      );
      resetForm();
      router.refresh();
    } catch {
      setErreur("Erreur réseau.");
    } finally {
      setBusy(false);
    }
  }

  async function deciderAvenant(
    avenantId: string,
    action: "valider_avenant" | "refuser_avenant",
    validePar?: "bailleur" | "ordonnateur"
  ) {
    if (!canValiderAvenant || busy) return;
    setBusy(true);
    setErreur("");
    setMsg("");
    try {
      const res = await fetch("/api/budget", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          avenantId,
          validePar,
          exercice: exerciceCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErreur(data.erreur || "Échec de la décision.");
        return;
      }
      if (Array.isArray(data.lignes)) setLignes(data.lignes);
      if (Array.isArray(data.avenants)) setAvenants(data.avenants);
      setMsg(
        action === "valider_avenant"
          ? "Avenant validé. La ligne reprend les valeurs de l’avenant."
          : "Avenant refusé. L’ancienne ligne reste en vigueur."
      );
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
      <ComplementBailleursBudget
        projets={projets}
        bailleurs={bailleurs}
        liens={liens}
        lignes={lignes}
        parts={parts}
        canWrite={canWrite}
        exerciceCode={exerciceCode}
        edition={
          editId && ligneEditee?.type_ligne === "ressource" && ligneEditee.axe_projet_id
            ? {
                id: editId,
                projetId: ligneEditee.axe_projet_id,
                montantUsd: Number(montantUsd) || 0,
                montantCdf: Number(montant) || 0,
              }
            : null
        }
      />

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
          <h2>
            {editId
              ? avenantRequis
                ? "Proposer un avenant"
                : "Modifier la ligne"
              : "Nouvelle ligne budgétaire"}
          </h2>
          {editId && ligneEditee?.type_ligne === "depense" ? (
            <p className="page-sub">
              Une ligne de dépense déjà enregistrée ne change plus de montant,
              de phase, de projet ou de préfixe sans un avenant. Tant que
              l’avenant n’est pas validé, l’ancienne ligne reste en vigueur.
            </p>
          ) : null}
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
            <label>
              Engagement (USD)
              <input
                type="number"
                min={0}
                step="0.01"
                value={engagementUsd}
                onChange={(e) => setEngagementUsd(e.target.value)}
              />
            </label>
            <label>
              Engagement (CDF)
              <input
                type="number"
                min={0}
                step="0.01"
                value={engagement}
                onChange={(e) => setEngagement(e.target.value)}
              />
            </label>
            {avenantRequis ? (
              <p className="muted" style={{ gridColumn: "1 / -1", margin: 0 }}>
                Engagement actuel :{" "}
                {formatMontantDevise(Number(engagementUsd), "USD")}
                {" · "}
                {formatMontantDevise(Number(engagement), "CDF")}. L’avenant
                garde cet engagement visible.
              </p>
            ) : null}
            {avenantRequis ? (
              <label>
                Motif de l’avenant
                <input
                  value={motifAvenant}
                  onChange={(e) => setMotifAvenant(e.target.value)}
                  required
                  placeholder="Motif du changement"
                />
              </label>
            ) : null}
          </div>
          <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem" }}>
            <button
              className="btn"
              type="submit"
              disabled={busy || axes.length === 0}
            >
              {busy
                ? "Enregistrement…"
                : avenantRequis
                  ? "Proposer l’avenant"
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
        <h2>Avenants de dépense</h2>
        <p className="page-sub">
          L’avenant est validé par le bailleur ou par le décideur. Le
          préparateur ne valide pas. Tant que l’avenant n’est pas validé,
          l’ancienne ligne reste en vigueur.
        </p>
        {avenants.length === 0 ? (
          <p className="muted">Aucun avenant.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Ligne</th>
                <th>Motif</th>
                <th>Avant</th>
                <th>Proposé</th>
                <th>Engagement</th>
                <th>Statut</th>
                {canValiderAvenant ? <th></th> : null}
              </tr>
            </thead>
            <tbody>
              {avenants.map((a) => (
                <tr key={a.id}>
                  <td>
                    {a.code} — {a.libelle}
                  </td>
                  <td>{a.motif}</td>
                  <td>
                    {formatMontantDevise(a.ancien_montant_previsionnel_usd, "USD")}
                    {" · "}
                    {formatMontantDevise(a.ancien_montant_previsionnel, "CDF")}
                    {" · "}
                    {libellePhaseProjet(a.ancien_phase_projet)}
                    {" · "}
                    {a.ancien_compte_prefixe}
                    {a.ancien_axe_code ? ` · ${a.ancien_axe_code}` : ""}
                  </td>
                  <td>
                    {formatMontantDevise(a.montant_previsionnel_usd, "USD")}
                    {" · "}
                    {formatMontantDevise(a.montant_previsionnel, "CDF")}
                    {" · "}
                    {libellePhaseProjet(a.phase_projet)}
                    {" · "}
                    {a.compte_prefixe}
                    {a.axe_code ? ` · ${a.axe_code}` : ""}
                  </td>
                  <td>
                    {formatMontantDevise(a.montant_engagement_usd, "USD")}
                    {" · "}
                    {formatMontantDevise(a.montant_engagement, "CDF")}
                  </td>
                  <td>
                    {a.statut === "propose"
                      ? "Proposé"
                      : a.statut === "valide"
                        ? `Validé par ${a.valide_par === "bailleur" ? "le bailleur" : "le décideur"}`
                        : "Refusé"}
                  </td>
                  {canValiderAvenant ? (
                    <td>
                      {a.statut === "propose" ? (
                        <>
                          <button
                            className="btn secondary"
                            type="button"
                            disabled={busy}
                            onClick={() => deciderAvenant(a.id, "valider_avenant", "bailleur")}
                          >
                            Validé par le bailleur
                          </button>{" "}
                          <button
                            className="btn secondary"
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              deciderAvenant(a.id, "valider_avenant", "ordonnateur")
                            }
                          >
                            Validé par le décideur
                          </button>{" "}
                          <button
                            className="btn secondary"
                            type="button"
                            disabled={busy}
                            onClick={() => deciderAvenant(a.id, "refuser_avenant")}
                          >
                            Refuser
                          </button>
                        </>
                      ) : null}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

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
                cle="engUsd"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
                className="num"
              >
                Engagement USD
              </ThTri>
              <ThTri
                cle="engCdf"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
                className="num"
              >
                Engagement CDF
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
                  <td className="num">
                    {formatMontantDevise(l.montant_engagement_usd || 0, "USD")}
                  </td>
                  <td className="num">
                    {formatMontantDevise(l.montant_engagement || 0, "CDF")}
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
