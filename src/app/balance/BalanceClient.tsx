"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import {
  formatMontantDevise,
  normalizeDevise,
  type DeviseCode,
} from "@/lib/currency";

type AxeOpt = { id: string; code: string; libelle: string };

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

/** Style Sage : zéro affiché « 0,00 DEVISE », jamais « — ». */
function fmt(n: number, devise: DeviseCode) {
  return formatMontantDevise(n, devise);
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
  axeProjetId,
  axeFondsId,
  axeBailleurId,
  projets,
  fonds,
  bailleurs,
}: {
  lignes: Ligne[];
  dateDebut: string;
  dateFin: string;
  axeProjetId: string;
  axeFondsId: string;
  axeBailleurId: string;
  projets: AxeOpt[];
  fonds: AxeOpt[];
  bailleurs: AxeOpt[];
}) {
  const router = useRouter();
  const unites = useMemo(() => pivotParCompte(lignes), [lignes]);
  const tri = useTriTableau(
    unites,
    (u, cle) => {
      switch (cle) {
        case "compte":
          return u.numero;
        case "libelle":
          return u.libelle;
        case "debitCdf":
          return u.debitCdf;
        case "creditCdf":
          return u.creditCdf;
        case "soldeCdf":
          return u.soldeCdf;
        case "debitUsd":
          return u.debitUsd;
        case "creditUsd":
          return u.creditUsd;
        case "soldeUsd":
          return u.soldeUsd;
        default:
          return "";
      }
    },
    {
      compte: "texte",
      debitCdf: "nombre",
      creditCdf: "nombre",
      soldeCdf: "nombre",
      debitUsd: "nombre",
      creditUsd: "nombre",
      soldeUsd: "nombre",
    }
  );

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
    const projet = String(fd.get("projet") || "");
    const fondsId = String(fd.get("fonds") || "");
    const bailleur = String(fd.get("bailleur") || "");
    const q = new URLSearchParams();
    if (d) q.set("debut", d);
    if (f) q.set("fin", f);
    if (projet) q.set("projet", projet);
    if (fondsId) q.set("fonds", fondsId);
    if (bailleur) q.set("bailleur", bailleur);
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
          <label>
            Projet
            <select name="projet" defaultValue={axeProjetId}>
              <option value="">Tous les projets</option>
              {projets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.libelle}
                </option>
              ))}
            </select>
          </label>
          <label>
            Fonds
            <select name="fonds" defaultValue={axeFondsId}>
              <option value="">Tous les fonds</option>
              {fonds.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.libelle}
                </option>
              ))}
            </select>
          </label>
          <label>
            Bailleur
            <select name="bailleur" defaultValue={axeBailleurId}>
              <option value="">Tous les bailleurs</option>
              {bailleurs.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.libelle}
                </option>
              ))}
            </select>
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
              <ThTri
                cle="compte"
                tri={tri.tri}
                onTri={tri.changerTri}
                rowSpan={2}
              >
                Compte
              </ThTri>
              <ThTri
                cle="libelle"
                tri={tri.tri}
                onTri={tri.changerTri}
                rowSpan={2}
              >
                Libellé
              </ThTri>
              <th colSpan={3} style={{ textAlign: "center" }}>
                CDF
              </th>
              <th colSpan={3} style={{ textAlign: "center" }}>
                USD
              </th>
            </tr>
            <tr>
              <ThTri
                cle="debitCdf"
                tri={tri.tri}
                onTri={tri.changerTri}
                className="num"
              >
                Débit
              </ThTri>
              <ThTri
                cle="creditCdf"
                tri={tri.tri}
                onTri={tri.changerTri}
                className="num"
              >
                Crédit
              </ThTri>
              <ThTri
                cle="soldeCdf"
                tri={tri.tri}
                onTri={tri.changerTri}
                className="num"
              >
                Solde
              </ThTri>
              <ThTri
                cle="debitUsd"
                tri={tri.tri}
                onTri={tri.changerTri}
                className="num"
              >
                Débit
              </ThTri>
              <ThTri
                cle="creditUsd"
                tri={tri.tri}
                onTri={tri.changerTri}
                className="num"
              >
                Crédit
              </ThTri>
              <ThTri
                cle="soldeUsd"
                tri={tri.tri}
                onTri={tri.changerTri}
                className="num"
              >
                Solde
              </ThTri>
            </tr>
          </thead>
          <tbody>
            {tri.lignesTriees.map((u) => (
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
