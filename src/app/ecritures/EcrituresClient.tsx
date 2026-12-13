"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type Compte = { id: string; numero: string; libelle: string };
type Journal = { code: string; libelle: string };
type Axe = { id: string; code: string; libelle: string; type_axe: string };
type Ecriture = {
  id: string;
  numero: number;
  date_ecriture: string;
  piece: string | null;
  piece_jointe_nom: string | null;
  libelle: string;
  journal: string;
  saisi_par: string;
  total_debit: string;
  total_credit: string;
  axe_projet: string | null;
};

type Ligne = {
  compteId: string;
  debit: string;
  credit: string;
};

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function EcrituresClient({
  comptes,
  journaux,
  axes,
  ecritures,
  canWrite,
  journalInitial,
}: {
  comptes: Compte[];
  journaux: Journal[];
  axes: Axe[];
  ecritures: Ecriture[];
  canWrite: boolean;
  journalInitial?: string;
}) {
  const router = useRouter();
  const defaultJournal =
    journalInitial && journaux.some((j) => j.code === journalInitial)
      ? journalInitial
      : journaux[0]?.code || "OD";

  const [journalCode, setJournalCode] = useState(defaultJournal);
  const [dateEcriture, setDateEcriture] = useState(todayIso());
  const [piece, setPiece] = useState("");
  const [libelle, setLibelle] = useState("");
  const [axeProjetId, setAxeProjetId] = useState("");
  const [axeFondsId, setAxeFondsId] = useState("");
  const [axeBailleurId, setAxeBailleurId] = useState("");
  const [motifAbsencePiece, setMotifAbsencePiece] = useState("");
  const [pieceJointeNom, setPieceJointeNom] = useState("");
  const [pieceJointeBase64, setPieceJointeBase64] = useState("");
  const [lignes, setLignes] = useState<Ligne[]>([
    { compteId: "", debit: "", credit: "" },
    { compteId: "", debit: "", credit: "" },
  ]);
  const [erreur, setErreur] = useState("");
  const [ok, setOk] = useState("");

  const axesProjet = useMemo(
    () => axes.filter((a) => a.type_axe === "projet"),
    [axes]
  );
  const axesFonds = useMemo(
    () => axes.filter((a) => a.type_axe === "fonds"),
    [axes]
  );
  const axesBailleur = useMemo(
    () => axes.filter((a) => a.type_axe === "bailleur"),
    [axes]
  );

  useEffect(() => {
    if (journalInitial && journaux.some((j) => j.code === journalInitial)) {
      setJournalCode(journalInitial);
    }
  }, [journalInitial, journaux]);

  const totaux = useMemo(() => {
    const debit = lignes.reduce((s, l) => s + Number(l.debit || 0), 0);
    const credit = lignes.reduce((s, l) => s + Number(l.credit || 0), 0);
    return {
      debit: Math.round(debit * 100) / 100,
      credit: Math.round(credit * 100) / 100,
    };
  }, [lignes]);

  async function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErreur("");
    setOk("");
    const res = await fetch("/api/ecritures", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        journalCode,
        dateEcriture,
        piece,
        libelle,
        axeProjetId: axeProjetId || undefined,
        axeFondsId: axeFondsId || undefined,
        axeBailleurId: axeBailleurId || undefined,
        pieceJointeNom: pieceJointeNom || undefined,
        pieceJointeBase64: pieceJointeBase64 || undefined,
        motifAbsencePiece: motifAbsencePiece || undefined,
        pieceJustifieeAbsence:
          !piece && !pieceJointeNom && !!motifAbsencePiece,
        lignes: lignes.map((l) => ({
          compteId: l.compteId,
          debit: Number(l.debit || 0),
          credit: Number(l.credit || 0),
        })),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Saisie refusée.");
      return;
    }
    setOk(
      `Écriture n° ${data.ecriture.numero} enregistrée — journal ${journalCode} conservé.`
    );
    setLignes([
      { compteId: "", debit: "", credit: "" },
      { compteId: "", debit: "", credit: "" },
    ]);
    setPiece("");
    setLibelle("");
    setPieceJointeNom("");
    setPieceJointeBase64("");
    setMotifAbsencePiece("");
    router.refresh();
  }

  return (
    <>
      {canWrite ? (
        <form className="panel" onSubmit={soumettre}>
          <h2>Nouvelle écriture · SYCEBNL</h2>
          <p className="page-sub" style={{ marginTop: 0 }}>
            Partie double + axes analytiques (projet / fonds / bailleur) + pièce
            jointe. Trésorerie / dépense : pièce, fichier ou motif d&apos;absence.
          </p>
          <div className="grid-form">
            <label>
              Journal
              <select
                name="journalCode"
                value={journalCode}
                onChange={(e) => setJournalCode(e.target.value)}
              >
                {journaux.map((j) => (
                  <option key={j.code} value={j.code}>
                    {j.code} — {j.libelle}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Date
              <input
                name="dateEcriture"
                type="date"
                required
                value={dateEcriture}
                onChange={(e) => setDateEcriture(e.target.value)}
              />
            </label>
            <label>
              N° pièce
              <input
                name="piece"
                placeholder="N° facture / reçu"
                value={piece}
                onChange={(e) => setPiece(e.target.value)}
              />
            </label>
            <label>
              Libellé
              <input
                name="libelle"
                required
                value={libelle}
                onChange={(e) => setLibelle(e.target.value)}
              />
            </label>
            <label>
              Axe projet
              <select
                value={axeProjetId}
                onChange={(e) => setAxeProjetId(e.target.value)}
              >
                <option value="">—</option>
                {axesProjet.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.libelle}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Axe fonds
              <select
                value={axeFondsId}
                onChange={(e) => setAxeFondsId(e.target.value)}
              >
                <option value="">—</option>
                {axesFonds.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.libelle}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Axe bailleur
              <select
                value={axeBailleurId}
                onChange={(e) => setAxeBailleurId(e.target.value)}
              >
                <option value="">—</option>
                {axesBailleur.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.libelle}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Fichier pièce (stocké en local)
              <input
                type="file"
                accept="image/*,.pdf"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) {
                    setPieceJointeNom("");
                    setPieceJointeBase64("");
                    return;
                  }
                  setPieceJointeNom(f.name);
                  const buf = await f.arrayBuffer();
                  const bytes = new Uint8Array(buf);
                  let binary = "";
                  for (let i = 0; i < bytes.length; i += 1) {
                    binary += String.fromCharCode(bytes[i]);
                  }
                  setPieceJointeBase64(btoa(binary));
                }}
              />
            </label>
            <label>
              Motif si pas de pièce
              <input
                placeholder="ex. reçu oral en attente"
                value={motifAbsencePiece}
                onChange={(e) => setMotifAbsencePiece(e.target.value)}
              />
            </label>
          </div>

          <table className="table saisie-grid">
            <thead>
              <tr>
                <th>Compte</th>
                <th className="num">Débit</th>
                <th className="num">Crédit</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((l, idx) => (
                <tr key={idx}>
                  <td>
                    <select
                      value={l.compteId}
                      onChange={(e) => {
                        const next = [...lignes];
                        next[idx] = { ...l, compteId: e.target.value };
                        setLignes(next);
                      }}
                      required
                    >
                      <option value="">Choisir…</option>
                      {comptes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.numero} — {c.libelle}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input
                      className="num"
                      inputMode="decimal"
                      value={l.debit}
                      onChange={(e) => {
                        const next = [...lignes];
                        next[idx] = {
                          ...l,
                          debit: e.target.value,
                          credit: e.target.value ? "" : l.credit,
                        };
                        setLignes(next);
                      }}
                    />
                  </td>
                  <td>
                    <input
                      className="num"
                      inputMode="decimal"
                      value={l.credit}
                      onChange={(e) => {
                        const next = [...lignes];
                        next[idx] = {
                          ...l,
                          credit: e.target.value,
                          debit: e.target.value ? "" : l.debit,
                        };
                        setLignes(next);
                      }}
                    />
                  </td>
                  <td>
                    {lignes.length > 2 ? (
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() =>
                          setLignes(lignes.filter((_, i) => i !== idx))
                        }
                      >
                        Retirer
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th>Totaux</th>
                <th className="num">{totaux.debit.toFixed(2)}</th>
                <th className="num">{totaux.credit.toFixed(2)}</th>
                <th>
                  {totaux.debit === totaux.credit && totaux.debit > 0 ? (
                    <span className="badge ok">Équilibrée</span>
                  ) : (
                    <span className="badge warn">Non équilibrée</span>
                  )}
                </th>
              </tr>
            </tfoot>
          </table>

          <div className="actions" style={{ marginTop: "0.55rem" }}>
            <button
              type="button"
              className="btn secondary"
              onClick={() =>
                setLignes([
                  ...lignes,
                  { compteId: "", debit: "", credit: "" },
                ])
              }
            >
              Ajouter une ligne
            </button>
            <button className="btn" type="submit">
              Enregistrer
            </button>
          </div>
        </form>
      ) : (
        <div className="panel muted">
          Consultation seule — saisie non autorisée.
        </div>
      )}

      {erreur ? <p className="error">{erreur}</p> : null}
      {ok ? <p className="muted">{ok}</p> : null}

      <div className="panel">
        <h2>Dernières écritures</h2>
        <p className="page-sub" style={{ marginTop: 0 }}>
          Cliquez une ligne pour ouvrir le détail (lignes débit / crédit).
        </p>
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Journal</th>
              <th>N°</th>
              <th>Libellé</th>
              <th>Projet</th>
              <th>Pièce</th>
              <th className="num">Débit</th>
              <th className="num">Crédit</th>
              <th>Saisi par</th>
            </tr>
          </thead>
          <tbody>
            {ecritures.map((e) => (
              <tr
                key={e.id}
                className="clickable"
                onClick={() => router.push(`/ecritures/${e.id}`)}
              >
                <td>{e.date_ecriture}</td>
                <td>{e.journal}</td>
                <td>{e.numero}</td>
                <td>
                  <Link
                    href={`/ecritures/${e.id}`}
                    onClick={(ev) => ev.stopPropagation()}
                  >
                    {e.libelle}
                  </Link>
                </td>
                <td>{e.axe_projet || "—"}</td>
                <td>
                  {e.piece_jointe_nom || e.piece || "—"}
                </td>
                <td className="num">{Number(e.total_debit).toFixed(2)}</td>
                <td className="num">{Number(e.total_credit).toFixed(2)}</td>
                <td>{e.saisi_par}</td>
              </tr>
            ))}
            {ecritures.length === 0 ? (
              <tr>
                <td colSpan={9} className="muted">
                  Aucune écriture pour le moment.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
