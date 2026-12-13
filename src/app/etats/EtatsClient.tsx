"use client";

import { Fragment } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type Ligne = {
  classe: number;
  numero: string;
  libelle: string;
  total_debit: string;
  total_credit: string;
  solde: string;
};

type BilanPoste = {
  code: string;
  libelle: string;
  montant: number;
  lignes: { numero: string; libelle: string; montant: number }[];
};

type Bilan = {
  titre: string;
  sousTitre: string;
  norme: string;
  date: string;
  libelleEntite: string;
  exercice: string;
  equilibre: boolean;
  ecart: number;
  resultat: number;
  actif: { total: number; postes: BilanPoste[] };
  passif: { total: number; postes: BilanPoste[] };
};

function money(n: number) {
  return Number(n || 0).toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function BilanTable({
  titre,
  postes,
  total,
}: {
  titre: string;
  postes: BilanPoste[];
  total: number;
}) {
  return (
    <div className="panel">
      <h2>{titre}</h2>
      <table className="table">
        <thead>
          <tr>
            <th>N°</th>
            <th>Poste / compte</th>
            <th className="num">Montant</th>
          </tr>
        </thead>
        <tbody>
          {postes.map((p) => (
            <Fragment key={`p-${p.code}`}>
              <tr>
                <td colSpan={2}>
                  <strong>{p.libelle}</strong>
                </td>
                <td className="num">
                  <strong>{money(p.montant)}</strong>
                </td>
              </tr>
              {p.lignes.map((l) => (
                <tr key={`${p.code}-${l.numero}`}>
                  <td>{l.numero}</td>
                  <td>{l.libelle}</td>
                  <td className="num">{money(l.montant)}</td>
                </tr>
              ))}
            </Fragment>
          ))}
          <tr>
            <td colSpan={2}>
              <strong>Total {titre.toLowerCase()}</strong>
            </td>
            <td className="num">
              <strong>{money(total)}</strong>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function EtatsClient({
  type,
  dateDebut,
  dateFin,
  lignes,
  totalCharges,
  totalProduits,
  resultat,
  bilan,
}: {
  type: string;
  dateDebut: string;
  dateFin: string;
  lignes: Ligne[];
  totalCharges: number;
  totalProduits: number;
  resultat: number;
  bilan: Bilan | null;
}) {
  const router = useRouter();

  function apply(form: HTMLFormElement) {
    const fd = new FormData(form);
    const q = new URLSearchParams();
    q.set("type", String(fd.get("type") || "bilan"));
    const d = String(fd.get("dateDebut") || "");
    const f = String(fd.get("dateFin") || "");
    if (d) q.set("debut", d);
    if (f) q.set("fin", f);
    router.push(`/etats?${q.toString()}`);
  }

  const exportType =
    type === "bilan"
      ? "bilan"
      : type === "cdr"
        ? "cdr"
        : type === "emplois-ressources"
          ? "emplois-ressources"
          : type === "balance"
            ? "balance"
            : "balance";

  const exportLabel =
    type === "bilan"
      ? "Export Bilan CSV"
      : type === "cdr"
        ? "Export CDR CSV"
        : type === "emplois-ressources"
          ? "Export Emplois–ressources CSV"
          : "Export Balance CSV";

  return (
    <>
      <div className="panel no-print">
        <form
          className="filters"
          onSubmit={(e) => {
            e.preventDefault();
            apply(e.currentTarget);
          }}
        >
          <label>
            État
            <select name="type" defaultValue={type}>
              <option value="bilan">Bilan (OHADA SYCEBNL)</option>
              <option value="cdr">Compte de résultat (CDR)</option>
              <option value="emplois-ressources">Emplois–ressources (SMT)</option>
              <option value="balance">Balance générale</option>
              <option value="situation">Situation (classes 1–5)</option>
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
            Afficher
          </button>
          <Link
            className="btn secondary"
            href={`/api/export/${exportType}?debut=${dateDebut}&fin=${dateFin}`}
          >
            {exportLabel}
          </Link>
          <button
            className="btn secondary"
            type="button"
            onClick={() => window.print()}
          >
            Imprimer / PDF
          </button>
        </form>
      </div>

      {type === "bilan" && bilan ? (
        <div className="bilan-print-area">
          <div className="panel">
            <h2>{bilan.titre}</h2>
            <p className="page-sub">
              {bilan.norme} — {bilan.sousTitre}
            </p>
            <p>
              <strong>{bilan.libelleEntite}</strong>
              {bilan.exercice ? ` · ${bilan.exercice}` : ""} · au {bilan.date}
            </p>
            <p style={{ color: bilan.equilibre ? "#1f5c3a" : "#8b2e2e", fontWeight: 600 }}>
              {bilan.equilibre
                ? "Bilan équilibré (actif = passif)"
                : `Écart actif/passif : ${money(bilan.ecart)}`}
            </p>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "1rem",
            }}
          >
            <BilanTable
              titre="ACTIF"
              postes={bilan.actif.postes}
              total={bilan.actif.total}
            />
            <BilanTable
              titre="PASSIF"
              postes={bilan.passif.postes}
              total={bilan.passif.total}
            />
          </div>
        </div>
      ) : null}

      {type === "cdr" || type === "emplois-ressources" ? (
        <div className="panel">
          <h2>
            {type === "emplois-ressources"
              ? "Emplois–ressources (SMT) — classes 6 et 7"
              : "Compte de résultat (CDR) — classes 6 et 7"}
          </h2>
          <p className="page-sub">
            {type === "emplois-ressources"
              ? "Lecture projet SYCEBNL : emplois (charges) et ressources (produits)."
              : "Résultat = produits − charges."}
          </p>
          <table className="table">
            <thead>
              <tr>
                <th>Compte</th>
                <th>Libellé</th>
                <th>Classe</th>
                <th className="num">Débit</th>
                <th className="num">Crédit</th>
                <th className="num">
                  {type === "emplois-ressources" ? "Montant" : "Solde"}
                </th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.numero}>
                  <td>{l.numero}</td>
                  <td>{l.libelle}</td>
                  <td>{l.classe}</td>
                  <td className="num">{Number(l.total_debit).toFixed(2)}</td>
                  <td className="num">{Number(l.total_credit).toFixed(2)}</td>
                  <td className="num">
                    {type === "emplois-ressources"
                      ? (
                          l.classe === 6
                            ? Number(l.total_debit) - Number(l.total_credit)
                            : Number(l.total_credit) - Number(l.total_debit)
                        ).toFixed(2)
                      : Number(l.solde).toFixed(2)}
                  </td>
                </tr>
              ))}
              {lignes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted">
                    Aucun mouvement charges/produits sur la période.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
          <div className="grid-form" style={{ marginTop: "0.75rem" }}>
            <div>
              <span className="muted">
                {type === "emplois-ressources"
                  ? "Total emplois (cl. 6)"
                  : "Total charges (cl. 6)"}
              </span>
              <div className="num">{totalCharges.toFixed(2)}</div>
            </div>
            <div>
              <span className="muted">
                {type === "emplois-ressources"
                  ? "Total ressources (cl. 7)"
                  : "Total produits (cl. 7)"}
              </span>
              <div className="num">{totalProduits.toFixed(2)}</div>
            </div>
            <div>
              <span className="muted">
                {type === "emplois-ressources"
                  ? "Solde (ressources − emplois)"
                  : "Résultat (produits − charges)"}
              </span>
              <div className="num">
                <strong>{resultat.toFixed(2)}</strong>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {type === "situation" || type === "balance" ? (
        <div className="panel">
          <h2>
            {type === "situation"
              ? "Situation — classes 1 à 5"
              : "Balance générale"}
          </h2>
          <table className="table">
            <thead>
              <tr>
                <th>Compte</th>
                <th>Libellé</th>
                <th>Classe</th>
                <th className="num">Débit</th>
                <th className="num">Crédit</th>
                <th className="num">Solde</th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.numero}>
                  <td>{l.numero}</td>
                  <td>{l.libelle}</td>
                  <td>{l.classe}</td>
                  <td className="num">{Number(l.total_debit).toFixed(2)}</td>
                  <td className="num">{Number(l.total_credit).toFixed(2)}</td>
                  <td className="num">{Number(l.solde).toFixed(2)}</td>
                </tr>
              ))}
              {lignes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted">
                    Aucun mouvement sur la période.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : null}
    </>
  );
}
