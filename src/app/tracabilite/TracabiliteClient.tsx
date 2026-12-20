"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import { BoutonImprimer } from "@/components/BoutonImprimer";

type Row = {
  id: number;
  action: string;
  entite: string;
  entite_id: string | null;
  cree_le: string;
  login: string | null;
};

export function TracabiliteClient({
  rows,
  action,
  entite,
  login,
  debut,
  fin,
  actions,
  entites,
  logins,
}: {
  rows: Row[];
  action: string;
  entite: string;
  login: string;
  debut: string;
  fin: string;
  actions: string[];
  entites: string[];
  logins: string[];
}) {
  const router = useRouter();
  const [recherche, setRecherche] = useState("");
  const rowsFiltrees = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.cree_le, r.login || "", r.action, r.entite, r.entite_id || ""]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [rows, recherche]);
  const tri = useTriTableau(
    rowsFiltrees,
    (r, cle) => {
      switch (cle) {
        case "date":
          return r.cree_le;
        case "utilisateur":
          return r.login || "";
        case "action":
          return r.action;
        case "entite":
          return r.entite;
        case "ref":
          return r.entite_id || "";
        default:
          return "";
      }
    },
    { date: "date" }
  );

  function apply(form: HTMLFormElement) {
    const fd = new FormData(form);
    const q = new URLSearchParams();
    for (const key of ["action", "entite", "login", "debut", "fin"] as const) {
      const v = String(fd.get(key) || "");
      if (v) q.set(key, v);
    }
    router.push(`/tracabilite?${q.toString()}`);
  }

  return (
    <>
      <div className="panel">
        <form
          className="filters"
          onSubmit={(e) => {
            e.preventDefault();
            apply(e.currentTarget);
          }}
        >
          <label>
            Action
            <select name="action" defaultValue={action}>
              <option value="">Toutes</option>
              {actions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <label>
            Entité
            <select name="entite" defaultValue={entite}>
              <option value="">Toutes</option>
              {entites.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <label>
            Utilisateur
            <select name="login" defaultValue={login}>
              <option value="">Tous</option>
              {logins.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <label>
            Du
            <input type="date" name="debut" defaultValue={debut} />
          </label>
          <label>
            Au
            <input type="date" name="fin" defaultValue={fin} />
          </label>
          <button className="btn" type="submit">
            Filtrer
          </button>
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              window.location.href = "/api/export/audit";
            }}
          >
            Export CSV
          </button>
        </form>
        <p className="no-print">
          <BoutonImprimer label="Imprimer la traçabilité" />{" "}
          <label>
            Rechercher{" "}
            <input
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Date, utilisateur, action ou entité"
            />
          </label>
        </p>
      </div>
      <div className="panel">
        <table className="table">
          <thead>
            <tr>
              <ThTri cle="date" tri={tri.tri} onTri={tri.changerTri}>
                Date
              </ThTri>
              <ThTri cle="utilisateur" tri={tri.tri} onTri={tri.changerTri}>
                Utilisateur
              </ThTri>
              <ThTri cle="action" tri={tri.tri} onTri={tri.changerTri}>
                Action
              </ThTri>
              <ThTri cle="entite" tri={tri.tri} onTri={tri.changerTri}>
                Entité
              </ThTri>
              <ThTri cle="ref" tri={tri.tri} onTri={tri.changerTri}>
                Réf.
              </ThTri>
            </tr>
          </thead>
          <tbody>
            {tri.lignesTriees.map((r) => (
              <tr key={r.id}>
                <td>{r.cree_le}</td>
                <td>{r.login || "—"}</td>
                <td>{r.action}</td>
                <td>{r.entite}</td>
                <td>
                  {r.entite_id ? `${String(r.entite_id).slice(0, 8)}…` : "—"}
                </td>
              </tr>
            ))}
            {rowsFiltrees.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted">
                  Aucun événement pour ce filtre.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
