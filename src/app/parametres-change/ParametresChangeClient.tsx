"use client";

import { FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { beginSubmit, endSubmit } from "@/lib/submit-guard";

type TauxRow = {
  id: string;
  date_taux: string;
  devise_source: string;
  devise_cible: string;
  taux: string;
  source_info: string | null;
};

export function ParametresChangeClient({
  tauxDuJour,
  historique,
  canWrite,
  dateInitiale,
}: {
  tauxDuJour: number | null;
  historique: TauxRow[];
  canWrite: boolean;
  dateInitiale: string;
}) {
  const router = useRouter();
  const submitLock = useRef(false);
  const [dateTaux, setDateTaux] = useState(dateInitiale);
  const [taux, setTaux] = useState(
    tauxDuJour && tauxDuJour > 0 ? String(tauxDuJour) : ""
  );
  const [sourceInfo, setSourceInfo] = useState("parametre-admin");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState("");
  const [ok, setOk] = useState("");

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    if (!beginSubmit(submitLock)) return;
    setErreur("");
    setOk("");
    setBusy(true);
    try {
      const t = Number(taux);
      if (!(t > 0)) {
        setErreur("Indiquer un taux strictement positif.");
        return;
      }
      const res = await fetch("/api/taux-change", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateTaux,
          deviseSource: "USD",
          deviseCible: "CDF",
          taux: t,
          sourceInfo: sourceInfo || "parametre-admin",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Enregistrement refusé.");
        return;
      }
      setOk(
        `Taux USD → CDF enregistré : ${t} pour le ${dateTaux}. Il s’applique automatiquement à la saisie.`
      );
      router.refresh();
    } finally {
      endSubmit(submitLock, setBusy);
    }
  }

  return (
    <>
      <div className="panel">
        <h2>Taux du jour (USD → CDF)</h2>
        <p className="page-sub" style={{ marginTop: 0 }}>
          Valeur en vigueur pour les conversions à la saisie :{" "}
          <strong>
            {tauxDuJour && tauxDuJour > 0
              ? `${tauxDuJour.toLocaleString("fr-FR")} CDF pour 1 USD`
              : "non défini"}
          </strong>
          .
        </p>
        {canWrite ? (
          <form className="grid-form" onSubmit={enregistrer}>
            <label>
              Date d’effet
              <input
                type="date"
                required
                value={dateTaux}
                onChange={(e) => setDateTaux(e.target.value)}
              />
            </label>
            <label>
              Taux USD → CDF
              <input
                className="num"
                inputMode="decimal"
                required
                placeholder="ex. 2850"
                value={taux}
                onChange={(e) => setTaux(e.target.value)}
              />
            </label>
            <label>
              Source / note
              <input
                value={sourceInfo}
                onChange={(e) => setSourceInfo(e.target.value)}
                placeholder="ex. BCC / banque locale"
              />
            </label>
            <div className="actions" style={{ alignSelf: "end" }}>
              <button className="btn" type="submit" disabled={busy}>
                {busy ? "Enregistrement…" : "Enregistrer le taux"}
              </button>
            </div>
          </form>
        ) : (
          <p className="muted">
            Consultation seule — seuls l’ordonnateur et le validateur peuvent
            modifier ce paramètre.
          </p>
        )}
        {erreur ? <p className="error">{erreur}</p> : null}
        {ok ? <p className="muted">{ok}</p> : null}
      </div>

      <div className="panel">
        <h2>Historique</h2>
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Paire</th>
              <th className="num">Taux</th>
              <th>Source</th>
            </tr>
          </thead>
          <tbody>
            {historique.map((r) => (
              <tr key={r.id}>
                <td>{r.date_taux}</td>
                <td>
                  {r.devise_source} → {r.devise_cible}
                </td>
                <td className="num">{Number(r.taux).toLocaleString("fr-FR")}</td>
                <td>{r.source_info || "—"}</td>
              </tr>
            ))}
            {historique.length === 0 ? (
              <tr>
                <td colSpan={4} className="muted">
                  Aucun taux enregistré.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
