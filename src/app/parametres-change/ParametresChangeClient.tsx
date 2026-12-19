"use client";

import { FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { asFcParUsd, libellePaireTaux } from "@/lib/currency";
import { beginSubmit, endSubmit } from "@/lib/submit-guard";
import { ThTri, useTriTableau } from "@/components/TriTableau";

function formatTaux(n: number | null | undefined): string {
  if (n == null || !(Number(n) > 0)) return "non défini";
  return Number(n).toLocaleString("fr-FR", {
    maximumFractionDigits: 4,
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
  tauxAchatUsd,
  tauxVenteUsd,
  tauxDirectionUsd,
  historique,
  canWrite,
  dateInitiale,
}: {
  tauxAchatUsd: number | null;
  tauxVenteUsd: number | null;
  tauxDirectionUsd: number | null;
  historique: TauxRow[];
  canWrite: boolean;
  dateInitiale: string;
}) {
  const router = useRouter();
  const submitLock = useRef(false);
  const triTaux = useTriTableau(
    historique,
    (r, cle) => {
      switch (cle) {
        case "date":
          return r.date_taux;
        case "nature":
          return libellePaireTaux(r.devise_source, r.devise_cible);
        case "taux":
          return asFcParUsd(Number(r.taux)) ?? 0;
        case "source":
          return r.source_info || "";
        default:
          return "";
      }
    },
    { date: "date", taux: "nombre" }
  );
  const [dateTaux, setDateTaux] = useState(dateInitiale);
  const [achat, setAchat] = useState(
    tauxAchatUsd && tauxAchatUsd > 0 ? String(tauxAchatUsd) : ""
  );
  const [vente, setVente] = useState(
    tauxVenteUsd && tauxVenteUsd > 0 ? String(tauxVenteUsd) : ""
  );
  const [direction, setDirection] = useState(
    tauxDirectionUsd && tauxDirectionUsd > 0
      ? String(tauxDirectionUsd)
      : tauxAchatUsd && tauxAchatUsd > 0
        ? String(tauxAchatUsd)
        : ""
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
      const tAchat = Number(achat);
      const tVente = Number(vente);
      const tDirection = Number(direction || achat);
      if (!(tAchat > 0) || !(tVente > 0) || !(tDirection > 0)) {
        setErreur(
          "Indiquer les taux (achat, vente et direction USD), en FC pour 1 USD, strictement positifs."
        );
        return;
      }
      if (tAchat < 1 || tVente < 1 || tDirection < 1) {
        setErreur(
          "Les taux s’expriment en FC pour 1 USD (ex. 2300 et 2280) — plus de taux inverse."
        );
        return;
      }
      const res = await fetch("/api/taux-change", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateTaux,
          tauxAchatUsd: tAchat,
          tauxVenteUsd: tVente,
          tauxDirectionUsd: tDirection,
          sourceInfo: sourceInfo || "parametre-admin",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Enregistrement refusé.");
        return;
      }
      setOk(
        `Taux validés pour le ${dateTaux} : achat = ${formatTaux(tAchat)} FC / 1 USD ; vente = ${formatTaux(tVente)} FC / 1 USD ; direction = ${formatTaux(tDirection)} FC / 1 USD.`
      );
      router.refresh();
    } finally {
      endSubmit(submitLock, setBusy);
    }
  }

  return (
    <>
      <div className="panel">
        <h2>Taux d’achat, de vente et de direction USD (paramètre admin)</h2>
        <p className="page-sub" style={{ marginTop: 0 }}>
          En vigueur à la saisie — les deux en FC pour 1 USD :
        </p>
        <ul className="page-sub" style={{ marginTop: 0 }}>
          <li>
            <strong>Achat USD</strong> (conversion USD → FC) :{" "}
            {tauxAchatUsd && tauxAchatUsd > 0
              ? `${formatTaux(tauxAchatUsd)} FC pour 1 USD`
              : "non défini"}
          </li>
          <li>
            <strong>Vente USD</strong> (conversion FC → USD) :{" "}
            {tauxVenteUsd && tauxVenteUsd > 0
              ? `${formatTaux(tauxVenteUsd)} FC pour 1 USD`
              : "non défini"}
          </li>
          <li>
            <strong>Taux direction</strong> (règlements salaires, fournisseurs
            et autres paiements dans l’autre devise ou mixte, sans 776) :{" "}
            {tauxDirectionUsd && tauxDirectionUsd > 0
              ? `${formatTaux(tauxDirectionUsd)} FC pour 1 USD`
              : tauxAchatUsd && tauxAchatUsd > 0
                ? `${formatTaux(tauxAchatUsd)} FC pour 1 USD (repli = achat)`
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
              Taux d’achat USD
              <input
                className="num"
                inputMode="decimal"
                required
                placeholder="ex. 2300"
                value={achat}
                onChange={(e) => setAchat(e.target.value)}
              />
              <span className="muted" style={{ fontSize: "0.85em" }}>
                Combien de FC pour 1 USD (achat)
              </span>
            </label>
            <label>
              Taux de vente USD
              <input
                className="num"
                inputMode="decimal"
                required
                placeholder="ex. 2280"
                value={vente}
                onChange={(e) => setVente(e.target.value)}
              />
              <span className="muted" style={{ fontSize: "0.85em" }}>
                Combien de FC pour 1 USD (vente) — valeur distincte, pas un
                calcul auto
              </span>
            </label>
            <label>
              Taux direction
              <input
                className="num"
                inputMode="decimal"
                required
                placeholder="ex. 2300"
                value={direction}
                onChange={(e) => setDirection(e.target.value)}
              />
              <span className="muted" style={{ fontSize: "0.85em" }}>
                FC pour 1 USD — règlements croisés, sans écart de change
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
                {busy ? "Validation…" : "Valider les taux"}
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
              <ThTri cle="date" tri={triTaux.tri} onTri={triTaux.changerTri}>
                Date
              </ThTri>
              <ThTri cle="nature" tri={triTaux.tri} onTri={triTaux.changerTri}>
                Nature
              </ThTri>
              <ThTri
                cle="taux"
                tri={triTaux.tri}
                onTri={triTaux.changerTri}
                className="num"
              >
                FC / 1 USD
              </ThTri>
              <ThTri cle="source" tri={triTaux.tri} onTri={triTaux.changerTri}>
                Source
              </ThTri>
            </tr>
          </thead>
          <tbody>
            {triTaux.lignesTriees.map((r) => {
              const fc = asFcParUsd(Number(r.taux));
              return (
                <tr key={r.id}>
                  <td>{r.date_taux}</td>
                  <td>{libellePaireTaux(r.devise_source, r.devise_cible)}</td>
                  <td className="num">{formatTaux(fc)}</td>
                  <td>{r.source_info || "—"}</td>
                </tr>
              );
            })}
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
