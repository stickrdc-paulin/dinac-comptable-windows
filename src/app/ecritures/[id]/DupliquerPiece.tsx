"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type LigneDup = {
  compteId: string;
  libelle?: string;
  debit: number;
  credit: number;
  devise: string;
  tiersId?: string;
  axeProjetId?: string;
};

export function DupliquerPiece({
  journalCode,
  dateEcriture,
  piece,
  libelle,
  axeProjetId,
  axeFondsId,
  axeBailleurId,
  budgetLigneId,
  ecritureId,
  lignes,
}: {
  journalCode: string;
  dateEcriture: string;
  piece: string;
  libelle: string;
  axeProjetId: string;
  axeFondsId: string;
  axeBailleurId: string;
  budgetLigneId: string;
  ecritureId: string;
  lignes: LigneDup[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function dupliquer() {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/saisie-assistee/brouillard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          journalCode,
          dateEcriture,
          piece: piece ? `${piece}-copie` : undefined,
          libelle: `${libelle} (copie)`,
          axeProjetId,
          axeFondsId: axeFondsId || undefined,
          axeBailleurId: axeBailleurId || undefined,
          budgetLigneId: budgetLigneId || undefined,
          dupliquerEcritureId: ecritureId,
          motifAbsence: "Duplication d’une pièce déjà dans les livres",
          lignes,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage(data.erreur || "Duplication impossible.");
        return;
      }
      setMessage("Pièce placée au brouillard. Les livres ne sont pas modifiés.");
      router.push("/saisie-assistee");
    } finally {
      setBusy(false);
    }
  }

  return (
    <p className="no-print">
      <button type="button" className="btn secondary" disabled={busy} onClick={() => void dupliquer()}>
        {busy ? "Duplication…" : "Dupliquer au brouillard"}
      </button>
      {message ? <span className="muted"> {message}</span> : null}
    </p>
  );
}
