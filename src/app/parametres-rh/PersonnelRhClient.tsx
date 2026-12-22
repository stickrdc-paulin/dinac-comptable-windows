"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { libelleAffectationPersonnel } from "@/lib/rh-personnel";
import { ThTri, useTriTableau } from "@/components/TriTableau";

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
  const [fiches, setFiches] = useState(initial);
  const [edition, setEdition] = useState<Personnel | null>(null);
  const [erreur, setErreur] = useState("");
  const [msg, setMsg] = useState("");
  const tri = useTriTableau(fiches, (f, cle) => {
    switch (cle) {
      case "code":
        return f.code;
      case "nom":
        return f.nom;
      case "fonction":
        return f.fonction || "";
      case "affectation":
        return affectation(f.axe_projet_id, axes);
      case "devise":
        return f.devise || "CDF";
      default:
        return f.code;
    }
  });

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
        devise: fd.get("devise") || "CDF",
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
    <div className="panel">
      <h2>Personnel — fiches</h2>
      <p className="muted">
        Ajouter ou modifier une fiche de personnel se fait ici, ou dans{" "}
        <Link href="/rh">RH — paiements des salaires</Link>. L’Auxiliaire ne
        crée plus de personnel. La paie reste le bulletin, l’ordre et les
        comptes 641 et 421.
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
            <ThTri cle="devise" tri={tri.tri} onTri={tri.changerTri}>
              Devise
            </ThTri>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {tri.lignesTriees.length === 0 ? (
            <tr>
              <td colSpan={6} className="muted">
                Aucun personnel — créez la première fiche ci-dessous.
              </td>
            </tr>
          ) : (
            tri.lignesTriees.map((f) => (
              <tr key={f.id}>
                <td>{f.code}</td>
                <td>{f.nom}</td>
                <td>{f.fonction || "—"}</td>
                <td>{affectation(f.axe_projet_id, axes)}</td>
                <td>{f.devise === "USD" ? "USD" : "CDF"}</td>
                <td>
                  {canWrite ? (
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => setEdition(f)}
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
          className="grid-form"
          onSubmit={sauver}
          style={{ marginTop: "0.75rem" }}
          key={edition.id}
        >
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
              defaultValue={edition.devise === "USD" ? "USD" : "CDF"}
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

      {canWrite ? (
        <form
          className="grid-form"
          onSubmit={creer}
          style={{ marginTop: "0.75rem" }}
        >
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
              placeholder="manuel"
            />
          </label>
          <label>
            Salaire base / mois
            <input
              name="salaireBaseMois"
              type="number"
              step="0.01"
              min="0"
              placeholder="manuel"
            />
          </label>
          <label>
            Devise de paie
            <select name="devise" defaultValue="CDF">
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
              Ajouter le personnel
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
