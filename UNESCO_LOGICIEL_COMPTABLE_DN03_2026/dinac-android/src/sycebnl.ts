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

function roundAndroid(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

function familleTresoAndroid(numero: string, libelle?: string) {
  const n = String(numero || "");
  const lib = String(libelle || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
  if (/caisse/.test(lib)) return "caisse";
  if (/mobile|money|electronique/.test(lib)) return "mobile";
  if (/^55/.test(n)) return "mobile";
  if (/^57/.test(n)) return "caisse";
  if (/^52/.test(n) || /^53/.test(n) || /^54/.test(n)) return "banque";
  if (/banque/.test(lib)) return "banque";
  return "autre";
}

export function computeRecoTresorerie(
  ecritures: any[],
  comptes: any[],
  dateDebut?: string | null
) {
  const byId = new Map((comptes || []).map((c) => [c.id, c]));
  const ouvMap = new Map<
    string,
    { numero: string; libelle: string; soldeCdf: number; soldeUsd: number }
  >();
  for (const c of comptes || []) {
    if (Number(c.classe) !== 5 || c.actif === false) continue;
    ouvMap.set(c.numero, {
      numero: c.numero,
      libelle: c.libelle,
      soldeCdf: 0,
      soldeUsd: 0,
    });
  }
  if (dateDebut) {
    for (const e of ecritures || []) {
      const dte = String(e.date_ecriture || e.date || "");
      if (!dte || dte >= dateDebut) continue;
      for (const l of e.lignes || []) {
        const c = byId.get(l.compte_id || l.compteId);
        if (!c || Number(c.classe) !== 5) continue;
        const delta = roundAndroid(Number(l.debit || 0) - Number(l.credit || 0));
        const row = ouvMap.get(c.numero) || {
          numero: c.numero,
          libelle: c.libelle,
          soldeCdf: 0,
          soldeUsd: 0,
        };
        if (deviseLigneAndroid(l, c) === "USD") {
          row.soldeUsd = roundAndroid(row.soldeUsd + delta);
        } else {
          row.soldeCdf = roundAndroid(row.soldeCdf + delta);
        }
        ouvMap.set(c.numero, row);
      }
    }
  }

  const mvtMap = new Map<
    string,
    {
      libelle: string;
      debitCdf: number;
      creditCdf: number;
      debitUsd: number;
      creditUsd: number;
    }
  >();
  for (const e of ecritures || []) {
    const dte = String(e.date_ecriture || e.date || "");
    if (dateDebut && dte && dte < dateDebut) continue;
    for (const l of e.lignes || []) {
      const c = byId.get(l.compte_id || l.compteId);
      if (!c || c.actif === false) continue;
      const classe = Number(c.classe || String(c.numero || "0")[0] || 0);
      if (classe !== 5) continue;
      const d = roundAndroid(Number(l.debit || 0));
      const cr = roundAndroid(Number(l.credit || 0));
      const usd = deviseLigneAndroid(l, c) === "USD";
      const row = mvtMap.get(c.numero) || {
        libelle: c.libelle,
        debitCdf: 0,
        creditCdf: 0,
        debitUsd: 0,
        creditUsd: 0,
      };
      if (usd) {
        row.debitUsd = roundAndroid(row.debitUsd + d);
        row.creditUsd = roundAndroid(row.creditUsd + cr);
      } else {
        row.debitCdf = roundAndroid(row.debitCdf + d);
        row.creditCdf = roundAndroid(row.creditCdf + cr);
      }
      mvtMap.set(c.numero, row);
    }
  }

  const numeros = new Set([...ouvMap.keys(), ...mvtMap.keys()]);
  const lignes: {
    numero: string;
    libelle: string;
    famille: string;
    ouvertureCdf: number;
    debitsCdf: number;
    creditsCdf: number;
    clotureCdf: number;
    ouvertureUsd: number;
    debitsUsd: number;
    creditsUsd: number;
    clotureUsd: number;
  }[] = [];
  for (const numero of [...numeros].sort()) {
    const ouvRow = ouvMap.get(numero);
    const m = mvtMap.get(numero);
    const ouvCdf = roundAndroid(ouvRow?.soldeCdf || 0);
    const ouvUsd = roundAndroid(ouvRow?.soldeUsd || 0);
    const debitsCdf = roundAndroid(m?.debitCdf || 0);
    const creditsCdf = roundAndroid(m?.creditCdf || 0);
    const debitsUsd = roundAndroid(m?.debitUsd || 0);
    const creditsUsd = roundAndroid(m?.creditUsd || 0);
    if (!ouvCdf && !ouvUsd && !debitsCdf && !creditsCdf && !debitsUsd && !creditsUsd) {
      continue;
    }
    lignes.push({
      numero,
      libelle: m?.libelle || ouvRow?.libelle || numero,
      famille: familleTresoAndroid(numero, m?.libelle || ouvRow?.libelle),
      ouvertureCdf: ouvCdf,
      debitsCdf,
      creditsCdf,
      clotureCdf: roundAndroid(ouvCdf + debitsCdf - creditsCdf),
      ouvertureUsd: ouvUsd,
      debitsUsd,
      creditsUsd,
      clotureUsd: roundAndroid(ouvUsd + debitsUsd - creditsUsd),
    });
  }

  const sum = (fn: (l: (typeof lignes)[number]) => number) =>
    roundAndroid(lignes.reduce((s, l) => s + fn(l), 0));
  const parFamille = (fam: string) => {
    const ls = lignes.filter((l) => l.famille === fam);
    return {
      clotureCdf: roundAndroid(ls.reduce((s, l) => s + l.clotureCdf, 0)),
      clotureUsd: roundAndroid(ls.reduce((s, l) => s + l.clotureUsd, 0)),
    };
  };
  const totalOuvertureCdf = sum((l) => l.ouvertureCdf);
  const totalDebitsCdf = sum((l) => l.debitsCdf);
  const totalCreditsCdf = sum((l) => l.creditsCdf);
  const totalClotureCdf = sum((l) => l.clotureCdf);
  const totalOuvertureUsd = sum((l) => l.ouvertureUsd);
  const totalDebitsUsd = sum((l) => l.debitsUsd);
  const totalCreditsUsd = sum((l) => l.creditsUsd);
  const totalClotureUsd = sum((l) => l.clotureUsd);
  return {
    titre: "Tableau de réconciliation de trésorerie",
    lignes,
    totalOuvertureCdf,
    totalDebitsCdf,
    totalCreditsCdf,
    totalClotureCdf,
    totalOuvertureUsd,
    totalDebitsUsd,
    totalCreditsUsd,
    totalClotureUsd,
    equilibreMouvements:
      Math.abs(totalOuvertureCdf + totalDebitsCdf - totalCreditsCdf - totalClotureCdf) <
        0.005 &&
      Math.abs(totalOuvertureUsd + totalDebitsUsd - totalCreditsUsd - totalClotureUsd) <
        0.005,
    banques: parFamille("banque"),
    caisse: parFamille("caisse"),
    mobile: parFamille("mobile"),
  };
}
