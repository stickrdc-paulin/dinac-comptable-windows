"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AXE_PROJET_SEED_CODE } from "@/lib/axes-constants";
import { phaseCouranteProjet } from "@/lib/projet-periode";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import { BoutonCsv } from "@/components/BoutonCsv";

type AxeProjet = {
  id: string;
  code: string;
  libelle: string;
  type_axe: string;
  actif: boolean;
  date_ouverture?: string | null;
  date_debut_preparation?: string | null;
  date_debut_execution?: string | null;
  date_fin?: string | null;
  clos?: boolean;
  date_cloture?: string | null;
};

type ProrogationProjet = {
  id: string;
  axe_projet_id: string;
  ancienne_date_fin: string;
  nouvelle_date_fin: string;
  motif: string;
  utilisateur_nom: string | null;
  cree_le: string;
};

function dateAffichee(raw: string | null | undefined) {
  return raw || "à saisir";
}

type LienProjetBailleur = {
  axe_projet_id: string;
  axe_bailleur_id: string;
};

type AutorisationEngagement = {
  id: string;
  axe_projet_id: string;
  devise: "CDF" | "USD";
  montant: number;
  source: "facture_bailleur" | "somme_decidee";
  motif: string;
  utilisateur_nom: string | null;
  cree_le: string;
};

type SoldesFonds = {
  axeId: string;
  fondsDecaisses: number;
  fondsUtilises: number;
  fondsDisponible: number;
  sourceDecaisses: "ecritures" | "aucun";
  devise?: "CDF";
  natif?: {
    recusCdf: number;
    recusUsd: number;
    utilisesCdf: number;
    utilisesUsd: number;
    disponibleCdf: number;
    disponibleUsd: number;
  };
};

function money(n: number, devise: string = "CDF") {
  return `${Number(n || 0).toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${devise}`;
}

function soldesOf(
  soldes: Record<string, SoldesFonds>,
  id: string
): SoldesFonds {
  return (
    soldes[id] || {
      axeId: id,
      fondsDecaisses: 0,
      fondsUtilises: 0,
      fondsDisponible: 0,
      sourceDecaisses: "aucun",
      devise: "CDF",
      natif: {
        recusCdf: 0,
        recusUsd: 0,
        utilisesCdf: 0,
        utilisesUsd: 0,
        disponibleCdf: 0,
        disponibleUsd: 0,
      },
    }
  );
}

