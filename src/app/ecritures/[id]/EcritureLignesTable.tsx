"use client";

import { ThTri, useTriTableau } from "@/components/TriTableau";
import {
  formatMontantDevise,
  normalizeDevise,
  type DeviseCode,
} from "@/lib/currency";
import { montantDeviseTri } from "@/lib/tri-tableau";

export type EcritureLigneTable = {
  id: string;
  numero: string;
  compte_libelle: string;
  libelle: string | null;
  debit: string;
  credit: string;
  devise?: string | null;
};

export function EcritureLignesTable({
  lignes,
  libelleEntete,
  totalDebit,
  totalCredit,
  devisePiece,
}: {
  lignes: EcritureLigneTable[];
  libelleEntete: string;
  totalDebit: number;
  totalCredit: number;
  devisePiece: DeviseCode;
}) {
  const tri = useTriTableau(
    lignes,
    (l, cle) => {
      switch (cle) {
        case "compte":
          return `${l.numero} ${l.compte_libelle}`;
        case "libelle":
          return l.libelle || libelleEntete;
        case "devise":
          return normalizeDevise(l.devise);
        case "debit":
          return montantDeviseTri(l.debit, l.devise);
        case "credit":
          return montantDeviseTri(l.credit, l.devise);
        default:
          return "";
      }
    },
    { debit: "nombre", credit: "nombre" }
  );

  return (
    <table className="table">
      <thead>
        <tr>
          <ThTri cle="compte" tri={tri.tri} onTri={tri.changerTri}>
            Compte
          </ThTri>
          <ThTri cle="libelle" tri={tri.tri} onTri={tri.changerTri}>
            Libellé
          </ThTri>
          <ThTri cle="devise" tri={tri.tri} onTri={tri.changerTri}>
            Devise
          </ThTri>
          <ThTri
            cle="debit"
            tri={tri.tri}
            onTri={tri.changerTri}
            className="num"
          >
            Débit
          </ThTri>
          <ThTri
            cle="credit"
            tri={tri.tri}
            onTri={tri.changerTri}
            className="num"
          >
            Crédit
          </ThTri>
        </tr>
      </thead>
      <tbody>
        {tri.lignesTriees.map((l) => {
          const devise = normalizeDevise(l.devise);
          return (
            <tr key={l.id}>
              <td>
                {l.numero} — {l.compte_libelle}
              </td>
              <td>{l.libelle || libelleEntete}</td>
              <td>{devise}</td>
              <td className="num">{formatMontantDevise(l.debit, devise)}</td>
              <td className="num">{formatMontantDevise(l.credit, devise)}</td>
            </tr>
          );
        })}
      </tbody>
      <tfoot>
        <tr>
          <th colSpan={3}>Totaux</th>
          <th className="num">
            {formatMontantDevise(totalDebit, devisePiece)}
          </th>
          <th className="num">
            {formatMontantDevise(totalCredit, devisePiece)}
          </th>
        </tr>
      </tfoot>
    </table>
  );
}
