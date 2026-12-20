"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BoutonCsv } from "@/components/BoutonCsv";

export type SuiviCellule = { texte: string; href?: string };

export function SuiviTableClient({
  placeholder,
  csvLabel,
  csvFichier,
  entetes,
  lignes,
  vide,
}: {
  placeholder: string;
  csvLabel: string;
  csvFichier: string;
  entetes: string[];
  lignes: SuiviCellule[][];
  vide: string;
}) {
  const [recherche, setRecherche] = useState("");
  const filtrees = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return lignes;
    return lignes.filter((ligne) =>
      ligne.some((cellule) => cellule.texte.toLowerCase().includes(q))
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
            placeholder={placeholder}
          />
        </label>{" "}
        <BoutonCsv
          label={csvLabel}
          nomFichier={csvFichier}
          entetes={entetes}
          lignes={filtrees.map((ligne) => ligne.map((cellule) => cellule.texte))}
        />
      </p>
      <table className="table">
        <thead>
          <tr>
            {entetes.map((entete) => (
              <th key={entete}>{entete}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filtrees.length === 0 ? (
            <tr>
              <td colSpan={entetes.length}>{vide}</td>
            </tr>
          ) : (
            filtrees.map((ligne, i) => (
              <tr key={i}>
                {ligne.map((cellule, j) => (
                  <td key={`${i}-${j}`}>
                    {cellule.href ? (
                      <Link href={cellule.href}>{cellule.texte}</Link>
                    ) : (
                      cellule.texte
                    )}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </>
  );
}
