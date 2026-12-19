"use client";

import { ThTri, useTriTableau } from "@/components/TriTableau";

export type ExportLigne = {
  type: string;
  titre: string;
  desc: string;
  href: string;
};

export function ExportTable({ lignes }: { lignes: ExportLigne[] }) {
  const tri = useTriTableau(
    lignes,
    (e, cle) => {
      switch (cle) {
        case "donnee":
          return e.titre;
        case "description":
          return e.desc;
        default:
          return "";
      }
    }
  );

  return (
    <table className="table">
      <thead>
        <tr>
          <ThTri cle="donnee" tri={tri.tri} onTri={tri.changerTri}>
            Donnée
          </ThTri>
          <ThTri cle="description" tri={tri.tri} onTri={tri.changerTri}>
            Description
          </ThTri>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {tri.lignesTriees.map((e) => (
          <tr key={e.type}>
            <td>{e.titre}</td>
            <td className="muted">{e.desc}</td>
            <td>
              <a className="btn" href={e.href}>
                Télécharger CSV
              </a>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
