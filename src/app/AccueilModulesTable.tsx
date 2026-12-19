"use client";

import Link from "next/link";
import { ThTri, useTriTableau } from "@/components/TriTableau";

export type AccueilModule = {
  slug: string;
  titre: string;
  statut: string;
};

export function AccueilModulesTable({ modules }: { modules: AccueilModule[] }) {
  const tri = useTriTableau(
    modules,
    (m, cle) => {
      switch (cle) {
        case "fonction":
          return m.titre;
        case "statut":
          return m.statut === "actif" ? "Disponible" : "Prochaine livraison";
        default:
          return "";
      }
    }
  );

  return (
    <table className="table">
      <thead>
        <tr>
          <ThTri cle="fonction" tri={tri.tri} onTri={tri.changerTri}>
            Fonction
          </ThTri>
          <ThTri cle="statut" tri={tri.tri} onTri={tri.changerTri}>
            Statut
          </ThTri>
        </tr>
      </thead>
      <tbody>
        {tri.lignesTriees.map((m) => (
          <tr key={m.slug}>
            <td>
              <Link href={`/${m.slug}`}>{m.titre}</Link>
            </td>
            <td>
              {m.statut === "actif" ? (
                <span className="badge ok">Disponible</span>
              ) : (
                <span className="badge warn">Prochaine livraison</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
