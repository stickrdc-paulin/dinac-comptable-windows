"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AXE_PROJET_SEED_CODE } from "@/lib/axes-constants";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import { BoutonCsv } from "@/components/BoutonCsv";

type AxeProjet = {
  id: string;
  code: string;
  libelle: string;
  type_axe: string;
  actif: boolean;
};

type LienProjetBailleur = {
  axe_projet_id: string;
  axe_bailleur_id: string;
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
  canWrite,
  exerciceCode,
}: {
  axes: AxeProjet[];
  soldes: Record<string, SoldesFonds>;
  bailleurs: AxeProjet[];
  liens: LienProjetBailleur[];
  canWrite: boolean;
  exerciceCode: string;
}) {
  const router = useRouter();
  const [axes, setAxes] = useState(initial);
  const [soldes, setSoldes] = useState(soldesInitial);
  const [liens, setLiens] = useState(liensInit);
  const [editId, setEditId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [libelle, setLibelle] = useState("");
  const [actif, setActif] = useState(true);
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
    setBailleurIds([]);
  }

  function charger(a: AxeProjet) {
    setEditId(a.id);
    setCode(a.code);
    setLibelle(a.libelle);
    setActif(a.actif);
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
            <strong>CDF</strong> et <strong>USD</strong> (pas de contrevaleur).
            Le garde-fou de saisie reste en contrevaleur CDF. Le budget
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
          <li>
            Le projet <strong>{AXE_PROJET_SEED_CODE}</strong> (DINAC) est
            protégé : libellé et statut modifiables, code fixe.
          </li>
          <li>
            Un projet actif doit être rattaché à au moins un bailleur. Les
            bailleurs se créent dans{" "}
            <Link href="/parametres-bailleurs">Paramètres → Bailleurs</Link>.
            Les fonds propres passent par <strong>BAIL-DINAC</strong>.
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
              "recus_cdf",
              "recus_usd",
              "utilises_cdf",
              "utilises_usd",
              "dispo_cdf",
              "dispo_usd",
              "actif",
            ]}
            lignes={triProjets.lignesTriees.map((a) => {
              const n = soldesOf(soldes, a.id).natif;
              return [
                a.code,
                a.libelle,
                money(n?.recusCdf ?? 0, "CDF"),
                money(n?.recusUsd ?? 0, "USD"),
                money(n?.utilisesCdf ?? 0, "CDF"),
                money(n?.utilisesUsd ?? 0, "USD"),
                money(n?.disponibleCdf ?? 0, "CDF"),
                money(n?.disponibleUsd ?? 0, "USD"),
                a.actif ? "oui" : "non",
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
                cle="recusCdf"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
                className="num"
              >
                Reçus CDF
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
                cle="utilisesCdf"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
                className="num"
              >
                Utilisés CDF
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
                cle="dispoCdf"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
                className="num"
              >
                Dispo CDF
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
                cle="actif"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
              >
                Actif
              </ThTri>
              {canWrite ? <th></th> : null}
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
                  <td className="num" title={s.sourceDecaisses}>
                    {money(n?.recusCdf ?? 0, "CDF")}
                  </td>
                  <td className="num">{money(n?.recusUsd ?? 0, "USD")}</td>
                  <td className="num">{money(n?.utilisesCdf ?? 0, "CDF")}</td>
                  <td className="num">{money(n?.utilisesUsd ?? 0, "USD")}</td>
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
                  <td
                    className="num"
                    style={{
                      color: (n?.disponibleUsd ?? 0) < 0 ? "#8b2e2e" : undefined,
                      fontWeight: 600,
                    }}
                  >
                    {money(n?.disponibleUsd ?? 0, "USD")}
                  </td>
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
              );
            })}
            {axes.length === 0 ? (
              <tr>
                <td colSpan={canWrite ? 11 : 10} className="muted">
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
