"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import { CompteNumeroChamp } from "@/components/CompteNumeroChamp";
import { BoutonCsv } from "@/components/BoutonCsv";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import { formatMontantDevise, normalizeDevise } from "@/lib/currency";
import { journalLibelleAvecCode } from "@/lib/saisie-journal";
import { montantDeviseTri } from "@/lib/tri-tableau";

type Compte = { id: string; numero: string; libelle: string };
type AxeOpt = { id: string; code: string; libelle: string };
type Mouvement = {
  compte_id: string;
  numero: string;
  compte_libelle: string;
  date_ecriture: string;
  piece: string | null;
  ecriture_libelle: string;
  debit: string;
  credit: string;
  devise?: string;
  lettrage?: string | null;
  journal_code: string;
  numero_ecriture: number;
  ecriture_id: string;
  contrepartie?: string | null;
};
type Ouverture = {
  compte_id: string;
  numero: string;
  compte_libelle: string;
  devise: string;
  debit: string;
  credit: string;
};

export function GrandLivreClient({
  comptes,
  compteId,
  dateDebut,
  dateFin,
  axeProjetId,
  axeFondsId,
  axeBailleurId,
  projets,
  fonds,
  bailleurs,
  mouvements,
  ouvertures,
  filtreLettrage,
  recherche,
}: {
  comptes: Compte[];
  compteId: string;
  dateDebut: string;
  dateFin: string;
  axeProjetId: string;
  axeFondsId: string;
  axeBailleurId: string;
  projets: AxeOpt[];
  fonds: AxeOpt[];
  bailleurs: AxeOpt[];
  mouvements: Mouvement[];
  ouvertures: Ouverture[];
  filtreLettrage: string;
  recherche: string;
}) {
  const router = useRouter();
  const [compteFiltreId, setCompteFiltreId] = useState(compteId);

  const soldesParCompte = new Map<string, number>();
  for (const o of ouvertures) {
    const devise = normalizeDevise(o.devise);
    const cle = `${o.compte_id}|${devise}`;
    const solde =
      Math.round((Number(o.debit) - Number(o.credit)) * 100) / 100;
    soldesParCompte.set(cle, solde);
  }
  const ouverturesAffichees = ouvertures
    .map((o) => {
      const devise = normalizeDevise(o.devise);
      const solde =
        Math.round((Number(o.debit) - Number(o.credit)) * 100) / 100;
      return { ...o, devise, solde };
    })
    .filter((o) => compteId || Math.abs(o.solde) >= 0.005);
  if (compteId) {
    const compte = comptes.find((c) => c.id === compteId);
    if (compte) {
      for (const devise of ["USD", "CDF"] as const) {
        const aMouvement = mouvements.some(
          (m) => normalizeDevise(m.devise) === devise
        );
        const aOuverture = ouverturesAffichees.some((o) => o.devise === devise);
        if (aMouvement && !aOuverture) {
          ouverturesAffichees.push({
            compte_id: compte.id,
            numero: compte.numero,
            compte_libelle: compte.libelle,
            devise,
            debit: "0",
            credit: "0",
            solde: 0,
          });
        }
      }
    }
  }
  const rowsAvecSolde = mouvements.map((m) => {
    const devise = normalizeDevise(m.devise);
    const cle = `${m.compte_id}|${devise}`;
    const prev = soldesParCompte.get(cle) || 0;
    const solde =
      Math.round((prev + Number(m.debit) - Number(m.credit)) * 100) / 100;
    soldesParCompte.set(cle, solde);
    return { ...m, devise, solde };
  });
  const totauxPeriode = new Map<
    string,
    { devise: "CDF" | "USD"; debit: number; credit: number; cloture: number }
  >();
  for (const o of ouverturesAffichees) {
    totauxPeriode.set(`${o.compte_id}|${o.devise}`, {
      devise: o.devise,
      debit: 0,
      credit: 0,
      cloture: o.solde,
    });
  }
  for (const m of rowsAvecSolde) {
    const cle = `${m.compte_id}|${m.devise}`;
    const prev = totauxPeriode.get(cle) || {
      devise: m.devise,
      debit: 0,
      credit: 0,
      cloture: 0,
    };
    prev.debit = Math.round((prev.debit + Number(m.debit)) * 100) / 100;
    prev.credit = Math.round((prev.credit + Number(m.credit)) * 100) / 100;
    prev.cloture = m.solde;
    totauxPeriode.set(cle, prev);
  }
  const totauxCdf = [...totauxPeriode.values()]
    .filter((t) => t.devise === "CDF")
    .reduce(
      (s, t) => ({
        debit: s.debit + t.debit,
        credit: s.credit + t.credit,
      }),
      { debit: 0, credit: 0 }
    );
  const totauxUsd = [...totauxPeriode.values()]
    .filter((t) => t.devise === "USD")
    .reduce(
      (s, t) => ({
        debit: s.debit + t.debit,
        credit: s.credit + t.credit,
      }),
      { debit: 0, credit: 0 }
    );
  const rows = rowsAvecSolde.filter((m) => {
    const code = String(m.lettrage || "").trim();
    if (filtreLettrage === "ouvert") return !code;
    if (filtreLettrage === "lettre") return Boolean(code);
    const q = recherche.trim().toLowerCase();
    if (!q) return true;
    return [m.piece || "", m.ecriture_libelle, m.contrepartie || "", String(m.numero_ecriture)]
      .join(" ")
      .toLowerCase()
      .includes(q);
  });
  const totauxMensuels = (() => {
    const map = new Map<string, { mois: string; debitCdf: number; creditCdf: number; debitUsd: number; creditUsd: number }>();
    for (const m of rows) {
      const mois = String(m.date_ecriture || "").slice(0, 7);
      const prev = map.get(mois) || { mois, debitCdf: 0, creditCdf: 0, debitUsd: 0, creditUsd: 0 };
      if (normalizeDevise(m.devise) === "USD") {
        prev.debitUsd = Math.round((prev.debitUsd + Number(m.debit)) * 100) / 100;
        prev.creditUsd = Math.round((prev.creditUsd + Number(m.credit)) * 100) / 100;
      } else {
        prev.debitCdf = Math.round((prev.debitCdf + Number(m.debit)) * 100) / 100;
        prev.creditCdf = Math.round((prev.creditCdf + Number(m.credit)) * 100) / 100;
      }
      map.set(mois, prev);
    }
    return [...map.values()].sort((a, b) => a.mois.localeCompare(b.mois));
  })();
  const tri = useTriTableau(
    rows,
    (m, cle) => {
      switch (cle) {
        case "date":
          return m.date_ecriture;
        case "compte":
          return `${m.numero} ${m.compte_libelle}`;
        case "journal":
          return journalLibelleAvecCode(m.journal_code);
        case "numero":
          return m.numero_ecriture;
        case "piece":
          return m.piece || "";
        case "lettrage":
          return m.lettrage || "";
        case "libelle":
          return m.ecriture_libelle;
        case "contrepartie":
          return m.contrepartie || "";
        case "debit":
          return montantDeviseTri(m.debit, m.devise);
        case "credit":
          return montantDeviseTri(m.credit, m.devise);
        case "solde":
          return montantDeviseTri(m.solde, m.devise);
        default:
          return "";
      }
    },
    {
      date: "date",
      numero: "nombre",
      debit: "nombre",
      credit: "nombre",
      solde: "nombre",
    }
  );

  function apply(form: HTMLFormElement) {
    const fd = new FormData(form);
    const q = new URLSearchParams();
    const c = String(fd.get("compteId") || "");
    const d = String(fd.get("dateDebut") || "");
    const f = String(fd.get("dateFin") || "");
    const projet = String(fd.get("projet") || "");
    const fondsId = String(fd.get("fonds") || "");
    const bailleur = String(fd.get("bailleur") || "");
    const lettrage = String(fd.get("lettrage") || "");
    const qte = String(fd.get("q") || "").trim();
    if (c) q.set("compteId", c);
    if (lettrage) q.set("lettrage", lettrage);
    if (d) q.set("debut", d);
    if (f) q.set("fin", f);
    if (projet) q.set("projet", projet);
    if (fondsId) q.set("fonds", fondsId);
    if (bailleur) q.set("bailleur", bailleur);
    if (qte) q.set("q", qte);
    router.push(`/grand-livre?${q.toString()}`);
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
            Compte
            <input type="hidden" name="compteId" value={compteFiltreId} />
            <CompteNumeroChamp
              testId="gl-compte"
              comptes={comptes}
              value={compteFiltreId}
              onChange={setCompteFiltreId}
              placeholder="Numéro, vide = tous les comptes"
            />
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
          <label>
            Lettrage
            <select name="lettrage" defaultValue={filtreLettrage}>
              <option value="">Tous</option>
              <option value="ouvert">Non lettrés</option>
              <option value="lettre">Lettrés</option>
            </select>
          </label>
          <label>
            Rechercher
            <input
              type="search"
              name="q"
              defaultValue={recherche}
              placeholder="Pièce, libellé ou contrepartie"
            />
          </label>
          <button className="btn" type="submit">
            Afficher
          </button>
          <BoutonImprimer label="Imprimer le grand livre" />
          <BoutonCsv
            label="Exporter le grand livre CSV"
            nomFichier="grand-livre.csv"
            entetes={[
              "date",
              "compte",
              "journal",
              "numero",
              "piece",
              "libelle",
              "contrepartie",
              "lettrage",
              "debit",
              "credit",
              "solde",
              "devise",
            ]}
            lignes={[
              ...ouverturesAffichees.map((o) => [
                dateDebut,
                `${o.numero} — ${o.compte_libelle}`,
                "",
                "",
                "",
                "Solde d’ouverture",
                "",
                "",
                o.solde >= 0 ? o.solde : 0,
                o.solde < 0 ? Math.abs(o.solde) : 0,
                o.solde,
                o.devise,
              ]),
              ...rows.map((m) => [
                m.date_ecriture,
                `${m.numero} — ${m.compte_libelle}`,
                journalLibelleAvecCode(m.journal_code),
                m.numero_ecriture,
                m.piece || "",
                m.ecriture_libelle,
                m.contrepartie || "",
                m.lettrage || "",
                m.debit,
                m.credit,
                m.solde,
                m.devise,
              ]),
            ]}
          />
          {compteId ? (
            <Link className="btn secondary" href={`/lettrage-comptes?compteId=${compteId}`}>
              Lettrer ce compte
            </Link>
          ) : null}
        </form>
      </div>
      <div className="panel">
        <table className="table">
          <thead>
            <tr>
              <ThTri cle="date" tri={tri.tri} onTri={tri.changerTri}>
                Date
              </ThTri>
              <ThTri cle="compte" tri={tri.tri} onTri={tri.changerTri}>
                Compte
              </ThTri>
              <ThTri cle="journal" tri={tri.tri} onTri={tri.changerTri}>
                Journal
              </ThTri>
              <ThTri cle="numero" tri={tri.tri} onTri={tri.changerTri}>
                N°
              </ThTri>
              <ThTri cle="piece" tri={tri.tri} onTri={tri.changerTri}>
                Pièce
              </ThTri>
              <ThTri cle="libelle" tri={tri.tri} onTri={tri.changerTri}>
                Libellé
              </ThTri>
              <ThTri cle="contrepartie" tri={tri.tri} onTri={tri.changerTri}>
                Contrepartie
              </ThTri>
              <ThTri cle="lettrage" tri={tri.tri} onTri={tri.changerTri}>
                Lettrage
              </ThTri>
              <ThTri cle="debit" tri={tri.tri} onTri={tri.changerTri} className="num">
                Débit
              </ThTri>
              <ThTri cle="credit" tri={tri.tri} onTri={tri.changerTri} className="num">
                Crédit
              </ThTri>
              <ThTri cle="solde" tri={tri.tri} onTri={tri.changerTri} className="num">
                Solde cumulé
              </ThTri>
            </tr>
          </thead>
          <tbody>
            {ouverturesAffichees.map((o) => (
              <tr key={`ouv-${o.compte_id}-${o.devise}`}>
                <td>{dateDebut}</td>
                <td>
                  {o.numero} — {o.compte_libelle}
                </td>
                <td></td>
                <td></td>
                <td></td>
                <td>Solde d’ouverture</td>
                <td>—</td>
                <td>—</td>
                <td className="num">
                  {formatMontantDevise(o.solde >= 0 ? o.solde : 0, o.devise)}
                </td>
                <td className="num">
                  {formatMontantDevise(o.solde < 0 ? Math.abs(o.solde) : 0, o.devise)}
                </td>
                <td className="num">{formatMontantDevise(o.solde, o.devise)}</td>
              </tr>
            ))}
            {tri.lignesTriees.map((m, i) => (
              <tr
                key={`${m.ecriture_id}-${i}`}
                className="clickable"
                onClick={() => router.push(`/ecritures/${m.ecriture_id}`)}
              >
                <td>{m.date_ecriture}</td>
                <td>
                  {m.numero} — {m.compte_libelle}
                </td>
                <td>{journalLibelleAvecCode(m.journal_code)}</td>
                <td>{m.numero_ecriture}</td>
                <td>{m.piece || "—"}</td>
                <td>
                  <Link
                    href={`/ecritures/${m.ecriture_id}`}
                    onClick={(ev) => ev.stopPropagation()}
                  >
                    {m.ecriture_libelle}
                  </Link>
                </td>
                <td>{m.contrepartie || "—"}</td>
                <td>{m.lettrage || "—"}</td>
                <td className="num">
                  {formatMontantDevise(m.debit, m.devise)}
                </td>
                <td className="num">
                  {formatMontantDevise(m.credit, m.devise)}
                </td>
                <td className="num">
                  {formatMontantDevise(m.solde, m.devise)}
                </td>
              </tr>
            ))}
            {rows.length === 0 && ouverturesAffichees.length === 0 ? (
              <tr>
                <td colSpan={11} className="muted">
                  Aucun mouvement sur la période.
                </td>
              </tr>
            ) : null}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={8}>Total période USD</th>
              <th className="num">{formatMontantDevise(totauxUsd.debit, "USD")}</th>
              <th className="num">{formatMontantDevise(totauxUsd.credit, "USD")}</th>
              <th></th>
            </tr>
            <tr>
              <th colSpan={8}>Total période CDF</th>
              <th className="num">{formatMontantDevise(totauxCdf.debit, "CDF")}</th>
              <th className="num">{formatMontantDevise(totauxCdf.credit, "CDF")}</th>
              <th></th>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="panel">
        <h2 style={{ marginTop: 0 }}>Totaux mensuels</h2>
        <table className="table">
          <thead>
            <tr>
              <th>Mois</th>
              <th className="num">Débit USD</th>
              <th className="num">Crédit USD</th>
              <th className="num">Débit CDF</th>
              <th className="num">Crédit CDF</th>
            </tr>
          </thead>
          <tbody>
            {totauxMensuels.map((t) => (
              <tr key={t.mois}>
                <td>{t.mois}</td>
                <td className="num">{formatMontantDevise(t.debitUsd, "USD")}</td>
                <td className="num">{formatMontantDevise(t.creditUsd, "USD")}</td>
                <td className="num">{formatMontantDevise(t.debitCdf, "CDF")}</td>
                <td className="num">{formatMontantDevise(t.creditCdf, "CDF")}</td>
              </tr>
            ))}
            {totauxMensuels.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted">
                  Aucun total mensuel sur la période.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
