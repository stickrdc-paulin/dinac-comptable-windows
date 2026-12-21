"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AXE_BAILLEUR_DINAC_CODE,
  AXE_BAILLEUR_UNESCO_CODE,
} from "@/lib/axes-constants";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import { BoutonCsv } from "@/components/BoutonCsv";

type Axe = {
  id: string;
  code: string;
  libelle: string;
  type_axe: string;
  actif: boolean;
};

type Lien = { axe_projet_id: string; axe_bailleur_id: string };

function codeProtege(code: string) {
  return code === AXE_BAILLEUR_DINAC_CODE || code === AXE_BAILLEUR_UNESCO_CODE;
}

export function ParametresBailleursClient({
  bailleurs: initial,
  projets,
  liens: liensInit,
  canWrite,
}: {
  bailleurs: Axe[];
  projets: Axe[];
  liens: Lien[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [bailleurs, setBailleurs] = useState(initial);
  const [liens, setLiens] = useState(liensInit);
  const [editId, setEditId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [libelle, setLibelle] = useState("");
  const [actif, setActif] = useState(true);
  const [msg, setMsg] = useState("");
  const [erreur, setErreur] = useState("");
  const [busy, setBusy] = useState(false);
  const [recherche, setRecherche] = useState("");

  useEffect(() => {
    setBailleurs(initial);
  }, [initial]);
  useEffect(() => {
    setLiens(liensInit);
  }, [liensInit]);

  const projetsParBailleur = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const l of liens) {
      const projet = projets.find((p) => p.id === l.axe_projet_id);
      if (!projet) continue;
      const liste = map.get(l.axe_bailleur_id) || [];
      liste.push(projet.code);
      map.set(l.axe_bailleur_id, liste);
    }
    return map;
  }, [liens, projets]);

  const filtres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return bailleurs;
    return bailleurs.filter((b) =>
      [b.code, b.libelle, b.actif ? "oui" : "non"]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [bailleurs, recherche]);

  const tri = useTriTableau(filtres, (b, cle) => {
    switch (cle) {
      case "code":
        return b.code;
      case "libelle":
        return b.libelle;
      case "projets":
        return (projetsParBailleur.get(b.id) || []).join(", ");
      case "actif":
        return b.actif;
      default:
        return "";
    }
  });

  const editProtege =
    editId != null &&
    bailleurs.some((b) => b.id === editId && codeProtege(b.code));

  function resetForm() {
    setEditId(null);
    setCode("");
    setLibelle("");
    setActif(true);
  }

  function charger(b: Axe) {
    setEditId(b.id);
    setCode(b.code);
    setLibelle(b.libelle);
    setActif(b.actif);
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
          typeAxe: "bailleur",
          id: editId || undefined,
          code,
          libelle,
          actif,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Échec enregistrement.");
        return;
      }
      if (Array.isArray(data.axes)) setBailleurs(data.axes);
      if (Array.isArray(data.projet_bailleurs)) setLiens(data.projet_bailleurs);
      setMsg(editId ? "Bailleur mis à jour." : "Bailleur créé.");
      resetForm();
      router.refresh();
    } catch {
      setErreur("Erreur réseau.");
    } finally {
      setBusy(false);
    }
  }

  async function desactiverOuSupprimer(b: Axe) {
    if (!canWrite || busy) return;
    const ok = confirm(
      codeProtege(b.code)
        ? `Désactiver ${b.code} ? Le code est conservé (réactivable).`
        : `Retirer ${b.code} — ${b.libelle} ? S’il est déjà utilisé, il sera seulement désactivé.`
    );
    if (!ok) return;
    setBusy(true);
    setErreur("");
    try {
      const res = await fetch("/api/axes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delete",
          typeAxe: "bailleur",
          id: b.id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Échec.");
        return;
      }
      if (Array.isArray(data.axes)) setBailleurs(data.axes);
      if (Array.isArray(data.projet_bailleurs)) setLiens(data.projet_bailleurs);
      if (editId === b.id) resetForm();
      setMsg(
        data.mode === "desactive"
          ? "Bailleur désactivé (conservé pour l’historique)."
          : "Bailleur supprimé."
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
        <h2>Rôle des bailleurs</h2>
        <ol className="page-sub" style={{ margin: 0, paddingLeft: "1.25rem" }}>
          <li>
            Un bailleur se crée ici, puis se rattache à un ou plusieurs projets
            dans <Link href="/parametres-projets">Paramètres → Projets</Link>.
          </li>
          <li>
            Aucun projet n’est opérationnel sans bailleur : la saisie des
            écritures refuse un projet sans rattachement.
          </li>
          <li>
            <strong>BAIL-DINAC</strong> porte les fonds propres. DINAC reste
            l’exécutant et figure parmi les bailleurs.
          </li>
          <li>
            <strong>BAIL-UNESCO</strong> et <strong>BAIL-DINAC</strong> gardent
            leur code.
          </li>
        </ol>
      </div>

      {canWrite ? (
        <form className="panel" onSubmit={soumettre}>
          <h2>{editId ? "Modifier le bailleur" : "Nouveau bailleur"}</h2>
          <div className="grid-form">
            <label>
              Code
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                maxLength={40}
                placeholder="BAIL-EXEMPLE"
                disabled={editProtege}
              />
            </label>
            <label>
              Libellé
              <input
                value={libelle}
                onChange={(e) => setLibelle(e.target.value)}
                required
                maxLength={200}
                placeholder="Nom du bailleur"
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
            Lecture seule — seul l’ordonnateur ou le validateur peut créer ou
            modifier les bailleurs.
          </p>
        </div>
      )}

      <div className="panel">
        <h2>Liste des bailleurs</h2>
        <p className="no-print">
          <BoutonImprimer label="Imprimer les bailleurs" />{" "}
          <label>
            Rechercher{" "}
            <input
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Code ou libellé"
            />
          </label>{" "}
          <BoutonCsv
            label="Exporter les bailleurs CSV"
            nomFichier="bailleurs.csv"
            entetes={["code", "libelle", "projets", "actif"]}
            lignes={tri.lignesTriees.map((b) => [
              b.code,
              b.libelle,
              (projetsParBailleur.get(b.id) || []).join(" "),
              b.actif ? "oui" : "non",
            ])}
          />
        </p>
        <table className="table">
          <thead>
            <tr>
              <ThTri cle="code" tri={tri.tri} onTri={tri.changerTri}>
                Code
              </ThTri>
              <ThTri cle="libelle" tri={tri.tri} onTri={tri.changerTri}>
                Libellé
              </ThTri>
              <ThTri cle="projets" tri={tri.tri} onTri={tri.changerTri}>
                Projets
              </ThTri>
              <ThTri cle="actif" tri={tri.tri} onTri={tri.changerTri}>
                Actif
              </ThTri>
              {canWrite ? <th></th> : null}
            </tr>
          </thead>
          <tbody>
            {tri.lignesTriees.map((b) => (
              <tr key={b.id}>
                <td>
                  {b.code}
                  {b.code === AXE_BAILLEUR_DINAC_CODE ? (
                    <span className="muted"> · fonds propres</span>
                  ) : null}
                </td>
                <td>{b.libelle}</td>
                <td>{(projetsParBailleur.get(b.id) || []).join(", ") || "—"}</td>
                <td>{b.actif ? "oui" : "non"}</td>
                {canWrite ? (
                  <td>
                    <button
                      className="btn secondary"
                      type="button"
                      onClick={() => charger(b)}
                      disabled={busy}
                    >
                      Modifier
                    </button>{" "}
                    <button
                      className="btn secondary"
                      type="button"
                      onClick={() => desactiverOuSupprimer(b)}
                      disabled={busy}
                    >
                      {codeProtege(b.code) || !b.actif ? "Désactiver" : "Retirer"}
                    </button>
                  </td>
                ) : null}
              </tr>
            ))}
            {bailleurs.length === 0 ? (
              <tr>
                <td colSpan={canWrite ? 5 : 4} className="muted">
                  Aucun bailleur — créez-en un. DINAC et UNESCO se créent au
                  démarrage.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
