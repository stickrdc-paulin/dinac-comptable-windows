/**
 * Bridge SYCEBNL pour dinac-android — délègue au référentiel partagé.
 */
export {
  roundMoney,
  isBalanced,
  isTresorerieJournal,
  validateEcritureSycebnl,
  comptesAutorises,
  UI_SIGLE,
} from "../../dinac-referentiel-sycebnl/rules.js";

export {
  computeBilanSycebnl,
  appliquerComparatifN1,
  bilanToCsv,
  buildAnnexesSycebnl,
} from "../../dinac-referentiel-sycebnl/bilan.js";

export type LigneSaisie = {
  compteId?: string;
  compte_id?: string;
  debit?: number;
  credit?: number;
  libelle?: string;
  tiersId?: string;
  tiers_id?: string;
};

function deviseLigneAndroid(l: any, compte: any) {
  const raw = String(l?.devise || compte?.devise || "CDF")
    .trim()
    .toUpperCase();
  return raw === "USD" || raw === "US$" || raw === "$" ? "USD" : "CDF";
}

export function computeEmploisRessources(
  ecritures: any[],
  comptes: any[]
): {
  emplois: number;
  ressources: number;
  solde: number;
  emploisCdf: number;
  emploisUsd: number;
  ressourcesCdf: number;
  ressourcesUsd: number;
  soldeCdf: number;
  soldeUsd: number;
  lignesEmplois: {
    numero: string;
    libelle: string;
    montant: number;
    montantCdf: number;
    montantUsd: number;
  }[];
  lignesRessources: {
    numero: string;
    libelle: string;
    montant: number;
    montantCdf: number;
    montantUsd: number;
  }[];
} {
  const byId = new Map(comptes.map((c) => [c.id, c]));
  const emp = new Map<
    string,
    {
      numero: string;
      libelle: string;
      montant: number;
      montantCdf: number;
      montantUsd: number;
    }
  >();
  const res = new Map<
    string,
    {
      numero: string;
      libelle: string;
      montant: number;
      montantCdf: number;
      montantUsd: number;
    }
  >();

  for (const e of ecritures || []) {
    for (const l of e.lignes || []) {
      const c = byId.get(l.compte_id || l.compteId);
      if (!c) continue;
      const classe = Number(c.classe || String(c.numero || "0")[0] || 0);
      const d = Number(l.debit || 0);
      const cr = Number(l.credit || 0);
      const usd = deviseLigneAndroid(l, c) === "USD";
      if (classe === 6) {
        const m = d - cr;
        if (!m) continue;
        const row = emp.get(c.numero) || {
          numero: c.numero,
          libelle: c.libelle,
          montant: 0,
          montantCdf: 0,
          montantUsd: 0,
        };
        if (usd) row.montantUsd += m;
        else row.montantCdf += m;
        row.montant = row.montantCdf;
        emp.set(c.numero, row);
      } else if (classe === 7) {
        const m = cr - d;
        if (!m) continue;
        const row = res.get(c.numero) || {
          numero: c.numero,
          libelle: c.libelle,
          montant: 0,
          montantCdf: 0,
          montantUsd: 0,
        };
        if (usd) row.montantUsd += m;
        else row.montantCdf += m;
        row.montant = row.montantCdf;
        res.set(c.numero, row);
      }
    }
  }

  const lignesEmplois = [...emp.values()]
    .filter((r) => Math.abs(r.montantCdf) >= 0.005 || Math.abs(r.montantUsd) >= 0.005)
    .sort((a, b) => a.numero.localeCompare(b.numero));
  const lignesRessources = [...res.values()]
    .filter((r) => Math.abs(r.montantCdf) >= 0.005 || Math.abs(r.montantUsd) >= 0.005)
    .sort((a, b) => a.numero.localeCompare(b.numero));
  const emploisCdf =
    Math.round(lignesEmplois.reduce((s, r) => s + r.montantCdf, 0) * 100) / 100;
  const emploisUsd =
    Math.round(lignesEmplois.reduce((s, r) => s + r.montantUsd, 0) * 100) / 100;
  const ressourcesCdf =
    Math.round(lignesRessources.reduce((s, r) => s + r.montantCdf, 0) * 100) / 100;
  const ressourcesUsd =
    Math.round(lignesRessources.reduce((s, r) => s + r.montantUsd, 0) * 100) / 100;
  return {
    emplois: emploisCdf,
    ressources: ressourcesCdf,
    solde: Math.round((ressourcesCdf - emploisCdf) * 100) / 100,
    emploisCdf,
    emploisUsd,
    ressourcesCdf,
    ressourcesUsd,
    soldeCdf: Math.round((ressourcesCdf - emploisCdf) * 100) / 100,
    soldeUsd: Math.round((ressourcesUsd - emploisUsd) * 100) / 100,
    lignesEmplois,
    lignesRessources,
  };
}
