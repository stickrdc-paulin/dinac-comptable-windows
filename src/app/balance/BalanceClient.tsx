"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";

type Ligne = {
  compte_id: string;
  numero: string;
  libelle: string;
  total_debit: string;
  total_credit: string;
  solde: string;
};

/** Solde débiteur = max(D − C, 0) */
function soldeDebiteur(debit: number, credit: number): number {
  const s = debit - credit;
  return s > 0 ? s : 0;
}

/** Solde créditeur = max(C − D, 0) */
function soldeCrediteur(debit: number, credit: number): number {
  const s = credit - debit;
  return s > 0 ? s : 0;
}

function fmtSolde(n: number): string {
  return n > 0 ? n.toFixed(2) : "";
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
  const totD = lignes.reduce((s, l) => s + Number(l.total_debit), 0);
  const totC = lignes.reduce((s, l) => s + Number(l.total_credit), 0);
  const totSoldeD = lignes.reduce(
    (s, l) => s + soldeDebiteur(Number(l.total_debit), Number(l.total_credit)),
    0
  );
  const totSoldeC = lignes.reduce(
    (s, l) => s + soldeCrediteur(Number(l.total_debit), Number(l.total_credit)),
    0
  );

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
              <th className="num">Total débit</th>
              <th className="num">Total crédit</th>
              <th className="num">Solde débiteur</th>
              <th className="num">Solde créditeur</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((l) => {
              const d = Number(l.total_debit);
              const c = Number(l.total_credit);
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
                  <td className="num">{d.toFixed(2)}</td>
                  <td className="num">{c.toFixed(2)}</td>
                  <td className="num">{fmtSolde(soldeDebiteur(d, c))}</td>
                  <td className="num">{fmtSolde(soldeCrediteur(d, c))}</td>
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
            <tr>
              <th colSpan={2}>Totaux</th>
              <th className="num">{totD.toFixed(2)}</th>
              <th className="num">{totC.toFixed(2)}</th>
              <th className="num">{totSoldeD.toFixed(2)}</th>
              <th className="num">{totSoldeC.toFixed(2)}</th>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
