"use strict";

function roundMoney(n) {
  return Math.round(Number(n || 0) * 100) / 100;
}

function deviseLigne(l, compte) {
  const raw = String((l && l.devise) || (compte && compte.devise) || "CDF")
    .trim()
    .toUpperCase();
  return raw === "USD" || raw === "US$" || raw === "$" ? "USD" : "CDF";
}

function isRessourceApp21(numero) {
  const n = String(numero || "");
  return /^(101|161|162|163|164|165|462|463|464|707|77|701|751)/.test(n);
}

function isCompteFondsHorsChange(numero) {
  const n = String(numero || "");
  if (/^702/.test(n)) return false;
  return /^(101|161|162|163|164|165|462|463|464|701|751|707)/.test(n);
}

function pieceToucheQuotePart(e, byId) {
  return (e.lignes || []).some((l) => {
    const c = byId.get(l.compte_id || l.compteId);
    return /^702/.test(String((c && c.numero) || l.numero || ""));
  });
}

function natureRessource(numero) {
  const n = String(numero || "");
  if (/^(101|161|162|165|462)/.test(n)) return "fonds bailleurs (101/161/162/165/462)";
  if (/^(163|463)/.test(n)) return "fonds contrepartie État (163/463)";
  if (/^(164|464|707|77)/.test(n)) return "autres fonds (164/464/707/77)";
  if (/^(701|751)/.test(n)) return "legacy Stick 701/751 (à migrer)";
  return "ressource";
}

function ligneVide(c, nature) {
  return {
    numero: c.numero,
    libelle: c.libelle,
    montant: 0,
    montantCdf: 0,
    montantUsd: 0,
    nature,
  };
}

function ajouter(row, montant, devise) {
  if (devise === "USD") row.montantUsd = roundMoney(row.montantUsd + montant);
  else row.montantCdf = roundMoney(row.montantCdf + montant);
  row.montant = row.montantCdf;
}

function nonzero(row) {
  return Math.abs(row.montantCdf) >= 0.005 || Math.abs(row.montantUsd) >= 0.005;
}

function computeEmploisRessources(ecritures, comptes) {
  const byId = new Map((comptes || []).map((c) => [c.id, c]));
  const emp = new Map();
  const res = new Map();

  for (const e of ecritures || []) {
    const quotePart = pieceToucheQuotePart(e, byId);
    for (const l of e.lignes || []) {
      const c = byId.get(l.compte_id || l.compteId);
      if (!c) continue;
      const classe = Number(c.classe || String(c.numero || "0")[0] || 0);
      const d = Number(l.debit || 0);
      const cr = Number(l.credit || 0);
      const devise = deviseLigne(l, c);
      const num = String(c.numero || "");

      if (isRessourceApp21(num)) {
        if (/^702/.test(num)) continue;
        if (quotePart && isCompteFondsHorsChange(num)) continue;
        const m = cr - d;
        if (!m) continue;
        const row = res.get(c.numero) || ligneVide(c, natureRessource(num));
        ajouter(row, m, devise);
        res.set(c.numero, row);
        continue;
      }

      if (classe === 6 || classe === 2) {
        if (classe === 6 && (/^68/.test(num) || /^69/.test(num))) continue;
        const m = d - cr;
        if (!m) continue;
        const row =
          emp.get(c.numero) ||
          ligneVide(
            c,
            classe === 2 ? "acquisition immobilisation" : "charge de fonctionnement"
          );
        ajouter(row, m, devise);
        emp.set(c.numero, row);
      }
    }
  }

  const lignesEmplois = [...emp.values()]
    .filter(nonzero)
    .sort((a, b) => String(a.numero).localeCompare(String(b.numero)));
  const lignesRessources = [...res.values()]
    .filter(nonzero)
    .sort((a, b) => String(a.numero).localeCompare(String(b.numero)));
  const emploisCdf = roundMoney(lignesEmplois.reduce((s, r) => s + r.montantCdf, 0));
  const emploisUsd = roundMoney(lignesEmplois.reduce((s, r) => s + r.montantUsd, 0));
  const ressourcesCdf = roundMoney(
    lignesRessources.reduce((s, r) => s + r.montantCdf, 0)
  );
  const ressourcesUsd = roundMoney(
    lignesRessources.reduce((s, r) => s + r.montantUsd, 0)
  );
  return {
    emplois: emploisCdf,
    ressources: ressourcesCdf,
    solde: roundMoney(ressourcesCdf - emploisCdf),
    emploisCdf,
    emploisUsd,
    ressourcesCdf,
    ressourcesUsd,
    soldeCdf: roundMoney(ressourcesCdf - emploisCdf),
    soldeUsd: roundMoney(ressourcesUsd - emploisUsd),
    lignesEmplois,
    lignesRessources,
  };
}

module.exports = { computeEmploisRessources };
