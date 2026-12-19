"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  ariaSortTriTableau,
  indicateurTriTableau,
  prochainTriTableau,
  sensPremierTri,
  trierTableau,
  type GenreTri,
  type TriTableau,
  type ValeurTri,
} from "@/lib/tri-tableau";

export function useTriTableau<T>(
  lignes: T[],
  lire: (ligne: T, cle: string) => ValeurTri,
  genres?: Record<string, GenreTri>
) {
  const [tri, setTri] = useState<TriTableau<string> | null>(null);
  const lignesTriees = useMemo(
    () => trierTableau(lignes, tri, lire),
    [lignes, tri, lire]
  );

  function changerTri(cle: string) {
    const genre = genres?.[cle] || "texte";
    setTri((actuel) => prochainTriTableau(actuel, cle, sensPremierTri(genre)));
  }

  return { tri, changerTri, lignesTriees };
}

export function ThTri({
  cle,
  tri,
  onTri,
  children,
  className,
  rowSpan,
}: {
  cle: string;
  tri: TriTableau<string> | null;
  onTri: (cle: string) => void;
  children: ReactNode;
  className?: string;
  rowSpan?: number;
}) {
  return (
    <th
      className={className}
      rowSpan={rowSpan}
      aria-sort={ariaSortTriTableau(tri, cle)}
    >
      <button type="button" className="tri-entete" onClick={() => onTri(cle)}>
        {children}
        {indicateurTriTableau(tri, cle)}
      </button>
    </th>
  );
}
