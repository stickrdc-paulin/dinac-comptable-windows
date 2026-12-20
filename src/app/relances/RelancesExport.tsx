"use client";

import { BoutonCsv } from "@/components/BoutonCsv";

export function RelancesExport({
  lignes,
}: {
  lignes: Array<{
    tiers: string;
    type: string;
    devise: string;
    solde: string;
    plusAncienne: string;
    jours: number;
    relance: string;
  }>;
}) {
  return (
    <BoutonCsv
      label="Exporter les relances CSV"
      nomFichier="relances.csv"
      entetes={["tiers", "type", "devise", "solde", "plus_ancienne", "jours", "relance"]}
      lignes={lignes.map((l) => [
        l.tiers,
        l.type,
        l.devise,
        l.solde,
        l.plusAncienne,
        l.jours,
        l.relance,
      ])}
    />
  );
}
