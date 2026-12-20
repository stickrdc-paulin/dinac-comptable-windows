"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BoutonCsv } from "@/components/BoutonCsv";

export type RelanceLigne = {
  tiersId: string;
  href: string | null;
  nom: string;
  type: string;
  devise: string;
  solde: string;
  plusAncienne: string;
  jours: number;
  relance: string;
  texte: string | null;
};

export function RelancesClient({ lignes }: { lignes: RelanceLigne[] }) {
  const [recherche, setRecherche] = useState("");
  const filtrees = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return lignes;
    return lignes.filter((ligne) =>
      [
        ligne.nom,
        ligne.type,
        ligne.devise,
        ligne.solde,
        ligne.plusAncienne,
        String(ligne.jours),
        ligne.relance,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [lignes, recherche]);

  return (
    <>
      <p className="no-print">
        <label>
          Rechercher{" "}
          <input
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Tiers, type, devise ou relance"
          />
        </label>{" "}
        <BoutonCsv
          label="Exporter les relances CSV"
          nomFichier="relances.csv"
          entetes={["tiers", "type", "devise", "solde", "plus_ancienne", "jours", "relance"]}
          lignes={filtrees.map((ligne) => [
            ligne.nom,
            ligne.type,
            ligne.devise,
            ligne.solde,
            ligne.plusAncienne,
            ligne.jours,
            ligne.relance,
          ])}
        />
      </p>
      <table className="table">
        <thead>
          <tr>
            <th>Tiers</th>
            <th>Type</th>
            <th>Devise</th>
            <th>Solde ouvert</th>
            <th>Plus ancienne</th>
            <th>Jours</th>
            <th>Relance</th>
          </tr>
        </thead>
        <tbody>
          {filtrees.length === 0 ? (
            <tr>
              <td colSpan={7}>Aucun solde de tiers à relancer.</td>
            </tr>
          ) : (
            filtrees.map((ligne) => (
              <tr key={`${ligne.tiersId}-${ligne.devise}`}>
                <td>
                  {ligne.href ? (
                    <Link href={ligne.href}>{ligne.nom}</Link>
                  ) : (
                    ligne.nom
                  )}
                </td>
                <td>{ligne.type || "—"}</td>
                <td>{ligne.devise}</td>
                <td>{ligne.solde}</td>
                <td>{ligne.plusAncienne}</td>
                <td>{ligne.jours}</td>
                <td>
                  <div>{ligne.relance}</div>
                  {ligne.texte ? (
                    <pre
                      className="muted"
                      style={{
                        whiteSpace: "pre-wrap",
                        margin: "0.35rem 0 0",
                        fontFamily: "inherit",
                      }}
                    >
                      {ligne.texte}
                    </pre>
                  ) : null}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </>
  );
}
