"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { normalizeDevise, type DeviseCode } from "@/lib/currency";

type Ligne = {
  compte_id: string;
  numero: string;
  libelle: string;
  devise?: string;
  parent_id?: string | null;
  total_debit: string;
  total_credit: string;
  solde: string;
};

type LigneUnite = {
  key: string;
  numero: string;
  libelle: string;
  compteId: string;
  debitCdf: number;
  creditCdf: number;
  soldeCdf: number;
  debitUsd: number;
  creditUsd: number;
  soldeUsd: number;
};

function money(n: number) {
  return n.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Style Sage : zéro affiché « 0,00 DEVISE », jamais « — ». */
function fmt(n: number, devise: DeviseCode) {
  const v = Number.isFinite(n) ? n : 0;
  return `${money(v)} ${devise}`;
}

/** Une ligne = un compte ; soldes CDF et USD côte à côte (pas de contrevaleur). */
function pivotParCompte(lignes: Ligne[]): LigneUnite[] {
  const map = new Map<string, LigneUnite>();
  for (const l of lignes) {
    const id = l.compte_id;
    let u = map.get(id);
    if (!u) {
      u = {
        key: id,
        numero: l.numero,
        libelle: l.libelle,
        compteId: id,
        debitCdf: 0,
        creditCdf: 0,
        soldeCdf: 0,
        debitUsd: 0,
        creditUsd: 0,
        soldeUsd: 0,
      };
      map.set(id, u);
    }
    const d = normalizeDevise(l.devise);
    if (d === "USD") {
      u.debitUsd += Number(l.total_debit || 0);
      u.creditUsd += Number(l.total_credit || 0);
      u.soldeUsd += Number(l.solde || 0);
    } else {
      u.debitCdf += Number(l.total_debit || 0);
      u.creditCdf += Number(l.total_credit || 0);
      u.soldeCdf += Number(l.solde || 0);
    }
  }
  return [...map.values()].sort((a, b) =>
    a.numero.localeCompare(b.numero, "fr")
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
  const unites = useMemo(() => pivotParCompte(lignes), [lignes]);

  const totCdf = unites.reduce(
    (s, u) => ({
      d: s.d + u.debitCdf,
      c: s.c + u.creditCdf,
      solde: s.solde + u.soldeCdf,
    }),
    { d: 0, c: 0, solde: 0 }
  );
  const totUsd = unites.reduce(
    (s, u) => ({
      d: s.d + u.debitUsd,
      c: s.c + u.creditUsd,
      solde: s.solde + u.soldeUsd,
    }),
    { d: 0, c: 0, solde: 0 }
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
        <p className="page-sub" style={{ marginBottom: 0 }}>
          Une ligne = un compte. Colonnes CDF et USD = soldes natifs (pas de
          contrevaleur). Une caisse / banque / mobile money peut porter les deux
          devises sur le même numéro.
        </p>
      </div>

      <div className="panel" style={{ overflowX: "auto" }}>
        <h2 style={{ marginTop: 0 }}>Balance — CDF | USD</h2>
        <table className="table">
          <thead>
            <tr>
              <th rowSpan={2}>Compte</th>
              <th rowSpan={2}>Libellé</th>
              <th colSpan={3} style={{ textAlign: "center" }}>
                CDF
              </th>
              <th colSpan={3} style={{ textAlign: "center" }}>
                USD
              </th>
            </tr>
            <tr>
              <th className="num">Débit</th>
              <th className="num">Crédit</th>
              <th className="num">Solde</th>
              <th className="num">Débit</th>
              <th className="num">Crédit</th>
              <th className="num">Solde</th>
            </tr>
          </thead>
          <tbody>
            {unites.map((u) => (
              <tr key={u.key}>
                <td>
                  <Link
                    href={`/grand-livre?compteId=${u.compteId}&debut=${dateDebut}&fin=${dateFin}`}
                  >
                    {u.numero}
                  </Link>
                </td>
                <td>{u.libelle}</td>
                <td className="num">{fmt(u.debitCdf, "CDF")}</td>
                <td className="num">{fmt(u.creditCdf, "CDF")}</td>
                <td className="num">{fmt(u.soldeCdf, "CDF")}</td>
                <td className="num">{fmt(u.debitUsd, "USD")}</td>
                <td className="num">{fmt(u.creditUsd, "USD")}</td>
                <td className="num">{fmt(u.soldeUsd, "USD")}</td>
              </tr>
            ))}
            {unites.length === 0 ? (
              <tr>
                <td colSpan={8} className="muted">
                  Aucun compte sur l&apos;exercice.
                </td>
              </tr>
            ) : null}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={2}>Totaux</th>
              <th className="num">{fmt(totCdf.d, "CDF")}</th>
              <th className="num">{fmt(totCdf.c, "CDF")}</th>
              <th className="num">{fmt(totCdf.solde, "CDF")}</th>
              <th className="num">{fmt(totUsd.d, "USD")}</th>
              <th className="num">{fmt(totUsd.c, "USD")}</th>
              <th className="num">{fmt(totUsd.solde, "USD")}</th>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
