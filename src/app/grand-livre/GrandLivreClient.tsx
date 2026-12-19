"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatMontantDevise, normalizeDevise } from "@/lib/currency";
import { libelleJournalAffiche } from "@/lib/saisie-journal";

type Compte = { id: string; numero: string; libelle: string };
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
  journal_code: string;
  numero_ecriture: number;
  ecriture_id: string;
};

export function GrandLivreClient({
  comptes,
  compteId,
  dateDebut,
  dateFin,
  mouvements,
}: {
  comptes: Compte[];
  compteId: string;
  dateDebut: string;
  dateFin: string;
  mouvements: Mouvement[];
}) {
  const router = useRouter();

  const soldesParDevise = new Map<string, number>();
  const rows = mouvements.map((m) => {
    const devise = normalizeDevise(m.devise);
    const prev = soldesParDevise.get(devise) || 0;
    const solde =
      Math.round((prev + Number(m.debit) - Number(m.credit)) * 100) / 100;
    soldesParDevise.set(devise, solde);
    return { ...m, devise, solde };
  });

  function apply(form: HTMLFormElement) {
    const fd = new FormData(form);
    const q = new URLSearchParams();
    const c = String(fd.get("compteId") || "");
    const d = String(fd.get("dateDebut") || "");
    const f = String(fd.get("dateFin") || "");
    if (c) q.set("compteId", c);
    if (d) q.set("debut", d);
    if (f) q.set("fin", f);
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
            <select name="compteId" defaultValue={compteId}>
              <option value="">Tous les comptes</option>
              {comptes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.numero} — {c.libelle}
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
            Afficher
          </button>
        </form>
      </div>
      <div className="panel">
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Compte</th>
              <th>Journal</th>
              <th>N°</th>
              <th>Libellé</th>
              <th className="num">Débit</th>
              <th className="num">Crédit</th>
              <th className="num">Solde cumulé</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m, i) => (
              <tr
                key={`${m.ecriture_id}-${i}`}
                className="clickable"
                onClick={() => router.push(`/ecritures/${m.ecriture_id}`)}
              >
                <td>{m.date_ecriture}</td>
                <td>
                  {m.numero} — {m.compte_libelle}
                </td>
                <td>{libelleJournalAffiche(m.journal_code)}</td>
                <td>{m.numero_ecriture}</td>
                <td>
                  <Link
                    href={`/ecritures/${m.ecriture_id}`}
                    onClick={(ev) => ev.stopPropagation()}
                  >
                    {m.ecriture_libelle}
                  </Link>
                </td>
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
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="muted">
                  Aucun mouvement sur la période.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
