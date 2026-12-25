"use client";

import Link from "next/link";
import { FormEvent, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { TYPES_JOURNAL_CREATION } from "@/lib/saisie-journal";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import { BoutonCsv } from "@/components/BoutonCsv";
import { formatMontantDevise } from "@/lib/currency";
import {
  montantPieceAffiche,
  pieceEquilibreePourEcran,
  totauxPieceDepuisRow,
} from "@/lib/piece-devises";
import { montantDeviseTri } from "@/lib/tri-tableau";
import { referencePieceJournal } from "@/lib/piece-journal";
import {
  codeJournalAffiche,
  journalLibelleAvecCode,
  journalSaisieDepuisCode,
  libelleJournalAffiche,
} from "@/lib/saisie-journal";

type Journal = { code: string; libelle: string };
type Ecriture = {
  id: string;
  numero: number;
  date_ecriture: string;
  piece: string | null;
  piece_jointe_nom?: string | null;
  libelle: string;
  journal: string;
  journal_libelle: string;
  saisi_par: string;
  total_debit: string;
  total_credit: string;
  debit_cdf?: string;
  credit_cdf?: string;
  debit_usd?: string;
  credit_usd?: string;
  devise?: string;
  contrevaleur_debit?: string;
  contrevaleur_credit?: string;
  ecriture_change?: boolean;
};

export function JournauxClient({
  journaux,
  ecritures,
  totaux,
  code,
  dateDebut,
  dateFin,
  recherche,
  canWrite,
}: {
  journaux: Journal[];
  ecritures: Ecriture[];
  totaux: { devise: string; pieces: string; debit: string; credit: string }[];
  code: string;
  dateDebut: string;
  dateFin: string;
  recherche: string;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [erreurCreation, setErreurCreation] = useState("");
  const [okCreation, setOkCreation] = useState("");
  const [busyCreation, setBusyCreation] = useState(false);
  const creationLock = useRef(false);

  async function creerJournal(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (creationLock.current) return;
    creationLock.current = true;
    setBusyCreation(true);
    setErreurCreation("");
    setOkCreation("");
    const form = e.currentTarget;
    const fd = new FormData(form);
    try {
      const res = await fetch("/api/journaux", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          code: String(fd.get("code") || ""),
          libelle: String(fd.get("libelle") || ""),
          type_journal: String(fd.get("type_journal") || "OD"),
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        erreur?: string;
        journal?: { code: string; libelle: string };
      } | null;
      if (!res.ok) {
        setErreurCreation(data?.erreur || "Création du journal refusée.");
        return;
      }
      const codeCree = data?.journal?.code || "";
      setOkCreation(
        codeCree
          ? `Journal ${codeCree} créé. Il apparaît dans la Saisie des écritures.`
          : "Journal créé. Il apparaît dans la Saisie des écritures."
      );
      form.reset();
      router.refresh();
    } catch {
      setErreurCreation("Création du journal impossible (réseau).");
    } finally {
      creationLock.current = false;
      setBusyCreation(false);
    }
  }
  const codeFiltre = code ? journalSaisieDepuisCode(code) : "";
  const journalFiltre = journaux.find((j) => j.code === codeFiltre);
  const titreEcritures = journalFiltre
    ? `Écritures — ${journalLibelleAvecCode(journalFiltre.code, journalFiltre.libelle)}`
    : "Écritures — tous les journaux";
  const ecrituresFiltrees = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return ecritures;
    return ecritures.filter((e) =>
      [
        referencePieceJournal({
          piece: e.piece,
          pieceJointeNom: e.piece_jointe_nom,
          journal: e.journal,
          numero: e.numero,
        }),
        e.libelle,
        String(e.numero),
        e.saisi_par,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [ecritures, recherche]);

  const triJournaux = useTriTableau(
    journaux,
    (j) => libelleJournalAffiche(j.code, j.libelle),
    { journal: "texte" }
  );
  const triEcritures = useTriTableau(
    ecrituresFiltrees,
    (e, cle) => {
      switch (cle) {
        case "date":
          return e.date_ecriture;
        case "journal":
          return journalLibelleAvecCode(e.journal, e.journal_libelle);
        case "numero":
          return e.numero;
        case "piece":
          return referencePieceJournal({
            piece: e.piece,
            pieceJointeNom: e.piece_jointe_nom,
            journal: e.journal,
            numero: e.numero,
          });
        case "libelle":
          return e.libelle;
        case "montant": {
          const totauxPiece = totauxPieceDepuisRow(e);
          return montantDeviseTri(
            totauxPiece.debitUsd || totauxPiece.debitCdf,
            totauxPiece.debitUsd ? "USD" : "CDF"
          );
        }
        case "statut":
          return pieceEquilibreePourEcran(totauxPieceDepuisRow(e), {
            ecritureChange: Boolean(e.ecriture_change),
            piece: e.piece,
            contrevaleurDebit: Number(e.contrevaleur_debit || 0),
            contrevaleurCredit: Number(e.contrevaleur_credit || 0),
          })
            ? "Équilibrée"
            : "Non équilibrée";
        case "saisi_par":
          return e.saisi_par;
        default:
          return "";
      }
    },
    {
      date: "date",
      numero: "nombre",
      montant: "nombre",
    }
  );

  function apply(form: HTMLFormElement) {
    const fd = new FormData(form);
    const q = new URLSearchParams();
    const c = String(fd.get("code") || "");
    const d = String(fd.get("dateDebut") || "");
    const f = String(fd.get("dateFin") || "");
    const qte = String(fd.get("q") || "").trim();
    if (c) q.set("code", c);
    if (d) q.set("debut", d);
    if (f) q.set("fin", f);
    if (qte) q.set("q", qte);
    router.push(`/journaux?${q.toString()}`);
  }

  return (
    <>
      {canWrite ? (
        <form className="panel" onSubmit={creerJournal}>
          <h2 style={{ marginTop: 0, fontSize: "1.05rem" }}>Créer un journal</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            Le journal créé s’ajoute ensuite dans la Saisie des écritures. VE, AC et
            TR restent hors porte.
          </p>
          <div className="grid-form">
            <label>
              Code
              <input name="code" required maxLength={8} placeholder="ex. SA" />
            </label>
            <label>
              Libellé
              <input name="libelle" required placeholder="ex. Salaires" />
            </label>
            <label>
              Type
              <select name="type_journal" defaultValue="OD">
                {TYPES_JOURNAL_CREATION.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {erreurCreation ? <p className="error">{erreurCreation}</p> : null}
          {okCreation ? <p className="okmsg">{okCreation}</p> : null}
          <button className="btn" type="submit" disabled={busyCreation}>
            {busyCreation ? "Création…" : "Créer le journal"}
          </button>
        </form>
      ) : null}

      <div className="panel">
        <form
          className="filters"
          onSubmit={(e) => {
            e.preventDefault();
            apply(e.currentTarget);
          }}
        >
          <label>
            Journal
            <select name="code" defaultValue={codeFiltre}>
              <option value="">Tous</option>
              {journaux.map((j) => (
                <option key={j.code} value={j.code}>
                  {journalLibelleAvecCode(j.code, j.libelle)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Date début
            <input type="date" name="dateDebut" defaultValue={dateDebut} />
          </label>
          <label>
            Date fin
            <input type="date" name="dateFin" defaultValue={dateFin} />
          </label>
          <label>
            Rechercher
            <input
              type="search"
              name="q"
              defaultValue={recherche}
              placeholder="Pièce, libellé ou n°"
            />
          </label>
          <button className="btn" type="submit">
            Filtrer
          </button>
          <BoutonImprimer label="Imprimer le journal" />
          <BoutonCsv
            label="Exporter le journal CSV"
            nomFichier="journal.csv"
            entetes={["date", "journal", "numero", "piece", "libelle", "montant", "statut", "saisi_par"]}
            lignes={ecrituresFiltrees.map((e) => {
              const totauxPiece = totauxPieceDepuisRow(e);
              return [
                e.date_ecriture,
                journalLibelleAvecCode(e.journal, e.journal_libelle),
                e.numero,
                referencePieceJournal({
                  piece: e.piece,
                  pieceJointeNom: e.piece_jointe_nom,
                  journal: e.journal,
                  numero: e.numero,
                }),
                e.libelle,
                montantPieceAffiche(totauxPiece),
                pieceEquilibreePourEcran(totauxPiece, {
                  ecritureChange: Boolean(e.ecriture_change),
                  piece: e.piece,
                  contrevaleurDebit: Number(e.contrevaleur_debit || 0),
                  contrevaleurCredit: Number(e.contrevaleur_credit || 0),
                })
                  ? "Équilibrée"
                  : "Non équilibrée",
                e.saisi_par,
              ];
            })}
          />
          {codeFiltre ? (
            <Link className="btn secondary" href={`/saisie-assistee?journal=${codeFiltre}`}>
              Saisir dans{" "}
              {journalFiltre
                ? journalLibelleAvecCode(journalFiltre.code, journalFiltre.libelle)
                : journalLibelleAvecCode(codeFiltre)}
            </Link>
          ) : (
            <Link className="btn secondary" href="/saisie-assistee">
              Nouvelle écriture
            </Link>
          )}
        </form>
      </div>

      <div className="panel">
        <h2>Journaux paramétrés</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Cliquez un en-tête pour trier. Un second clic inverse l’ordre.
        </p>
        <table className="table">
          <thead>
            <tr>
              <th>Code</th>
              <ThTri
                cle="journal"
                tri={triJournaux.tri}
                onTri={triJournaux.changerTri}
              >
                Journal
              </ThTri>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {triJournaux.lignesTriees.map((j) => (
              <tr key={j.code} className="clickable">
                <td>{codeJournalAffiche(j.code)}</td>
                <td>
                  <Link
                    href={`/journaux?code=${j.code}&debut=${dateDebut}&fin=${dateFin}`}
                  >
                    {libelleJournalAffiche(j.code, j.libelle)}
                  </Link>
                </td>
                <td>
                  <Link href={`/saisie-assistee?journal=${j.code}`}>Saisir</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="panel">
        <h2>{titreEcritures}</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Liste résumé des pièces : un montant par écriture. Ouvrez le détail
          pour voir les comptes en débit et crédit. Cliquez un en-tête pour
          trier. Un second clic inverse l’ordre. Montants en USD ou CDF.
        </p>
        <table className="table">
          <thead>
            <tr>
              <ThTri cle="date" tri={triEcritures.tri} onTri={triEcritures.changerTri}>
                Date
              </ThTri>
              <ThTri
                cle="journal"
                tri={triEcritures.tri}
                onTri={triEcritures.changerTri}
              >
                Journal
              </ThTri>
              <ThTri
                cle="numero"
                tri={triEcritures.tri}
                onTri={triEcritures.changerTri}
              >
                N° écriture
              </ThTri>
              <ThTri cle="piece" tri={triEcritures.tri} onTri={triEcritures.changerTri}>
                Pièce
              </ThTri>
              <ThTri
                cle="libelle"
                tri={triEcritures.tri}
                onTri={triEcritures.changerTri}
              >
                Libellé
              </ThTri>
              <ThTri
                cle="montant"
                tri={triEcritures.tri}
                onTri={triEcritures.changerTri}
                className="num"
              >
                Montant
              </ThTri>
              <ThTri
                cle="statut"
                tri={triEcritures.tri}
                onTri={triEcritures.changerTri}
              >
                Statut
              </ThTri>
              <ThTri
                cle="saisi_par"
                tri={triEcritures.tri}
                onTri={triEcritures.changerTri}
              >
                Saisi par
              </ThTri>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {triEcritures.lignesTriees.map((e) => {
              const totauxPiece = totauxPieceDepuisRow(e);
              const ok = pieceEquilibreePourEcran(totauxPiece, {
                ecritureChange: Boolean(e.ecriture_change),
                piece: e.piece,
                contrevaleurDebit: Number(e.contrevaleur_debit || 0),
                contrevaleurCredit: Number(e.contrevaleur_credit || 0),
              });
              const montant = montantPieceAffiche(totauxPiece);
              return (
                <tr
                  key={e.id}
                  className="clickable"
                  onClick={() => router.push(`/ecritures/${e.id}`)}
                >
                  <td>{e.date_ecriture}</td>
                  <td>
                    <span>
                      {journalLibelleAvecCode(e.journal, e.journal_libelle)}
                    </span>
                  </td>
                  <td>{e.numero}</td>
                  <td>
                    {referencePieceJournal({
                      piece: e.piece,
                      pieceJointeNom: e.piece_jointe_nom,
                      journal: e.journal,
                      numero: e.numero,
                    }) || "—"}
                  </td>
                  <td>
                    <Link
                      href={`/ecritures/${e.id}`}
                      onClick={(ev) => ev.stopPropagation()}
                    >
                      {e.libelle}
                    </Link>
                  </td>
                  <td className="num">{montant}</td>
                  <td>
                    {ok ? (
                      <span className="badge ok">Équilibrée</span>
                    ) : (
                      <span className="badge warn">Non équilibrée</span>
                    )}
                  </td>
                  <td>{e.saisi_par}</td>
                  <td>
                    <Link
                      href={`/ecritures/${e.id}`}
                      onClick={(ev) => ev.stopPropagation()}
                    >
                      Détail
                    </Link>
                  </td>
                </tr>
              );
            })}
            {ecrituresFiltrees.length === 0 ? (
              <tr>
                <td colSpan={9} className="muted">
                  Aucune écriture pour ce filtre.
                </td>
              </tr>
            ) : null}
          </tbody>
          <tfoot>
            {totaux.map((t) => (
              <tr key={t.devise}>
                <th colSpan={5}>Total journal {t.devise}</th>
                <th className="num">
                  {formatMontantDevise(t.debit, t.devise)} débit ·{" "}
                  {formatMontantDevise(t.credit, t.devise)} crédit
                </th>
                <th colSpan={3}>{t.pieces} pièce(s)</th>
              </tr>
            ))}
          </tfoot>
        </table>
      </div>
    </>
  );
}
