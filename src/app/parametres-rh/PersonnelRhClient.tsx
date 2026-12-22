"use client";

import { FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { libelleAffectationPersonnel } from "@/lib/rh-personnel";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import { formatMontantDevise } from "@/lib/currency";

type Axe = { id: string; code: string; libelle: string; type_axe: string };

type Personnel = {
  id: string;
  code: string;
  nom: string;
  fonction: string | null;
  departement: string | null;
  matricule: string | null;
  telephone: string | null;
  actif: boolean;
  salaire_base_jour: string | null;
  salaire_base_mois: string | null;
  indemnite_logement: string | null;
  indemnite_transport: string | null;
  jours_ouvrables_defaut: number;
  devise: string;
  axe_projet_id: string | null;
};

function affectation(projetId: string | null, axes: Axe[]) {
  const projet = axes.find((a) => a.id === projetId);
  return libelleAffectationPersonnel(
    projet ? `${projet.code} — ${projet.libelle}` : ""
  );
}

function deviseFiche(devise: string | null | undefined) {
  return devise === "USD" ? "USD" : "CDF";
}

export function PersonnelRhClient({
  personnel: initial,
  axes,
  canWrite,
}: {
  personnel: Personnel[];
  axes: Axe[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const ajoutRef = useRef<HTMLFormElement>(null);
  const editionRef = useRef<HTMLFormElement>(null);
  const [fiches, setFiches] = useState(initial);
  const [edition, setEdition] = useState<Personnel | null>(null);
  const [ajoutOuvert, setAjoutOuvert] = useState(false);
  const [erreur, setErreur] = useState("");
  const [msg, setMsg] = useState("");
  const tri = useTriTableau(
    fiches,
    (f, cle) => {
      switch (cle) {
        case "code":
          return f.code;
        case "nom":
          return f.nom;
        case "fonction":
          return f.fonction || "";
        case "affectation":
          return affectation(f.axe_projet_id, axes);
        case "salaire":
          return Number(f.salaire_base_mois || 0);
        case "devise":
          return deviseFiche(f.devise);
        default:
          return f.code;
      }
    },
    { salaire: "nombre" }
  );

  function ouvrirAjout() {
    setErreur("");
    setMsg("");
    setEdition(null);
    setAjoutOuvert(true);
    requestAnimationFrame(() => {
      ajoutRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function ouvrirModification(f: Personnel) {
    setErreur("");
    setMsg("");
    setAjoutOuvert(false);
    setEdition(f);
    requestAnimationFrame(() => {
      editionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  async function creer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setErreur("");
    setMsg("");
    const fd = new FormData(form);
    const res = await fetch("/api/rh/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: fd.get("code"),
        nom: fd.get("nom"),
        typeAgent: "agent",
        matricule: fd.get("matricule") || null,
        telephone: fd.get("telephone") || null,
        fonction: fd.get("fonction") || null,
        departement: fd.get("departement") || null,
        axeProjetId: fd.get("axeProjetId") || null,
        salaireBaseJour: fd.get("salaireBaseJour") || null,
        salaireBaseMois: fd.get("salaireBaseMois") || null,
        indemniteLogement: fd.get("indemniteLogement") || 0,
        indemniteTransport: fd.get("indemniteTransport") || 0,
        joursOuvrablesDefaut: fd.get("joursOuvrables") || 26,
        devise: fd.get("devise") || "USD",
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Création de la fiche impossible.");
      return;
    }
    form.reset();
    if (data.agent) {
      setFiches((prev) =>
        [...prev, data.agent].sort((a, b) => a.code.localeCompare(b.code))
      );
    }
    setAjoutOuvert(false);
    setMsg("Personnel enregistré.");
    router.refresh();
  }

  async function sauver(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!edition) return;
    setErreur("");
    setMsg("");
    const fd = new FormData(e.currentTarget);
    const res = await fetch(`/api/rh/agents/${edition.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nom: fd.get("nom"),
        matricule: fd.get("matricule") || null,
        telephone: fd.get("telephone") || null,
        fonction: fd.get("fonction") || null,
        departement: fd.get("departement") || null,
        axeProjetId: fd.get("axeProjetId") || null,
        salaireBaseJour: fd.get("salaireBaseJour")
          ? Number(fd.get("salaireBaseJour"))
          : null,
        salaireBaseMois: fd.get("salaireBaseMois")
          ? Number(fd.get("salaireBaseMois"))
          : null,
        indemniteLogement: Number(fd.get("indemniteLogement") || 0),
        indemniteTransport: Number(fd.get("indemniteTransport") || 0),
        joursOuvrablesDefaut: Number(fd.get("joursOuvrables") || 26),
        devise: fd.get("devise") || edition.devise || "CDF",
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Enregistrement de la fiche impossible.");
      return;
    }
    if (data.agent) {
      setFiches((prev) =>
        prev.map((f) => (f.id === data.agent.id ? { ...f, ...data.agent } : f))
      );
      setEdition(null);
    }
    setMsg("Fiche du personnel enregistrée.");
    router.refresh();
  }

  const projets = axes.filter((a) => a.type_axe === "projet");

  return (
    <div className="panel" id="personnel">
      <div className="panel-head">
        <h2>1. Personnel</h2>
        {canWrite ? (
          <button className="btn" type="button" onClick={ouvrirAjout}>
            Ajouter une fiche
          </button>
        ) : null}
      </div>
      <p className="muted">
        Liste des fiches. <strong>Modifier</strong> est sur chaque ligne.{" "}
        <strong>Ajouter une fiche</strong> est en tête. Devise d’une nouvelle
        fiche : USD. Les fiches déjà en CDF restent en CDF. La paie se fait
        dans <Link href="/rh">RH — paiements des salaires</Link>. Le personnel
        ne s’ajoute pas dans l’Auxiliaire.
      </p>
      {erreur ? <p className="error">{erreur}</p> : null}
      {msg ? <p className="okmsg">{msg}</p> : null}
      <table className="table">
        <thead>
          <tr>
            <ThTri cle="code" tri={tri.tri} onTri={tri.changerTri}>
              Code
            </ThTri>
            <ThTri cle="nom" tri={tri.tri} onTri={tri.changerTri}>
              Nom
            </ThTri>
            <ThTri cle="fonction" tri={tri.tri} onTri={tri.changerTri}>
              Fonction
            </ThTri>
            <ThTri cle="affectation" tri={tri.tri} onTri={tri.changerTri}>
              Affectation
            </ThTri>
            <ThTri cle="salaire" tri={tri.tri} onTri={tri.changerTri}>
              Salaire / mois
            </ThTri>
            <ThTri cle="devise" tri={tri.tri} onTri={tri.changerTri}>
              Devise
            </ThTri>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {tri.lignesTriees.length === 0 ? (
            <tr>
              <td colSpan={7} className="muted">
                Aucun personnel — utilisez Ajouter une fiche, en tête de ce
                bloc.
              </td>
            </tr>
          ) : (
            tri.lignesTriees.map((f) => (
              <tr
                key={f.id}
                style={
                  edition?.id === f.id
                    ? { outline: "2px solid #2f6fed", outlineOffset: "-2px" }
                    : undefined
                }
              >
                <td>{f.code}</td>
                <td>{f.nom}</td>
                <td>{f.fonction || "—"}</td>
                <td>{affectation(f.axe_projet_id, axes)}</td>
                <td className="num">
                  {formatMontantDevise(
                    f.salaire_base_mois,
                    deviseFiche(f.devise)
                  )}
                </td>
                <td>{deviseFiche(f.devise)}</td>
                <td>
                  {canWrite ? (
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => ouvrirModification(f)}
                    >
                      Modifier
                    </button>
                  ) : null}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      {canWrite && edition ? (
        <form
          ref={editionRef}
          className="grid-form"
          onSubmit={sauver}
          style={{ marginTop: "0.75rem" }}
          key={edition.id}
        >
          <h3 style={{ gridColumn: "1 / -1", margin: "0.25rem 0 0" }}>
            Modifier la fiche {edition.code} — {edition.nom}
          </h3>
          <label>
            Code
            <input value={edition.code} readOnly />
          </label>
          <label>
            Nom complet
            <input name="nom" required defaultValue={edition.nom} />
          </label>
          <label>
            Fonction
            <input name="fonction" defaultValue={edition.fonction || ""} />
          </label>
          <label>
            Département
            <input
              name="departement"
              defaultValue={edition.departement || ""}
            />
          </label>
          <label>
            Affectation
            <select name="axeProjetId" defaultValue={edition.axe_projet_id || ""}>
              <option value="">Personnel de l’organisation</option>
              {projets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.libelle}
                </option>
              ))}
            </select>
          </label>
          <label>
            Salaire base / jour
            <input
              name="salaireBaseJour"
              type="number"
              step="0.01"
              min="0"
              defaultValue={edition.salaire_base_jour || ""}
            />
          </label>
          <label>
            Salaire base / mois
            <input
              name="salaireBaseMois"
              type="number"
              step="0.01"
              min="0"
              defaultValue={edition.salaire_base_mois || ""}
            />
          </label>
          <label>
            Devise de paie
            <select
              name="devise"
              defaultValue={deviseFiche(edition.devise)}
            >
              <option value="USD">USD</option>
              <option value="CDF">CDF</option>
            </select>
          </label>
          <label>
            Jours ouvrables
            <input
              name="joursOuvrables"
              type="number"
              min="1"
              defaultValue={edition.jours_ouvrables_defaut || 26}
            />
          </label>
          <label>
            Ind. logement
            <input
              name="indemniteLogement"
              type="number"
              step="0.01"
              min="0"
              defaultValue={edition.indemnite_logement || "0"}
            />
          </label>
          <label>
            Ind. transport
            <input
              name="indemniteTransport"
              type="number"
              step="0.01"
              min="0"
              defaultValue={edition.indemnite_transport || "0"}
            />
          </label>
          <label>
            Matricule
            <input name="matricule" defaultValue={edition.matricule || ""} />
          </label>
          <label>
            Téléphone
            <input name="telephone" defaultValue={edition.telephone || ""} />
          </label>
          <div className="actions">
            <button className="btn" type="submit">
              Enregistrer la fiche
            </button>
            <button
              className="btn secondary"
              type="button"
              onClick={() => setEdition(null)}
            >
              Annuler
            </button>
          </div>
        </form>
      ) : null}

      {canWrite && ajoutOuvert ? (
        <form
          ref={ajoutRef}
          className="grid-form"
          onSubmit={creer}
          style={{ marginTop: "0.75rem" }}
        >
          <h3 style={{ gridColumn: "1 / -1", margin: "0.25rem 0 0" }}>
            Ajouter une fiche
          </h3>
          <label>
            Code
            <input name="code" required placeholder="AG001" />
          </label>
          <label>
            Nom complet
            <input name="nom" required placeholder="Nom Prénom" />
          </label>
          <label>
            Fonction
            <input name="fonction" placeholder="ex. Comptable" />
          </label>
          <label>
            Département
            <input name="departement" placeholder="ex. Finance" />
          </label>
          <label>
            Affectation
            <select name="axeProjetId" defaultValue="">
              <option value="">Personnel de l’organisation</option>
              {projets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.libelle}
                </option>
              ))}
            </select>
          </label>
          <label>
            Salaire base / jour
            <input
              name="salaireBaseJour"
              type="number"
              step="0.01"
              min="0"
              placeholder="0,00"
            />
          </label>
          <label>
            Salaire base / mois
            <input
              name="salaireBaseMois"
              type="number"
              step="0.01"
              min="0"
              placeholder="0,00"
            />
          </label>
          <label>
            Devise de paie
            <select name="devise" defaultValue="USD">
              <option value="USD">USD</option>
              <option value="CDF">CDF</option>
            </select>
          </label>
          <label>
            Jours ouvrables (défaut)
            <input
              name="joursOuvrables"
              type="number"
              min="1"
              defaultValue={26}
            />
          </label>
          <label>
            Ind. logement
            <input
              name="indemniteLogement"
              type="number"
              step="0.01"
              min="0"
              defaultValue={0}
            />
          </label>
          <label>
            Ind. transport
            <input
              name="indemniteTransport"
              type="number"
              step="0.01"
              min="0"
              defaultValue={0}
            />
          </label>
          <label>
            Matricule
            <input name="matricule" />
          </label>
          <label>
            Téléphone
            <input name="telephone" />
          </label>
          <div className="actions">
            <button className="btn" type="submit">
              Enregistrer la nouvelle fiche
            </button>
            <button
              className="btn secondary"
              type="button"
              onClick={() => setAjoutOuvert(false)}
            >
              Annuler
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
