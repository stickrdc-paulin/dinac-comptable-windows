"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

type Journal = { code: string; libelle: string; type_journal: string };
type Ecriture = {
  id: string;
  numero: number;
  date_ecriture: string;
  piece: string | null;
  libelle: string;
  journal: string;
  saisi_par: string;
  total_debit: string;
  total_credit: string;
};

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
                  {j.code} — {j.libelle}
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
              Saisir dans {code}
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
              <th>Code</th>
              <th>Libellé</th>
              <th>Type</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {journaux.map((j) => (
              <tr key={j.code} className={code === j.code ? "clickable" : "clickable"}>
                <td>
                  <Link href={`/journaux?code=${j.code}&debut=${dateDebut}&fin=${dateFin}`}>
                    {j.code}
                  </Link>
                </td>
                <td>{j.libelle}</td>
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
        <h2>
          Écritures
          {code ? ` — journal ${code}` : " — tous journaux"}
        </h2>
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Journal</th>
              <th>N°</th>
              <th>Pièce</th>
              <th>Libellé</th>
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
                <td>{e.piece || "—"}</td>
                <td>
                  <Link
                    href={`/ecritures/${e.id}`}
                    onClick={(ev) => ev.stopPropagation()}
                  >
                    {e.libelle}
                  </Link>
                </td>
                <td className="num">{Number(e.total_debit).toFixed(2)}</td>
                <td className="num">{Number(e.total_credit).toFixed(2)}</td>
                <td>{e.saisi_par}</td>
              </tr>
            ))}
            {ecritures.length === 0 ? (
              <tr>
                <td colSpan={8} className="muted">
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
