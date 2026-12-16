"use client";

import { FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { beginSubmit, endSubmit } from "@/lib/submit-guard";

/** Affiche correctement les petits taux (ex. CDF → USD ≈ 0,000351). */
function formatTaux(n: number | null | undefined): string {
  if (n == null || !(Number(n) > 0)) return "non défini";
  return Number(n).toLocaleString("fr-FR", {
    maximumFractionDigits: 8,
    minimumFractionDigits: 0,
  });
}

type TauxRow = {
  id: string;
  date_taux: string;
  devise_source: string;
  devise_cible: string;
  taux: string;
  source_info: string | null;
};

export function ParametresChangeClient({
  tauxUsdCdf,
  tauxCdfUsd,
  historique,
  canWrite,
  dateInitiale,
}: {
  tauxUsdCdf: number | null;
  tauxCdfUsd: number | null;
  historique: TauxRow[];
  canWrite: boolean;
  dateInitiale: string;
}) {
  const router = useRouter();
  const submitLock = useRef(false);
  const [dateTaux, setDateTaux] = useState(dateInitiale);
  const [usdCdf, setUsdCdf] = useState(
    tauxUsdCdf && tauxUsdCdf > 0 ? String(tauxUsdCdf) : ""
  );
  const [cdfUsd, setCdfUsd] = useState(
    tauxCdfUsd && tauxCdfUsd > 0 ? String(tauxCdfUsd) : ""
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
      const tUsd = Number(usdCdf);
      const tCdf = Number(cdfUsd);
      if (!(tUsd > 0) || !(tCdf > 0)) {
        setErreur(
          "Indiquer les deux taux (USD → CDF et CDF → USD), strictement positifs."
        );
        return;
      }
      const res = await fetch("/api/taux-change", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateTaux,
          tauxUsdCdf: tUsd,
          tauxCdfUsd: tCdf,
          sourceInfo: sourceInfo || "parametre-admin",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Enregistrement refusé.");
        return;
      }
      setOk(
        `Taux validés pour le ${dateTaux} : USD → CDF = ${formatTaux(tUsd)} ; CDF → USD = ${formatTaux(tCdf)}.`
      );
      router.refresh();
    } finally {
      endSubmit(submitLock, setBusy);
    }
  }

  return (
    <>
      <div className="panel">
        <h2>Deux taux du jour (paramètre admin)</h2>
        <p className="page-sub" style={{ marginTop: 0 }}>
          En vigueur à la saisie :
        </p>
        <ul className="page-sub" style={{ marginTop: 0 }}>
          <li>
            <strong>USD → CDF</strong> (payer / convertir une dépense USD en
            CDF) :{" "}
            {tauxUsdCdf && tauxUsdCdf > 0
              ? `${formatTaux(tauxUsdCdf)} CDF pour 1 USD`
              : "non défini"}
          </li>
          <li>
            <strong>CDF → USD</strong> (taux inverse) :{" "}
            {tauxCdfUsd && tauxCdfUsd > 0
              ? `${formatTaux(tauxCdfUsd)} USD pour 1 CDF`
              : "non défini"}
          </li>
        </ul>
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
                value={usdCdf}
                onChange={(e) => setUsdCdf(e.target.value)}
              />
              <span className="muted" style={{ fontSize: "0.85em" }}>
                Combien de CDF pour 1 USD
              </span>
            </label>
            <label>
              Taux CDF → USD
              <input
                className="num"
                inputMode="decimal"
                required
                placeholder="ex. 0,000351"
                value={cdfUsd}
                onChange={(e) => setCdfUsd(e.target.value)}
              />
              <span className="muted" style={{ fontSize: "0.85em" }}>
                Combien d’USD pour 1 CDF (valeur distincte, pas un calcul auto)
              </span>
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
                {busy ? "Validation…" : "Valider les deux taux"}
              </button>
            </div>
          </form>
        ) : (
          <p className="muted">
            Consultation seule — seul l’ordonnateur peut fixer et valider ces
            deux paramètres.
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
                <td className="num">{formatTaux(Number(r.taux))}</td>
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
