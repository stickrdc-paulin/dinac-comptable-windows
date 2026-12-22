"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import { BoutonCsv } from "@/components/BoutonCsv";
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
  ouv_debit: string;
  ouv_credit: string;
  mvt_debit: string;
  mvt_credit: string;
  solde_n1: string;
};

type LigneUnite = {
  key: string;
  numero: string;
  libelle: string;
  compteId: string;
  ouvCdf: number;
  debitCdf: number;
  creditCdf: number;
  clotureCdf: number;
  n1Cdf: number;
  ouvUsd: number;
  debitUsd: number;
  creditUsd: number;
  clotureUsd: number;
  n1Usd: number;
};

/** Style Sage : zéro affiché « 0,00 DEVISE », jamais « — ». */
function fmt(n: number, devise: DeviseCode) {
  return formatMontantDevise(n, devise);
}

function soldeDebiteur(n: number) {
  return n > 0 ? n : 0;
}

function soldeCrediteur(n: number) {
  return n < 0 ? -n : 0;
}

/** Une ligne = un compte ; soldes USD et CDF côte à côte (pas de contrevaleur). */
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
        ouvCdf: 0,
        debitCdf: 0,
        creditCdf: 0,
        clotureCdf: 0,
        n1Cdf: 0,
        ouvUsd: 0,
        debitUsd: 0,
        creditUsd: 0,
        clotureUsd: 0,
        n1Usd: 0,
      };
      map.set(id, u);
    }
    const d = normalizeDevise(l.devise);
    const ouv = Number(l.ouv_debit || 0) - Number(l.ouv_credit || 0);
    const debit = Number(l.mvt_debit || 0);
    const credit = Number(l.mvt_credit || 0);
    const cloture = ouv + debit - credit;
    if (d === "USD") {
      u.ouvUsd += ouv;
      u.debitUsd += debit;
      u.creditUsd += credit;
      u.clotureUsd += cloture;
      u.n1Usd += Number(l.solde_n1 || 0);
    } else {
      u.ouvCdf += ouv;
      u.debitCdf += debit;
      u.creditCdf += credit;
      u.clotureCdf += cloture;
      u.n1Cdf += Number(l.solde_n1 || 0);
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
  comparatifN1,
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
  comparatifN1: boolean;
}) {
  const router = useRouter();
  const [recherche, setRecherche] = useState("");
  const unites = useMemo(() => pivotParCompte(lignes), [lignes]);
  const unitesFiltrees = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return unites;
    return unites.filter(
      (u) =>
        u.numero.toLowerCase().includes(q) || u.libelle.toLowerCase().includes(q)
    );
  }, [unites, recherche]);
  const tri = useTriTableau(
    unitesFiltrees,
    (u, cle) => {
      switch (cle) {
        case "compte":
          return u.numero;
        case "libelle":
          return u.libelle;
        case "ouvCdf":
          return u.ouvCdf;
        case "debitCdf":
          return u.debitCdf;
        case "creditCdf":
          return u.creditCdf;
        case "clotureCdf":
          return u.clotureCdf;
        case "sdCdf":
          return soldeDebiteur(u.clotureCdf);
        case "scCdf":
          return soldeCrediteur(u.clotureCdf);
        case "n1Cdf":
          return u.n1Cdf;
        case "ouvUsd":
          return u.ouvUsd;
        case "debitUsd":
          return u.debitUsd;
        case "creditUsd":
          return u.creditUsd;
        case "clotureUsd":
          return u.clotureUsd;
        case "sdUsd":
          return soldeDebiteur(u.clotureUsd);
        case "scUsd":
          return soldeCrediteur(u.clotureUsd);
        case "n1Usd":
          return u.n1Usd;
        default:
          return "";
      }
    },
    {
      compte: "texte",
      ouvCdf: "nombre",
      debitCdf: "nombre",
      creditCdf: "nombre",
      clotureCdf: "nombre",
      sdCdf: "nombre",
      scCdf: "nombre",
      n1Cdf: "nombre",
      ouvUsd: "nombre",
      debitUsd: "nombre",
      creditUsd: "nombre",
      clotureUsd: "nombre",
      sdUsd: "nombre",
      scUsd: "nombre",
      n1Usd: "nombre",
    }
  );

  const totCdf = unites.reduce(
    (s, u) => ({
      o: s.o + u.ouvCdf,
      d: s.d + u.debitCdf,
      c: s.c + u.creditCdf,
      cloture: s.cloture + u.clotureCdf,
      sd: s.sd + soldeDebiteur(u.clotureCdf),
      sc: s.sc + soldeCrediteur(u.clotureCdf),
      n1: s.n1 + u.n1Cdf,
    }),
    { o: 0, d: 0, c: 0, cloture: 0, sd: 0, sc: 0, n1: 0 }
  );
  const totUsd = unites.reduce(
    (s, u) => ({
      o: s.o + u.ouvUsd,
      d: s.d + u.debitUsd,
      c: s.c + u.creditUsd,
      cloture: s.cloture + u.clotureUsd,
      sd: s.sd + soldeDebiteur(u.clotureUsd),
      sc: s.sc + soldeCrediteur(u.clotureUsd),
      n1: s.n1 + u.n1Usd,
    }),
    { o: 0, d: 0, c: 0, cloture: 0, sd: 0, sc: 0, n1: 0 }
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
          <label>
            Rechercher
            <input
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Compte ou libellé"
            />
          </label>
          <BoutonImprimer label="Imprimer la balance" />
          <BoutonCsv
            label="Exporter la balance CSV"
            nomFichier="balance.csv"
            entetes={[
              "compte",
              "libelle",
              "ouverture_cdf",
              "debit_cdf",
              "credit_cdf",
              "cloture_cdf",
              "solde_debiteur_cdf",
              "solde_crediteur_cdf",
              "ouverture_usd",
              "debit_usd",
              "credit_usd",
              "cloture_usd",
              "solde_debiteur_usd",
              "solde_crediteur_usd",
            ]}
            lignes={unitesFiltrees.map((u) => [
              u.numero,
              u.libelle,
              u.ouvCdf,
              u.debitCdf,
              u.creditCdf,
              u.clotureCdf,
              soldeDebiteur(u.clotureCdf),
              soldeCrediteur(u.clotureCdf),
              u.ouvUsd,
              u.debitUsd,
              u.creditUsd,
              u.clotureUsd,
              soldeDebiteur(u.clotureUsd),
              soldeCrediteur(u.clotureUsd),
            ])}
          />
        </form>
        <p className="page-sub" style={{ marginBottom: 0 }}>
          Une ligne = un compte. Ouverture, mouvements et clôture en USD et en
          CDF, sans contrevaleur. Une caisse / banque / mobile money peut porter
          les deux devises sur le même numéro.
          {comparatifN1 ? " Le solde N−1 est celui de l’exercice précédent." : ""}
        </p>
      </div>

      <div className="panel" style={{ overflowX: "auto" }}>
        <h2 style={{ marginTop: 0 }}>Balance — USD | CDF</h2>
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
              <th colSpan={comparatifN1 ? 7 : 6} style={{ textAlign: "center" }}>
                USD
              </th>
              <th colSpan={comparatifN1 ? 7 : 6} style={{ textAlign: "center" }}>
                CDF
              </th>
            </tr>
            <tr>
              <ThTri cle="ouvUsd" tri={tri.tri} onTri={tri.changerTri} className="num">
                Ouverture
              </ThTri>
              <ThTri cle="debitUsd" tri={tri.tri} onTri={tri.changerTri} className="num">
                Débit
              </ThTri>
              <ThTri cle="creditUsd" tri={tri.tri} onTri={tri.changerTri} className="num">
                Crédit
              </ThTri>
              <ThTri cle="clotureUsd" tri={tri.tri} onTri={tri.changerTri} className="num">
                Clôture
              </ThTri>
              <ThTri cle="sdUsd" tri={tri.tri} onTri={tri.changerTri} className="num">
                Solde débiteur
              </ThTri>
              <ThTri cle="scUsd" tri={tri.tri} onTri={tri.changerTri} className="num">
                Solde créditeur
              </ThTri>
              {comparatifN1 ? (
                <ThTri cle="n1Usd" tri={tri.tri} onTri={tri.changerTri} className="num">
                  N−1
                </ThTri>
              ) : null}
              <ThTri cle="ouvCdf" tri={tri.tri} onTri={tri.changerTri} className="num">
                Ouverture
              </ThTri>
              <ThTri cle="debitCdf" tri={tri.tri} onTri={tri.changerTri} className="num">
                Débit
              </ThTri>
              <ThTri cle="creditCdf" tri={tri.tri} onTri={tri.changerTri} className="num">
                Crédit
              </ThTri>
              <ThTri cle="clotureCdf" tri={tri.tri} onTri={tri.changerTri} className="num">
                Clôture
              </ThTri>
              <ThTri cle="sdCdf" tri={tri.tri} onTri={tri.changerTri} className="num">
                Solde débiteur
              </ThTri>
              <ThTri cle="scCdf" tri={tri.tri} onTri={tri.changerTri} className="num">
                Solde créditeur
              </ThTri>
              {comparatifN1 ? (
                <ThTri cle="n1Cdf" tri={tri.tri} onTri={tri.changerTri} className="num">
                  N−1
                </ThTri>
              ) : null}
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
                <td className="num">{fmt(u.ouvUsd, "USD")}</td>
                <td className="num">{fmt(u.debitUsd, "USD")}</td>
                <td className="num">{fmt(u.creditUsd, "USD")}</td>
                <td className="num">{fmt(u.clotureUsd, "USD")}</td>
                <td className="num">{fmt(soldeDebiteur(u.clotureUsd), "USD")}</td>
                <td className="num">{fmt(soldeCrediteur(u.clotureUsd), "USD")}</td>
                {comparatifN1 ? (
                  <td className="num">{fmt(u.n1Usd, "USD")}</td>
                ) : null}
                <td className="num">{fmt(u.ouvCdf, "CDF")}</td>
                <td className="num">{fmt(u.debitCdf, "CDF")}</td>
                <td className="num">{fmt(u.creditCdf, "CDF")}</td>
                <td className="num">{fmt(u.clotureCdf, "CDF")}</td>
                <td className="num">{fmt(soldeDebiteur(u.clotureCdf), "CDF")}</td>
                <td className="num">{fmt(soldeCrediteur(u.clotureCdf), "CDF")}</td>
                {comparatifN1 ? (
                  <td className="num">{fmt(u.n1Cdf, "CDF")}</td>
                ) : null}
              </tr>
            ))}
            {unites.length === 0 ? (
              <tr>
                <td colSpan={comparatifN1 ? 16 : 14} className="muted">
                  Aucun compte sur l&apos;exercice.
                </td>
              </tr>
            ) : null}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={2}>Totaux</th>
              <th className="num">{fmt(totUsd.o, "USD")}</th>
              <th className="num">{fmt(totUsd.d, "USD")}</th>
              <th className="num">{fmt(totUsd.c, "USD")}</th>
              <th className="num">{fmt(totUsd.cloture, "USD")}</th>
              <th className="num">{fmt(totUsd.sd, "USD")}</th>
              <th className="num">{fmt(totUsd.sc, "USD")}</th>
              {comparatifN1 ? (
                <th className="num">{fmt(totUsd.n1, "USD")}</th>
              ) : null}
              <th className="num">{fmt(totCdf.o, "CDF")}</th>
              <th className="num">{fmt(totCdf.d, "CDF")}</th>
              <th className="num">{fmt(totCdf.c, "CDF")}</th>
              <th className="num">{fmt(totCdf.cloture, "CDF")}</th>
              <th className="num">{fmt(totCdf.sd, "CDF")}</th>
              <th className="num">{fmt(totCdf.sc, "CDF")}</th>
              {comparatifN1 ? (
                <th className="num">{fmt(totCdf.n1, "CDF")}</th>
              ) : null}
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
