"use client";

import { useRouter } from "next/navigation";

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
  journal_code: string;
  numero_ecriture: number;
};

export function GrandLivreClient({
  comptes,
  compteId,
  mouvements,
}: {
  comptes: Compte[];
  compteId: string;
  mouvements: Mouvement[];
}) {
  const router = useRouter();

  let solde = 0;
  const rows = mouvements.map((m) => {
    solde += Number(m.debit) - Number(m.credit);
    return { ...m, solde: Math.round(solde * 100) / 100 };
  });

  return (
    <>
      <div className="panel">
        <label>
          Compte
          <select
            value={compteId}
            onChange={(e) => {
              const v = e.target.value;
              router.push(v ? `/grand-livre?compteId=${v}` : "/grand-livre");
            }}
          >
            <option value="">Tous les comptes</option>
            {comptes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.numero} — {c.libelle}
              </option>
            ))}
          </select>
        </label>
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
              <tr key={`${m.compte_id}-${m.numero_ecriture}-${i}`}>
                <td>{m.date_ecriture}</td>
                <td>
                  {m.numero} — {m.compte_libelle}
                </td>
                <td>{m.journal_code}</td>
                <td>{m.numero_ecriture}</td>
                <td>{m.ecriture_libelle}</td>
                <td className="num">{Number(m.debit).toFixed(2)}</td>
                <td className="num">{Number(m.credit).toFixed(2)}</td>
                <td className="num">{m.solde.toFixed(2)}</td>
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="muted">
                  Aucun mouvement.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
