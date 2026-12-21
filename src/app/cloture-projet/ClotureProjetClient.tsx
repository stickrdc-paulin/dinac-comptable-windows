"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import { formatMontantDevise } from "@/lib/currency";
import type { EtatClotureProjet } from "@/lib/cloture-projet";

function money(n: number, devise: "USD" | "CDF") {
  return formatMontantDevise(n, devise);
}

export function ClotureProjetClient({
  projets,
  initial,
  canClose,
}: {
  projets: {
    id: string;
    code: string;
    libelle: string;
    clos: boolean;
    dateFin: string;
    dateCloture: string;
  }[];
  initial: EtatClotureProjet;
  canClose: boolean;
}) {
  const router = useRouter();
  const [etat, setEtat] = useState(initial);
  const [projetId, setProjetId] = useState(initial.projet?.id || projets[0]?.id || "");
  const [dateCloture, setDateCloture] = useState(
    initial.projet?.dateCloture || initial.projet?.dateFin || ""
  );
  const [confirmation, setConfirmation] = useState("");
  const [erreur, setErreur] = useState("");
  const [busy, setBusy] = useState(false);

  const triSoldes = useTriTableau(etat.soldes, (s, cle) => {
    switch (cle) {
      case "numero":
        return s.numero;
      case "libelle":
        return s.libelle;
      case "devise":
        return s.devise === "USD" ? 0 : 1;
      case "debit":
        return s.debit;
      case "credit":
        return s.credit;
      case "solde":
        return s.solde;
      default:
        return "";
    }
  });
  const triFonds = useTriTableau(etat.fondsNonConsommes, (f, cle) => {
    switch (cle) {
      case "compte":
        return f.compte;
      case "usd":
        return f.usd;
      case "cdf":
        return f.cdf;
      default:
        return "";
    }
  });
  const triPieces = useTriTableau(etat.piecesProposees, (p, cle) => {
    switch (cle) {
      case "devise":
        return p.devise === "USD" ? 0 : 1;
      case "debit":
        return p.debitNumero;
      case "credit":
        return p.creditNumero;
      case "montant":
        return p.montant;
      default:
        return "";
    }
  });

  async function charger(id: string, date: string) {
    const res = await fetch(
      `/api/cloture-projet?projet=${encodeURIComponent(id)}&date=${encodeURIComponent(date)}`,
      { credentials: "include" }
    );
    const data = await res.json().catch(() => ({}));
    if (data.etat) setEtat(data.etat);
  }

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    if (!canClose || busy) return;
    setBusy(true);
    setErreur("");
    try {
      const res = await fetch("/api/cloture-projet", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          axeProjetId: projetId,
          dateCloture,
          confirmation,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Clôture refusée.");
        return;
      }
      if (data.etat) setEtat(data.etat);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="panel">
        <label>
          Projet{" "}
          <select
            value={projetId}
            onChange={(e) => {
              const id = e.target.value;
              setProjetId(id);
              const p = projets.find((x) => x.id === id);
              const date =
                (p?.clos && p.dateCloture) || p?.dateFin || dateCloture;
              setDateCloture(date);
              void charger(id, date);
            }}
          >
            {projets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.libelle}
                {p.clos ? " (clos)" : ""}
              </option>
            ))}
          </select>
        </label>{" "}
        <label>
          Date de clôture{" "}
          <input
            type="date"
            value={dateCloture}
            onChange={(e) => {
              setDateCloture(e.target.value);
              void charger(projetId, e.target.value);
            }}
          />
        </label>
        {etat.projet ? (
          <p className="muted">
            Ouverture {etat.projet.dateOuverture || "à saisir"} · préparation{" "}
            {etat.projet.dateDebutPreparation || "à saisir"} · exécution{" "}
            {etat.projet.dateDebutExecution || "à saisir"} · fin{" "}
            {etat.projet.dateFin || "à saisir"}
            {etat.projet.clos ? " · clos" : ""}
          </p>
        ) : null}
        {etat.alertes.map((a) => (
          <p key={a}>{a}</p>
        ))}
      </div>

      <div className="panel">
        <h2>Soldes du projet</h2>
        <table className="table">
          <thead>
            <tr>
              <ThTri cle="numero" tri={triSoldes.tri} onTri={triSoldes.changerTri}>Compte</ThTri>
              <ThTri cle="libelle" tri={triSoldes.tri} onTri={triSoldes.changerTri}>Libellé</ThTri>
              <ThTri cle="devise" tri={triSoldes.tri} onTri={triSoldes.changerTri}>Devise</ThTri>
              <ThTri cle="debit" tri={triSoldes.tri} onTri={triSoldes.changerTri} className="num">Débit</ThTri>
              <ThTri cle="credit" tri={triSoldes.tri} onTri={triSoldes.changerTri} className="num">Crédit</ThTri>
              <ThTri cle="solde" tri={triSoldes.tri} onTri={triSoldes.changerTri} className="num">Solde</ThTri>
            </tr>
          </thead>
          <tbody>
            {triSoldes.lignesTriees.map((s) => (
              <tr key={`${s.numero}-${s.devise}`}>
                <td>{s.numero}</td>
                <td>{s.libelle}</td>
                <td>{s.devise}</td>
                <td className="num">{money(s.debit, s.devise)}</td>
                <td className="num">{money(s.credit, s.devise)}</td>
                <td className="num">{money(s.solde, s.devise)}</td>
              </tr>
            ))}
            {etat.soldes.length === 0 ? (
              <tr>
                <td colSpan={6}>Aucun mouvement. {money(0, "USD")} · {money(0, "CDF")}</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="panel">
        <h2>Fonds non consommés</h2>
        <table className="table">
          <thead>
            <tr>
              <ThTri cle="compte" tri={triFonds.tri} onTri={triFonds.changerTri}>Compte</ThTri>
              <ThTri cle="usd" tri={triFonds.tri} onTri={triFonds.changerTri} className="num">USD</ThTri>
              <ThTri cle="cdf" tri={triFonds.tri} onTri={triFonds.changerTri} className="num">CDF</ThTri>
            </tr>
          </thead>
          <tbody>
            {triFonds.lignesTriees.map((f) => (
              <tr key={f.compte}>
                <td>{f.compte}</td>
                <td className="num">{money(f.usd, "USD")}</td>
                <td className="num">{money(f.cdf, "CDF")}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          Engagements ouverts : {money(etat.engagements.usd, "USD")} ·{" "}
          {money(etat.engagements.cdf, "CDF")}
        </p>
      </div>

      <div className="panel">
        <h2>Pièces proposées</h2>
        <p className="muted">
          Chaque pièce équilibre une seule devise. Rien n’est converti. Les
          pièces sont écrites dans le journal OD, même canal que la Saisie des
          écritures.
        </p>
        <table className="table">
          <thead>
            <tr>
              <ThTri cle="devise" tri={triPieces.tri} onTri={triPieces.changerTri}>Devise</ThTri>
              <ThTri cle="debit" tri={triPieces.tri} onTri={triPieces.changerTri}>Débit</ThTri>
              <ThTri cle="credit" tri={triPieces.tri} onTri={triPieces.changerTri}>Crédit</ThTri>
              <ThTri cle="montant" tri={triPieces.tri} onTri={triPieces.changerTri} className="num">Montant</ThTri>
            </tr>
          </thead>
          <tbody>
            {triPieces.lignesTriees.map((p) => (
              <tr key={`${p.debitNumero}-${p.devise}`}>
                <td>{p.devise}</td>
                <td>{p.debitNumero}</td>
                <td>{p.creditNumero}</td>
                <td className="num">{money(p.montant, p.devise)}</td>
              </tr>
            ))}
            {etat.piecesProposees.length === 0 ? (
              <tr>
                <td colSpan={4}>
                  Aucun fonds non consommé. {money(0, "USD")} · {money(0, "CDF")}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
        {canClose && etat.projet && !etat.projet.clos ? (
          <form onSubmit={soumettre}>
            <label>
              Pour confirmer, saisir : clôturer le projet {etat.projet.code}
              <input
                value={confirmation}
                onChange={(e) => setConfirmation(e.target.value)}
              />
            </label>
            <div style={{ marginTop: "0.75rem" }}>
              <button className="btn" type="submit" disabled={busy}>
                Clôturer le projet
              </button>
            </div>
          </form>
        ) : (
          <p className="muted">Consultation seule.</p>
        )}
        {erreur ? <p style={{ color: "#8b2e2e" }}>{erreur}</p> : null}
      </div>
    </>
  );
}
