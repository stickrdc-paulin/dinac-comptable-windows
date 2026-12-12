"use client";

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

export function EtatsClient({
  type,
  dateDebut,
  dateFin,
  lignes,
  totalCharges,
  totalProduits,
  resultat,
}: {
  type: string;
  dateDebut: string;
  dateFin: string;
  lignes: Ligne[];
  totalCharges: number;
  totalProduits: number;
  resultat: number;
}) {
  const router = useRouter();

  function apply(form: HTMLFormElement) {
    const fd = new FormData(form);
    const q = new URLSearchParams();
    q.set("type", String(fd.get("type") || "cdr"));
    const d = String(fd.get("dateDebut") || "");
    const f = String(fd.get("dateFin") || "");
    if (d) q.set("debut", d);
    if (f) q.set("fin", f);
    router.push(`/etats?${q.toString()}`);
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
            État
            <select name="type" defaultValue={type}>
              <option value="emplois-ressources">Emplois–ressources (SYCEBNL)</option>
              <option value="cdr">Compte de résultat</option>
              <option value="situation">Situation (classes 1–5)</option>
              <option value="balance">Balance générale</option>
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
            href={`/api/export/${type === "cdr" ? "balance" : type === "balance" ? "balance" : "balance"}?debut=${dateDebut}&fin=${dateFin}`}
          >
            Export CSV lié
          </Link>
        </form>
      </div>

      {type === "cdr" || type === "emplois-ressources" ? (
        <div className="panel">
          <h2>
            {type === "emplois-ressources"
              ? "Emplois–ressources SYCEBNL (classes 6 et 7)"
              : "Compte de résultat (classes 6 et 7)"}
          </h2>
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
      ) : (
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
      )}
    </>
  );
}
