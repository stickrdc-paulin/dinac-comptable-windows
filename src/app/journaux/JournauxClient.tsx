"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatMontantDevise } from "@/lib/currency";
import { libelleJournalAffiche } from "@/lib/saisie-journal";

type Journal = { code: string; libelle: string; type_journal: string };
type Ecriture = {
  id: string;
  numero: number;
  date_ecriture: string;
  piece: string | null;
  libelle: string;
  journal: string;
  journal_libelle: string;
  saisi_par: string;
  total_debit: string;
  total_credit: string;
  devise?: string;
};

function estEquilibree(debit: string, credit: string) {
  return Math.abs(Number(debit) - Number(credit)) < 0.005;
}

export function JournauxClient({
  journaux,
  ecritures,
  code,
  dateDebut,
  dateFin,
}: {
  journaux: Journal[];
  ecritures: Ecriture[];
  code: string;
  dateDebut: string;
  dateFin: string;
}) {
  const router = useRouter();
  const journalFiltre = journaux.find((j) => j.code === code);
  const titreEcritures = journalFiltre
    ? `Écritures — ${libelleJournalAffiche(journalFiltre.code, journalFiltre.libelle)} (${journalFiltre.code})`
    : "Écritures — tous les journaux";

  function apply(form: HTMLFormElement) {
    const fd = new FormData(form);
    const q = new URLSearchParams();
    const c = String(fd.get("code") || "");
    const d = String(fd.get("dateDebut") || "");
    const f = String(fd.get("dateFin") || "");
    if (c) q.set("code", c);
    if (d) q.set("debut", d);
    if (f) q.set("fin", f);
    router.push(`/journaux?${q.toString()}`);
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
            Journal
            <select name="code" defaultValue={code}>
              <option value="">Tous</option>
              {journaux.map((j) => (
                <option key={j.code} value={j.code}>
                  {libelleJournalAffiche(j.code, j.libelle)} ({j.code})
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
          <button className="btn" type="submit">
            Filtrer
          </button>
          {code ? (
            <Link className="btn secondary" href={`/ecritures?journal=${code}`}>
              Saisir dans {journalFiltre ? libelleJournalAffiche(journalFiltre.code, journalFiltre.libelle) : code}
            </Link>
          ) : (
            <Link className="btn secondary" href="/ecritures">
              Nouvelle écriture
            </Link>
          )}
        </form>
      </div>

      <div className="panel">
        <h2>Journaux paramétrés</h2>
        <table className="table">
          <thead>
            <tr>
              <th>Journal</th>
              <th>Code</th>
              <th>Type</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {journaux.map((j) => (
              <tr key={j.code} className="clickable">
                <td>
                  <Link
                    href={`/journaux?code=${j.code}&debut=${dateDebut}&fin=${dateFin}`}
                  >
                    {libelleJournalAffiche(j.code, j.libelle)}
                  </Link>
                </td>
                <td>{j.code}</td>
                <td>{j.type_journal}</td>
                <td>
                  <Link href={`/ecritures?journal=${j.code}`}>Saisir</Link>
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
          pour voir les comptes en débit et crédit.
        </p>
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Journal</th>
              <th>N° écriture</th>
              <th>Pièce</th>
              <th>Libellé</th>
              <th className="num">Montant</th>
              <th>Statut</th>
              <th>Saisi par</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {ecritures.map((e) => {
              const ok = estEquilibree(e.total_debit, e.total_credit);
              const montant = formatMontantDevise(e.total_debit, e.devise);
              return (
                <tr
                  key={e.id}
                  className="clickable"
                  onClick={() => router.push(`/ecritures/${e.id}`)}
                >
                  <td>{e.date_ecriture}</td>
                  <td>
                    <span>{libelleJournalAffiche(e.journal, e.journal_libelle)}</span>
                    <div className="muted" style={{ fontSize: "0.78rem" }}>
                      {e.journal}
                    </div>
                  </td>
                  <td>
                    {e.journal}-{e.numero}
                  </td>
                  <td>{e.piece || "—"}</td>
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
            {ecritures.length === 0 ? (
              <tr>
                <td colSpan={9} className="muted">
                  Aucune écriture pour ce filtre.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
