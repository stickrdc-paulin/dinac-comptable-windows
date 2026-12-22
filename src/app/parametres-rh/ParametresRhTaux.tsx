"use client";

import { FormEvent, useEffect, useState } from "react";
import type { RhTauxPaie } from "@/lib/rh-paie-rdc";

export function ParametresRhTaux({ canAdmin }: { canAdmin: boolean }) {
  const [taux, setTaux] = useState<RhTauxPaie | null>(null);
  const [msg, setMsg] = useState("");
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    fetch("/api/rh/taux")
      .then((r) => r.json())
      .then((d) => setTaux(d.taux || null))
      .catch(() => setErreur("Lecture des taux impossible."));
  }, []);

  async function sauver(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErreur("");
    setMsg("");
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/rh/taux", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cnssSalarie: Number(fd.get("cnssSalarie")),
        cnssEmployeur: Number(fd.get("cnssEmployeur")),
        inpp: Number(fd.get("inpp")),
        onem: Number(fd.get("onem")),
        assietteHorsIndemnites: fd.get("assiette") === "on",
        irppPlafondPct: Number(fd.get("irppPlafondPct")),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Enregistrement refusé.");
      return;
    }
    setTaux(data.taux);
    setMsg("Taux enregistrés.");
  }

  if (!taux) {
    return (
      <div className="panel" id="references">
        <h2>4. Références — taux et barèmes RDC</h2>
        <p className="muted">Chargement des taux…</p>
      </div>
    );
  }

  return (
    <div className="panel" id="references">
      <h2>4. Références — taux et barèmes RDC</h2>
      <p className="muted">
        CNSS, INPP, ONEM et IRPP. Ces références servent au calcul de la paie.
        La paie se fait dans RH — paiements des salaires.
      </p>
      {erreur ? <p className="error">{erreur}</p> : null}
      {msg ? <p className="okmsg">{msg}</p> : null}
      <p className="muted">
        CNSS, ONEM et IRPP suivent les textes officiels. L’INPP reste
        paramétrable tant que l’arrêté 2025 n’est pas relu en entier. Taux
        saisis en décimal (0,05 = 5 %) ou en pourcentage (5 = 5 %).
      </p>
      <ul className="muted">
        {Object.entries(taux.sources).map(([k, v]) => (
          <li key={k}>
            <strong>{k}</strong> — {v}
          </li>
        ))}
      </ul>
      <ul>
        {taux.incertitudes.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      <p>
        Barème IRPP annuel DGI : 3 % jusqu’à 1 944 000 CDF ; 15 % jusqu’à
        21 600 000 ; 30 % jusqu’à 43 200 000 ; 40 % au-delà. Plafond{" "}
        {(taux.irppPlafondPct * 100).toFixed(0)} % de la base.
      </p>
      {canAdmin ? (
        <form className="grid-form" onSubmit={sauver}>
          <label>
            CNSS salarié
            <input
              name="cnssSalarie"
              type="number"
              step="0.0001"
              defaultValue={taux.cnssSalarie}
            />
          </label>
          <label>
            CNSS employeur
            <input
              name="cnssEmployeur"
              type="number"
              step="0.0001"
              defaultValue={taux.cnssEmployeur}
            />
          </label>
          <label>
            INPP
            <input name="inpp" type="number" step="0.0001" defaultValue={taux.inpp} />
          </label>
          <label>
            ONEM
            <input name="onem" type="number" step="0.0001" defaultValue={taux.onem} />
          </label>
          <label>
            Plafond IRPP
            <input
              name="irppPlafondPct"
              type="number"
              step="0.01"
              defaultValue={taux.irppPlafondPct}
            />
          </label>
          <label>
            <input
              name="assiette"
              type="checkbox"
              defaultChecked={taux.assietteHorsIndemnites}
            />{" "}
            Assiette hors logement et transport
          </label>
          <div className="actions">
            <button className="btn" type="submit">
              Enregistrer les taux
            </button>
          </div>
        </form>
      ) : (
        <p className="muted">Consultation seule. Modification réservée à l’admin.</p>
      )}
    </div>
  );
}
