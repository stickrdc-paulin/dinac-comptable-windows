"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { normalizeDevise, type DeviseCode, DEVISES } from "@/lib/currency";

type Ligne = {
  compte_id: string;
  numero: string;
  libelle: string;
  devise?: string;
  total_debit: string;
  total_credit: string;
  solde: string;
};

function money(n: number) {
  return n.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtMontant(n: number, devise: DeviseCode) {
  return `${money(n)} ${devise}`;
}

function totauxOf(rows: Ligne[], devise: DeviseCode) {
  const totD = rows.reduce((s, l) => s + Number(l.total_debit), 0);
  const totC = rows.reduce((s, l) => s + Number(l.total_credit), 0);
  return { totD, totC, solde: totD - totC, devise };
}

function BalanceTable({
  devise,
  lignes,
  dateDebut,
  dateFin,
}: {
  devise: DeviseCode;
  lignes: Ligne[];
  dateDebut: string;
  dateFin: string;
}) {
  const tot = totauxOf(lignes, devise);
  return (
    <div className="panel">
      <h2 style={{ marginTop: 0 }}>Balance {devise}</h2>
      <p className="page-sub" style={{ marginTop: 0 }}>
        Soldes des comptes en {devise}
        {lignes.length === 0 ? " — aucun mouvement" : ` — ${lignes.length} compte(s)`}
      </p>
      <table className="table">
        <thead>
          <tr>
            <th>Compte</th>
            <th>Libellé</th>
            <th>Devise</th>
            <th className="num">Total débit</th>
            <th className="num">Total crédit</th>
            <th className="num">Solde (D−C)</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => (
            <tr key={l.compte_id}>
              <td>
                <Link
                  href={`/grand-livre?compteId=${l.compte_id}&debut=${dateDebut}&fin=${dateFin}`}
                >
                  {l.numero}
                </Link>
              </td>
              <td>{l.libelle}</td>
              <td>{devise}</td>
              <td className="num">{fmtMontant(Number(l.total_debit), devise)}</td>
              <td className="num">
                {fmtMontant(Number(l.total_credit), devise)}
              </td>
              <td className="num">{fmtMontant(Number(l.solde), devise)}</td>
            </tr>
          ))}
          {lignes.length === 0 ? (
            <tr>
              <td colSpan={6} className="muted">
                Aucun compte {devise} avec mouvement sur l&apos;exercice.
              </td>
            </tr>
          ) : null}
        </tbody>
        <tfoot>
          <tr>
            <th colSpan={3}>Totaux {devise}</th>
            <th className="num">{fmtMontant(tot.totD, devise)}</th>
            <th className="num">{fmtMontant(tot.totC, devise)}</th>
            <th className="num">{fmtMontant(tot.solde, devise)}</th>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export function BalanceClient({
  lignes,
  dateDebut,
  dateFin,
}: {
  lignes: Ligne[];
  dateDebut: string;
  dateFin: string;
}) {
  const router = useRouter();

  const parDevise = DEVISES.map((devise) => ({
    devise,
    lignes: lignes.filter((l) => normalizeDevise(l.devise) === devise),
  }));

  function applyFilters(form: HTMLFormElement) {
    const fd = new FormData(form);
    const d = String(fd.get("dateDebut") || "");
    const f = String(fd.get("dateFin") || "");
    const q = new URLSearchParams();
    if (d) q.set("debut", d);
    if (f) q.set("fin", f);
    router.push(`/balance?${q.toString()}`);
  }

  return (
    <>
      <div className="panel">
        <form
          className="filters"
          onSubmit={(e) => {
            e.preventDefault();
            applyFilters(e.currentTarget);
          }}
        >
          <label>
            Date début
            <input type="date" name="dateDebut" defaultValue={dateDebut} />
          </label>
          <label>
            Date fin
            <input type="date" name="dateFin" defaultValue={dateFin} />
          </label>
          <button className="btn" type="submit">
            Afficher
          </button>
        </form>
        <p className="page-sub" style={{ marginBottom: 0 }}>
          Balance de l&apos;exercice : toutes les écritures rattachées (CDF et
          USD), y compris hors bornes calendaires.
        </p>
      </div>

      {parDevise.map(({ devise, lignes: rows }) => (
        <BalanceTable
          key={devise}
          devise={devise}
          lignes={rows}
          dateDebut={dateDebut}
          dateFin={dateFin}
        />
      ))}
    </>
  );
}
