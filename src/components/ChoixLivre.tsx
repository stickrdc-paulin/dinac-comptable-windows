"use client";

import { useState } from "react";
import { LIVRE_LABELS, type LivreCode } from "@/lib/livres";

type Props = {
  livre: LivreCode;
  peutChoisir: boolean;
};

export function ChoixLivre({ livre, peutChoisir }: Props) {
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState("");

  async function choisir(suivant: LivreCode) {
    if (!peutChoisir || suivant === livre || busy) return;
    setBusy(true);
    setErreur("");
    try {
      const res = await fetch("/api/auth/livre", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ livre: suivant }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(String(data.erreur || "Le livre n’a pas pu être changé."));
        setBusy(false);
        return;
      }
      window.location.reload();
    } catch {
      setErreur("Le livre n’a pas pu être changé.");
      setBusy(false);
    }
  }

  return (
    <div className="choix-livre" data-livre={livre}>
      <span
        className={`livre-chip ${livre === "reel" ? "livre-chip-reel" : "livre-chip-exercice"}`}
        title={
          livre === "reel"
            ? "Les écritures, journaux, trésorerie, balance et bilan sont ceux du livre réel."
            : "Les écritures, journaux, trésorerie, balance et bilan sont ceux du livre d’exercice."
        }
      >
        {LIVRE_LABELS[livre]}
      </span>
      {peutChoisir ? (
        <div className="choix-livre-boutons" role="group" aria-label="Choix du livre">
          <button
            type="button"
            className={`btn secondary ${livre === "exercice" ? "actif" : ""}`}
            disabled={busy || livre === "exercice"}
            onClick={() => void choisir("exercice")}
          >
            S’exercer en démo
          </button>
          <button
            type="button"
            className={`btn secondary ${livre === "reel" ? "actif" : ""}`}
            disabled={busy || livre === "reel"}
            onClick={() => void choisir("reel")}
          >
            Écritures réelles
          </button>
        </div>
      ) : (
        <span className="muted choix-livre-note">Compte démo · exercice seulement</span>
      )}
      {erreur ? <span className="choix-livre-erreur">{erreur}</span> : null}
    </div>
  );
}