export function ParametresProjetsClient({
  axes: initial,
  soldes: soldesInitial,
  bailleurs,
  liens: liensInit,
  prorogations: prorogationsInit,
  autorisations: autorisationsInit,
  canWrite,
  exerciceCode,
  aujourdhui,
}: {
  axes: AxeProjet[];
  soldes: Record<string, SoldesFonds>;
  bailleurs: AxeProjet[];
  liens: LienProjetBailleur[];
  prorogations: ProrogationProjet[];
  autorisations: AutorisationEngagement[];
  canWrite: boolean;
  exerciceCode: string;
  aujourdhui: string;
}) {
  const router = useRouter();
  const [axes, setAxes] = useState(initial);
  const [soldes, setSoldes] = useState(soldesInitial);
  const [liens, setLiens] = useState(liensInit);
  const [prorogations, setProrogations] = useState(prorogationsInit);
  const [autorisations, setAutorisations] = useState(autorisationsInit);
  const [engagementProjetId, setEngagementProjetId] = useState("");
  const [engagementDevise, setEngagementDevise] = useState<"CDF" | "USD">("USD");
  const [engagementMontant, setEngagementMontant] = useState("");
  const [engagementSource, setEngagementSource] = useState<
    "facture_bailleur" | "somme_decidee"
  >("somme_decidee");
  const [engagementMotif, setEngagementMotif] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [libelle, setLibelle] = useState("");
  const [actif, setActif] = useState(true);
  const [dateOuverture, setDateOuverture] = useState("");
  const [dateDebutPreparation, setDateDebutPreparation] = useState("");
  const [dateDebutExecution, setDateDebutExecution] = useState("");
  const [dateFin, setDateFin] = useState("");
  const [dateFinFigee, setDateFinFigee] = useState(false);
  const [prorogerId, setProrogerId] = useState<string | null>(null);
  const [nouvelleDateFin, setNouvelleDateFin] = useState("");
  const [motifProrogation, setMotifProrogation] = useState("");
  const [bailleurIds, setBailleurIds] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [erreur, setErreur] = useState("");
  const [busy, setBusy] = useState(false);
  const [recherche, setRecherche] = useState("");
  const axesFiltres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return axes;
    return axes.filter((a) =>
      [a.code, a.libelle, a.actif ? "oui" : "non"].join(" ").toLowerCase().includes(q)
    );
  }, [axes, recherche]);
  const triProrogations = useTriTableau(prorogations, (p, cle) => {
    const projet = axes.find((a) => a.id === p.axe_projet_id);
    switch (cle) {
      case "projet":
        return projet?.code || p.axe_projet_id;
      case "ancienne":
        return p.ancienne_date_fin;
      case "nouvelle":
        return p.nouvelle_date_fin;
      case "motif":
        return p.motif;
      case "utilisateur":
        return p.utilisateur_nom || "";
      case "date":
        return String(p.cree_le || "").slice(0, 10);
      default:
        return "";
    }
  });
  const triProjets = useTriTableau(
    axesFiltres,
    (a, cle) => {
      const n = soldesOf(soldes, a.id).natif;
      switch (cle) {
        case "code":
          return a.code;
        case "libelle":
          return a.libelle;
        case "recusCdf":
          return n?.recusCdf ?? 0;
        case "recusUsd":
          return n?.recusUsd ?? 0;
        case "utilisesCdf":
          return n?.utilisesCdf ?? 0;
        case "utilisesUsd":
          return n?.utilisesUsd ?? 0;
        case "dispoCdf":
          return n?.disponibleCdf ?? 0;
        case "dispoUsd":
          return n?.disponibleUsd ?? 0;
        case "ouverture":
          return a.date_ouverture || "";
        case "preparation":
          return a.date_debut_preparation || "";
        case "execution":
          return a.date_debut_execution || "";
        case "fin":
          return a.date_fin || "";
        case "phase":
          return phaseCouranteProjet({
            clos: a.clos,
            dateOuverture: a.date_ouverture,
            dateDebutPreparation: a.date_debut_preparation,
            dateDebutExecution: a.date_debut_execution,
            dateFin: a.date_fin,
            aujourdhui,
          });
        case "actif":
          return a.actif;
        default:
          return "";
      }
    },
    {
      recusCdf: "nombre",
      recusUsd: "nombre",
      utilisesCdf: "nombre",
      utilisesUsd: "nombre",
      dispoCdf: "nombre",
      dispoUsd: "nombre",
    }
  );

  useEffect(() => {
    setAxes(initial);
  }, [initial]);

  useEffect(() => {
    setSoldes(soldesInitial);
  }, [soldesInitial]);

  useEffect(() => {
    setLiens(liensInit);
  }, [liensInit]);

  useEffect(() => {
    setProrogations(prorogationsInit);
  }, [prorogationsInit]);

  useEffect(() => {
    setAutorisations(autorisationsInit);
  }, [autorisationsInit]);

  const bailleursActifs = bailleurs.filter((b) => b.actif);

  function idsBailleursProjet(projetId: string) {
    return liens
      .filter((l) => l.axe_projet_id === projetId)
      .map((l) => l.axe_bailleur_id);
  }

  function codesBailleursProjet(projetId: string) {
    const ids = new Set(idsBailleursProjet(projetId));
    return bailleurs
      .filter((b) => ids.has(b.id))
      .map((b) => b.code)
      .join(", ");
  }

  const editSeed =
    editId != null &&
    axes.some((a) => a.id === editId && a.code === AXE_PROJET_SEED_CODE);

  function resetForm() {
    setEditId(null);
    setCode("");
    setLibelle("");
    setActif(true);
    setDateOuverture("");
    setDateDebutPreparation("");
    setDateDebutExecution("");
    setDateFin("");
    setDateFinFigee(false);
    setBailleurIds([]);
  }

  function charger(a: AxeProjet) {
    setEditId(a.id);
    setCode(a.code);
    setLibelle(a.libelle);
    setActif(a.actif);
    setDateOuverture(a.date_ouverture || "");
    setDateDebutPreparation(a.date_debut_preparation || "");
    setDateDebutExecution(a.date_debut_execution || "");
    setDateFin(a.date_fin || "");
    setDateFinFigee(Boolean(a.date_fin));
    setBailleurIds(idsBailleursProjet(a.id));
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
          bailleurIds,
          dateOuverture,
          dateDebutPreparation,
          dateDebutExecution,
          dateFin,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Échec enregistrement.");
        return;
      }
      if (Array.isArray(data.axes)) setAxes(data.axes);
      if (Array.isArray(data.projet_bailleurs)) setLiens(data.projet_bailleurs);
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
      if (Array.isArray(data.projet_bailleurs)) setLiens(data.projet_bailleurs);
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

  async function soumettreProrogation(e: FormEvent) {
    e.preventDefault();
    if (!canWrite || busy || !prorogerId) return;
    setBusy(true);
    setMsg("");
    setErreur("");
    try {
      const res = await fetch("/api/projets/proroger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          axeProjetId: prorogerId,
          nouvelleDateFin,
          motif: motifProrogation,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Prorogation refusée.");
        return;
      }
      if (Array.isArray(data.axes)) setAxes(data.axes);
      if (Array.isArray(data.prorogations)) setProrogations(data.prorogations);
      setMsg("Projet prorogé. La date d’ouverture n’a pas changé.");
      setProrogerId(null);
      setNouvelleDateFin("");
      setMotifProrogation("");
      router.refresh();
    } catch {
      setErreur("Erreur réseau.");
    } finally {
      setBusy(false);
    }
  }

  async function soumettreEngagement(e: FormEvent) {
    e.preventDefault();
    if (!canWrite || busy) return;
    setBusy(true);
    setMsg("");
    setErreur("");
    try {
      const res = await fetch("/api/projets/engagements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          axeProjetId: engagementProjetId,
          devise: engagementDevise,
          montant: Number(String(engagementMontant).replace(",", ".")),
          source: engagementSource,
          motif: engagementMotif,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Autorisation refusée.");
        return;
      }
      if (Array.isArray(data.autorisations)) setAutorisations(data.autorisations);
      setMsg(
        "Plafond d’engagement autorisé. Il ne reçoit pas les fonds et ne solde pas la facture bailleur."
      );
      setEngagementMontant("");
      setEngagementMotif("");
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
            <Link href="/saisie-assistee">saisie des écritures</Link>, du{" "}
            <Link href="/parametres-budget">budget prévisionnel</Link> et des{" "}
            <Link href="/etats">états financiers</Link>.
          </li>
          <li>
            <strong>Fonds décaissés (reçus)</strong> : écritures sur le projet —
            fonds propres <strong>101</strong>, emprunts <strong>161</strong>,
            schéma officiel <strong>162/462</strong>, legacy{" "}
            <strong>701/751</strong>. La quote-part 702 ne diminue pas ce
            montant. Affichage en soldes natifs{" "}
            <strong>USD</strong> et <strong>CDF</strong> (pas de contrevaleur).
            Le garde-fou de saisie lit ces mêmes disponibles natifs : une
            dépense USD exige des fonds USD reçus, une dépense CDF exige des
            fonds CDF reçus. Le budget
            n’alimente pas ce solde.
          </li>
          <li>
            <strong>Fonds utilisés</strong> : dépenses / emplois (classes 6 et
            2) saisis sur le projet.
          </li>
          <li>
            <strong>Fonds disponibles</strong> = décaissés − utilisés
            {exerciceCode ? ` (exercice ${exerciceCode})` : ""} — ne peut pas
            devenir négatif à la saisie.
          </li>
          {axes.some((a) => a.code === AXE_PROJET_SEED_CODE) ? (
            <li>
              Le projet <strong>{AXE_PROJET_SEED_CODE}</strong> (DINAC) est
              protégé : libellé et statut modifiables, code fixe.
            </li>
          ) : null}
          <li>
            Un projet actif doit être rattaché à au moins un bailleur. Les
            bailleurs se créent dans{" "}
            <Link href="/parametres-bailleurs">Paramètres → Bailleurs</Link>.
            Les fonds propres passent par <strong>BAIL-DINAC</strong>.
          </li>
          <li>
            Chaque projet a une date d’ouverture, un début de préparation, un
            début d’exécution et une date de fin. La préparation commence au
            plus tôt à l’ouverture et se termine au début d’exécution.
          </li>
          <li>
            Avant le début d’exécution, les fonds peuvent être reçus. Seules
            les dépenses de préparation sont permises. Une dépense d’exécution
            est refusée. À partir du début d’exécution, les dépenses
            d’exécution sont permises, dans la période du projet.
          </li>
          <li>
            La prorogation n’est possible que si le jour, à Lubumbashi, est
            encore avant ou égal à la date de fin. La date d’ouverture ne
            change pas. Les montants restent en USD et CDF natifs.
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
            <label>
              Date d’ouverture
              <input
                type="date"
                value={dateOuverture}
                onChange={(e) => setDateOuverture(e.target.value)}
                required
              />
            </label>
            <label>
              Début de préparation
              <input
                type="date"
                value={dateDebutPreparation}
                onChange={(e) => setDateDebutPreparation(e.target.value)}
                required
              />
            </label>
            <label>
              Début d’exécution
              <input
                type="date"
                value={dateDebutExecution}
                onChange={(e) => setDateDebutExecution(e.target.value)}
                required
              />
            </label>
            <label>
              Date de fin
              <input
                type="date"
                value={dateFin}
                onChange={(e) => setDateFin(e.target.value)}
                required
                disabled={dateFinFigee}
                title={
                  dateFinFigee
                    ? "La date de fin déjà enregistrée se change par une prorogation."
                    : "Date de fin du projet"
                }
              />
            </label>
          </div>
          <fieldset style={{ marginTop: "0.75rem" }}>
            <legend>Bailleurs du projet (au moins un si le projet est actif)</legend>
            {bailleursActifs.length === 0 ? (
              <p className="page-sub">
                Aucun bailleur actif —{" "}
                <Link href="/parametres-bailleurs">créez un bailleur</Link>.
              </p>
            ) : (
              bailleursActifs.map((b) => (
                <label
                  key={b.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.5rem",
                    marginTop: "0.35rem",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={bailleurIds.includes(b.id)}
                    onChange={(e) => {
                      setBailleurIds((prev) =>
                        e.target.checked
                          ? [...prev, b.id]
                          : prev.filter((id) => id !== b.id)
                      );
                    }}
                  />
                  {b.code} — {b.libelle}
                </label>
              ))
            )}
          </fieldset>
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
        <h2>Projets et soldes fonds</h2>
        <p className="no-print">
          <BoutonImprimer label="Imprimer les projets" />{" "}
          <label>
            Rechercher{" "}
            <input
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Code ou libellé"
            />
          </label>{" "}
          <BoutonCsv
            label="Exporter les projets CSV"
            nomFichier="projets.csv"
            entetes={[
              "code",
              "libelle",
              "ouverture",
              "preparation",
              "execution",
              "fin",
              "recus_usd",
              "recus_cdf",
              "utilises_usd",
              "utilises_cdf",
              "dispo_usd",
              "dispo_cdf",
              "actif",
              "phase",
              "clos",
            ]}
            lignes={triProjets.lignesTriees.map((a) => {
              const n = soldesOf(soldes, a.id).natif;
              return [
                a.code,
                a.libelle,
                dateAffichee(a.date_ouverture),
                dateAffichee(a.date_debut_preparation),
                dateAffichee(a.date_debut_execution),
                dateAffichee(a.date_fin),
                money(n?.recusUsd ?? 0, "USD"),
                money(n?.recusCdf ?? 0, "CDF"),
                money(n?.utilisesUsd ?? 0, "USD"),
                money(n?.utilisesCdf ?? 0, "CDF"),
                money(n?.disponibleUsd ?? 0, "USD"),
                money(n?.disponibleCdf ?? 0, "CDF"),
                a.actif ? "oui" : "non",
                phaseCouranteProjet({
                  clos: a.clos,
                  dateOuverture: a.date_ouverture,
                  dateDebutPreparation: a.date_debut_preparation,
                  dateDebutExecution: a.date_debut_execution,
                  dateFin: a.date_fin,
                  aujourdhui,
                }),
                a.clos ? "oui" : "non",
              ];
            })}
          />
        </p>
        <table className="table">
          <thead>
            <tr>
              <ThTri cle="code" tri={triProjets.tri} onTri={triProjets.changerTri}>
                Code
              </ThTri>
              <ThTri
                cle="libelle"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
              >
                Libellé
              </ThTri>
              <th>Bailleurs</th>
              <ThTri
                cle="ouverture"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
              >
                Ouverture
              </ThTri>
              <ThTri
                cle="preparation"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
              >
                Préparation
              </ThTri>
              <ThTri
                cle="execution"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
              >
                Exécution
              </ThTri>
              <ThTri
                cle="fin"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
              >
                Fin
              </ThTri>
              <ThTri
                cle="recusUsd"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
                className="num"
              >
                Reçus USD
              </ThTri>
              <ThTri
                cle="recusCdf"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
                className="num"
              >
                Reçus CDF
              </ThTri>
              <ThTri
                cle="utilisesUsd"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
                className="num"
              >
                Utilisés USD
              </ThTri>
              <ThTri
                cle="utilisesCdf"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
                className="num"
              >
                Utilisés CDF
              </ThTri>
              <ThTri
                cle="dispoUsd"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
                className="num"
              >
                Dispo USD
              </ThTri>
              <ThTri
                cle="dispoCdf"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
                className="num"
              >
                Dispo CDF
              </ThTri>
              <ThTri
                cle="actif"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
              >
                Actif
              </ThTri>
              <ThTri
                cle="phase"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
              >
                Suivi
              </ThTri>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {triProjets.lignesTriees.map((a) => {
              const s = soldesOf(soldes, a.id);
              const n = s.natif;
              return (
                <tr key={a.id}>
                  <td>
                    {a.code}
                    {a.code === AXE_PROJET_SEED_CODE ? (
                      <span className="muted"> · seed</span>
                    ) : null}
                  </td>
                  <td>{a.libelle}</td>
                  <td>
                    {codesBailleursProjet(a.id) || (
                      <span className="muted">aucun — non opérationnel</span>
                    )}
                  </td>
                  <td>{dateAffichee(a.date_ouverture)}</td>
                  <td>{dateAffichee(a.date_debut_preparation)}</td>
                  <td>{dateAffichee(a.date_debut_execution)}</td>
                  <td>
                    {dateAffichee(a.date_fin)}
                    {a.clos ? " · clos" : ""}
                  </td>
                  <td className="num">{money(n?.recusUsd ?? 0, "USD")}</td>
                  <td className="num" title={s.sourceDecaisses}>
                    {money(n?.recusCdf ?? 0, "CDF")}
                  </td>
                  <td className="num">{money(n?.utilisesUsd ?? 0, "USD")}</td>
                  <td className="num">{money(n?.utilisesCdf ?? 0, "CDF")}</td>
                  <td
                    className="num"
                    style={{
                      color: (n?.disponibleUsd ?? 0) < 0 ? "#8b2e2e" : undefined,
                      fontWeight: 600,
                    }}
                  >
                    {money(n?.disponibleUsd ?? 0, "USD")}
                  </td>
                  <td
                    className="num"
                    style={{
                      color:
                        (n?.disponibleCdf ?? 0) < 0 || (n?.disponibleUsd ?? 0) < 0
                          ? "#8b2e2e"
                          : undefined,
                      fontWeight: 600,
                    }}
                  >
                    {money(n?.disponibleCdf ?? 0, "CDF")}
                  </td>
                  <td>{a.actif ? "oui" : "non"}</td>
                  <td>
                    {phaseCouranteProjet({
                      clos: a.clos,
                      dateOuverture: a.date_ouverture,
                      dateDebutPreparation: a.date_debut_preparation,
                      dateDebutExecution: a.date_debut_execution,
                      dateFin: a.date_fin,
                      aujourdhui,
                    })}
                  </td>
                  <td>
                    <div className="projet-actions">
                      <Link
                        className="btn secondary"
                        href={`/statistiques?projet=${encodeURIComponent(a.id)}${
                          exerciceCode
                            ? `&exercice=${encodeURIComponent(exerciceCode)}`
                            : ""
                        }`}
                      >
                        Suivi
                      </Link>
                      <Link
                        className="btn secondary"
                        href={`/etats?projet=${encodeURIComponent(a.id)}`}
                      >
                        États
                      </Link>
                      <a
                        className="btn secondary"
                        href={`/parametres-projets?projet=${encodeURIComponent(a.id)}&cloture=1${
                          exerciceCode
                            ? `&exercice=${encodeURIComponent(exerciceCode)}`
                            : ""
                        }#cloture-projet`}
                      >
                        Clôture
                      </a>
                      {canWrite ? (
                        <>
                          <button
                            className="btn secondary"
                            type="button"
                            onClick={() => charger(a)}
                            disabled={busy || Boolean(a.clos)}
                          >
                            Modifier
                          </button>
                          {!a.clos && a.date_fin && aujourdhui <= a.date_fin ? (
                            <button
                              className="btn secondary"
                              type="button"
                              onClick={() => {
                                setProrogerId(a.id);
                                setNouvelleDateFin("");
                                setMotifProrogation("");
                                setMsg("");
                                setErreur("");
                              }}
                              disabled={busy}
                            >
                              Proroger
                            </button>
                          ) : null}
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
                        </>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
            {axes.length === 0 ? (
              <tr>
                <td colSpan={16} className="muted">
                  Aucun projet dans ce livre. Créez-en un pour commencer.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <section className="panel" id="engagement-avant-fonds">
        <h2>Engagement avant fonds</h2>
        <p className="page-sub">
          L’ordonnateur ou le validateur autorise un plafond par projet et par
          devise, sur une facture bailleur encore impayée ou sur une somme
          décidée. Tant que ce plafond couvre la pièce, une livraison, un
          travail d’agent ou une facture fournisseur peut passer au bilan, sans
          trésorerie. Les fonds disponibles ne bougent pas. La facture bailleur
          reste impayée jusqu’à l’encaissement. Le paiement reste bloqué sans
          fonds reçus.
        </p>
        {canWrite ? (
          <form onSubmit={soumettreEngagement}>
            <div className="grid-form">
              <label>
                Projet
                <select
                  value={engagementProjetId}
                  onChange={(e) => setEngagementProjetId(e.target.value)}
                  required
                >
                  <option value="">Choisir</option>
                  {axes
                    .filter((a) => a.actif && !a.clos)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} — {a.libelle}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Devise
                <select
                  value={engagementDevise}
                  onChange={(e) =>
                    setEngagementDevise(e.target.value === "USD" ? "USD" : "CDF")
                  }
                >
                  <option value="USD">USD</option>
                  <option value="CDF">CDF</option>
                </select>
              </label>
              <label>
                Plafond
                <input
                  value={engagementMontant}
                  onChange={(e) => setEngagementMontant(e.target.value)}
                  required
                  inputMode="decimal"
                />
              </label>
              <label>
                Base
                <select
                  value={engagementSource}
                  onChange={(e) =>
                    setEngagementSource(
                      e.target.value === "facture_bailleur"
                        ? "facture_bailleur"
                        : "somme_decidee"
                    )
                  }
                >
                  <option value="somme_decidee">Somme décidée</option>
                  <option value="facture_bailleur">Facture bailleur impayée</option>
                </select>
              </label>
              <label>
                Motif
                <input
                  value={engagementMotif}
                  onChange={(e) => setEngagementMotif(e.target.value)}
                  required
                  maxLength={400}
                />
              </label>
            </div>
            <div style={{ marginTop: "0.75rem" }}>
              <button type="submit" disabled={busy}>
                Autoriser le plafond
              </button>
            </div>
          </form>
        ) : (
          <p className="muted">
            Lecture seule. L’autorisation est réservée à l’ordonnateur et au
            validateur.
          </p>
        )}
        <table>
          <thead>
            <tr>
              <th>Projet</th>
              <th>Devise</th>
              <th>Plafond</th>
              <th>Base</th>
              <th>Motif</th>
              <th>Par</th>
            </tr>
          </thead>
          <tbody>
            {autorisations.map((a) => {
              const projet = axes.find((x) => x.id === a.axe_projet_id);
              return (
                <tr key={a.id}>
                  <td>{projet ? `${projet.code}` : a.axe_projet_id}</td>
                  <td>{a.devise}</td>
                  <td>{money(a.montant, a.devise)}</td>
                  <td>
                    {a.source === "facture_bailleur"
                      ? "Facture bailleur impayée"
                      : "Somme décidée"}
                  </td>
                  <td>{a.motif}</td>
                  <td>{a.utilisateur_nom || "—"}</td>
                </tr>
              );
            })}
            {autorisations.length === 0 ? (
              <tr>
                <td colSpan={6} className="muted">
                  Aucun plafond d’engagement autorisé.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>

      {canWrite && prorogerId ? (
        <form className="panel" onSubmit={soumettreProrogation}>
          <h2>Proroger le projet</h2>
          <p className="page-sub">
            La prorogation est possible seulement avant la date de fin. La date
            d’ouverture, le début de préparation et le début d’exécution restent
            inchangés. Aucun montant n’est converti.
          </p>
          <div className="grid-form">
            <label>
              Nouvelle date de fin
              <input
                type="date"
                value={nouvelleDateFin}
                onChange={(e) => setNouvelleDateFin(e.target.value)}
                required
              />
            </label>
            <label>
              Motif
              <input
                value={motifProrogation}
                onChange={(e) => setMotifProrogation(e.target.value)}
                required
                maxLength={400}
              />
            </label>
          </div>
          <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem" }}>
            <button className="btn" type="submit" disabled={busy}>
              Enregistrer la prorogation
            </button>
            <button
              className="btn secondary"
              type="button"
              onClick={() => setProrogerId(null)}
              disabled={busy}
            >
              Annuler
            </button>
          </div>
        </form>
      ) : null}

      <div className="panel">
        <h2>Historique des prorogations</h2>
        <table className="table">
          <thead>
            <tr>
              <ThTri
                cle="projet"
                tri={triProrogations.tri}
                onTri={triProrogations.changerTri}
              >
                Projet
              </ThTri>
              <ThTri
                cle="ancienne"
                tri={triProrogations.tri}
                onTri={triProrogations.changerTri}
              >
                Ancienne fin
              </ThTri>
              <ThTri
                cle="nouvelle"
                tri={triProrogations.tri}
                onTri={triProrogations.changerTri}
              >
                Nouvelle fin
              </ThTri>
              <ThTri
                cle="motif"
                tri={triProrogations.tri}
                onTri={triProrogations.changerTri}
              >
                Motif
              </ThTri>
              <ThTri
                cle="utilisateur"
                tri={triProrogations.tri}
                onTri={triProrogations.changerTri}
              >
                Utilisateur
              </ThTri>
              <ThTri
                cle="date"
                tri={triProrogations.tri}
                onTri={triProrogations.changerTri}
              >
                Date du geste
              </ThTri>
            </tr>
          </thead>
          <tbody>
            {triProrogations.lignesTriees.map((p) => {
              const projet = axes.find((a) => a.id === p.axe_projet_id);
              return (
                <tr key={p.id}>
                  <td>{projet?.code || p.axe_projet_id}</td>
                  <td>{p.ancienne_date_fin}</td>
                  <td>{p.nouvelle_date_fin}</td>
                  <td>{p.motif}</td>
                  <td>{p.utilisateur_nom || "à saisir"}</td>
                  <td>{String(p.cree_le || "").slice(0, 10)}</td>
                </tr>
              );
            })}
            {prorogations.length === 0 ? (
              <tr>
                <td colSpan={6} className="muted">
                  Aucune prorogation enregistrée.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
