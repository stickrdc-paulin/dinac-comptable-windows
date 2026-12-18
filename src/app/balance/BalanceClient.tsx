"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { normalizeDevise, type DeviseCode } from "@/lib/currency";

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

  const totauxParDevise = (["CDF", "USD"] as DeviseCode[])
    .map((devise) => {
      const rows = lignes.filter((l) => normalizeDevise(l.devise) === devise);
      if (rows.length === 0) return null;
      const totD = rows.reduce((s, l) => s + Number(l.total_debit), 0);
      const totC = rows.reduce((s, l) => s + Number(l.total_credit), 0);
      return { devise, totD, totC, solde: totD - totC };
    })
    .filter(Boolean) as {
    devise: DeviseCode;
    totD: number;
    totC: number;
    solde: number;
  }[];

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
      </div>

      <div className="panel">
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
            {lignes.map((l) => {
              const devise = normalizeDevise(l.devise);
              return (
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
                  <td className="num">
                    {fmtMontant(Number(l.total_debit), devise)}
                  </td>
                  <td className="num">
                    {fmtMontant(Number(l.total_credit), devise)}
                  </td>
                  <td className="num">
                    {fmtMontant(Number(l.solde), devise)}
                  </td>
                </tr>
              );
            })}
            {lignes.length === 0 ? (
              <tr>
                <td colSpan={6} className="muted">
                  Aucun mouvement sur la période.
                </td>
              </tr>
            ) : null}
          </tbody>
          <tfoot>
            {totauxParDevise.map((t) => (
              <tr key={t.devise}>
                <th colSpan={3}>Totaux {t.devise}</th>
                <th className="num">{fmtMontant(t.totD, t.devise)}</th>
                <th className="num">{fmtMontant(t.totC, t.devise)}</th>
                <th className="num">{fmtMontant(t.solde, t.devise)}</th>
              </tr>
            ))}
          </tfoot>
        </table>
      </div>
    </>
  );
}
