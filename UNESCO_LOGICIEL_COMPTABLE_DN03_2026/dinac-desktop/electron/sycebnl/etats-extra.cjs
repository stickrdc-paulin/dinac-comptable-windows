"use strict";

/**
 * États SYCEBNL complémentaires (parité web) :
 * compte d’exploitation, réconciliation trésorerie, exécution budgétaire.
 * Calcul 100 % local à partir des écritures / comptes / lignes budget cachées.
 */

function roundMoney(n) {
  return Math.round(Number(n || 0) * 100) / 100;
}

function deviseLigne(l, compte) {
  const raw = String((l && l.devise) || (compte && compte.devise) || "CDF")
    .trim()
    .toUpperCase();
  return raw === "USD" || raw === "US$" || raw === "$" ? "USD" : "CDF";
}

function isChargeAmortOuDeprec(numero, libelle) {
  const n = String(numero || "");
  if (/^68/.test(n) || /^69/.test(n)) return true;
  const lab = String(libelle || "").toLowerCase();
  return (
    lab.includes("amortissement") ||
    lab.includes("dépréciation") ||
    lab.includes("depreciation") ||
    lab.includes("provision pour dépréciation")
  );
}

function familleTreso(numero, libelle) {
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

function mouvementsParCompte(ecritures, comptes, classes) {
  const byId = new Map((comptes || []).map((c) => [c.id, c]));
  const map = new Map();
  const classSet = classes ? new Set(classes.map(Number)) : null;

  for (const e of ecritures || []) {
    for (const l of e.lignes || []) {
      const c = byId.get(l.compte_id || l.compteId);
      if (!c || c.actif === false) continue;
      const classe = Number(c.classe || String(c.numero || "0")[0] || 0);
      if (classSet && !classSet.has(classe)) continue;
      const d = roundMoney(Number(l.debit || 0));
      const cr = roundMoney(Number(l.credit || 0));
      const usd = deviseLigne(l, c) === "USD";
      const row = map.get(c.numero) || {
        numero: c.numero,
        libelle: c.libelle,
        classe,
        total_debit: 0,
        total_credit: 0,
        total_debit_cdf: 0,
        total_credit_cdf: 0,
        total_debit_usd: 0,
        total_credit_usd: 0,
      };
      if (usd) {
        row.total_debit_usd = roundMoney(row.total_debit_usd + d);
        row.total_credit_usd = roundMoney(row.total_credit_usd + cr);
      } else {
        row.total_debit_cdf = roundMoney(row.total_debit_cdf + d);
        row.total_credit_cdf = roundMoney(row.total_credit_cdf + cr);
      }
      row.total_debit = row.total_debit_cdf;
      row.total_credit = row.total_credit_cdf;
      map.set(c.numero, row);
    }
  }
  return [...map.values()].sort((a, b) =>
    String(a.numero).localeCompare(String(b.numero))
  );
}

function soldesTresoAvant(ecritures, comptes, dateDebut) {
  const byId = new Map((comptes || []).map((c) => [c.id, c]));
  const map = new Map();
  for (const c of comptes || []) {
    if (Number(c.classe) !== 5 || c.actif === false) continue;
    map.set(c.numero, {
      numero: c.numero,
      libelle: c.libelle,
      solde: 0,
      soldeCdf: 0,
      soldeUsd: 0,
    });
  }
  if (!dateDebut) return map;
  for (const e of ecritures || []) {
    const dte = String(e.date_ecriture || "");
    if (!dte || dte >= dateDebut) continue;
    for (const l of e.lignes || []) {
      const c = byId.get(l.compte_id || l.compteId);
      if (!c || Number(c.classe) !== 5) continue;
      const delta = roundMoney(Number(l.debit || 0) - Number(l.credit || 0));
      const row = map.get(c.numero) || {
        numero: c.numero,
        libelle: c.libelle,
        solde: 0,
        soldeCdf: 0,
        soldeUsd: 0,
      };
      if (deviseLigne(l, c) === "USD") row.soldeUsd = roundMoney(row.soldeUsd + delta);
      else row.soldeCdf = roundMoney(row.soldeCdf + delta);
      row.solde = row.soldeCdf;
      map.set(c.numero, row);
    }
  }
  return map;
}

function computeCompteExploitation(ecritures, comptes) {
  const rows = mouvementsParCompte(ecritures, comptes, [6, 7]);
  const lignesCharges = [];
  const lignesChargesExclues = [];
  const lignesRessources = [];

  for (const r of rows) {
    if (r.classe === 6) {
      const mCdf = roundMoney(r.total_debit_cdf - r.total_credit_cdf);
      const mUsd = roundMoney(r.total_debit_usd - r.total_credit_usd);
      if (Math.abs(mCdf) < 0.005 && Math.abs(mUsd) < 0.005) continue;
      const row = {
        numero: r.numero,
        libelle: r.libelle,
        montant: mCdf,
        montantCdf: mCdf,
        montantUsd: mUsd,
      };
      if (isChargeAmortOuDeprec(r.numero, r.libelle)) {
        lignesChargesExclues.push(row);
      } else {
        lignesCharges.push(row);
      }
    } else if (r.classe === 7) {
      const mCdf = roundMoney(r.total_credit_cdf - r.total_debit_cdf);
      const mUsd = roundMoney(r.total_credit_usd - r.total_debit_usd);
      if (Math.abs(mCdf) < 0.005 && Math.abs(mUsd) < 0.005) continue;
      lignesRessources.push({
        numero: r.numero,
        libelle: r.libelle,
        montant: mCdf,
        montantCdf: mCdf,
        montantUsd: mUsd,
      });
    }
  }

  const totalChargesCdf = roundMoney(
    lignesCharges.reduce((s, l) => s + l.montantCdf, 0)
  );
  const totalChargesUsd = roundMoney(
    lignesCharges.reduce((s, l) => s + l.montantUsd, 0)
  );
  const totalRessourcesCdf = roundMoney(
    lignesRessources.reduce((s, l) => s + l.montantCdf, 0)
  );
  const totalRessourcesUsd = roundMoney(
    lignesRessources.reduce((s, l) => s + l.montantUsd, 0)
  );
  const soldeOperationsCdf = roundMoney(totalRessourcesCdf - totalChargesCdf);
  const soldeOperationsUsd = roundMoney(totalRessourcesUsd - totalChargesUsd);

  return {
    titre: "Compte d’exploitation",
    norme: "OHADA SYCEBNL — hors amortissements et dépréciations",
    totalCharges: totalChargesCdf,
    totalRessources: totalRessourcesCdf,
    soldeOperations: soldeOperationsCdf,
    totalChargesCdf,
    totalChargesUsd,
    totalRessourcesCdf,
    totalRessourcesUsd,
    soldeOperationsCdf,
    soldeOperationsUsd,
    equilibre:
      Math.abs(soldeOperationsCdf) < 0.005 && Math.abs(soldeOperationsUsd) < 0.005,
    lignesCharges,
    lignesRessources,
    lignesChargesExclues,
    totalChargesExclues: roundMoney(
      lignesChargesExclues.reduce((s, l) => s + l.montantCdf, 0)
    ),
    totalChargesExcluesUsd: roundMoney(
      lignesChargesExclues.reduce((s, l) => s + l.montantUsd, 0)
    ),
  };
}

function computeRecoTresorerie(ecritures, comptes, dateDebut) {
  const ouvMap = soldesTresoAvant(ecritures, comptes, dateDebut || null);
  const mvt = mouvementsParCompte(ecritures, comptes, [5]);
  const mvtMap = new Map(
    mvt.map((r) => [
      r.numero,
      {
        libelle: r.libelle,
        debit: r.total_debit_cdf,
        credit: r.total_credit_cdf,
        debitUsd: r.total_debit_usd,
        creditUsd: r.total_credit_usd,
      },
    ])
  );

  const numeros = new Set([...ouvMap.keys(), ...mvtMap.keys()]);
  const lignes = [];
  for (const numero of [...numeros].sort()) {
    const ouvRow = ouvMap.get(numero) || {};
    const ouvCdf = roundMoney(ouvRow.soldeCdf || 0);
    const ouvUsd = roundMoney(ouvRow.soldeUsd || 0);
    const m = mvtMap.get(numero);
    const debitsCdf = roundMoney(m?.debit || 0);
    const creditsCdf = roundMoney(m?.credit || 0);
    const debitsUsd = roundMoney(m?.debitUsd || 0);
    const creditsUsd = roundMoney(m?.creditUsd || 0);
    if (!ouvCdf && !ouvUsd && !debitsCdf && !creditsCdf && !debitsUsd && !creditsUsd) continue;
    lignes.push({
      numero,
      libelle: m?.libelle || ouvRow.libelle || numero,
      famille: familleTreso(numero, m?.libelle || ouvRow.libelle),
      ouverture: ouvCdf,
      debits: debitsCdf,
      credits: creditsCdf,
      cloture: roundMoney(ouvCdf + debitsCdf - creditsCdf),
      ouvertureCdf: ouvCdf,
      debitsCdf,
      creditsCdf,
      clotureCdf: roundMoney(ouvCdf + debitsCdf - creditsCdf),
      ouvertureUsd: ouvUsd,
      debitsUsd,
      creditsUsd,
      clotureUsd: roundMoney(ouvUsd + debitsUsd - creditsUsd),
    });
  }

  const sum = (fn) => roundMoney(lignes.reduce((s, l) => s + fn(l), 0));
  const parFamille = (fam) => {
    const ls = lignes.filter((l) => l.famille === fam);
    return {
      ouverture: roundMoney(ls.reduce((s, l) => s + l.ouvertureCdf, 0)),
      debits: roundMoney(ls.reduce((s, l) => s + l.debitsCdf, 0)),
      credits: roundMoney(ls.reduce((s, l) => s + l.creditsCdf, 0)),
      cloture: roundMoney(ls.reduce((s, l) => s + l.clotureCdf, 0)),
      ouvertureCdf: roundMoney(ls.reduce((s, l) => s + l.ouvertureCdf, 0)),
      debitsCdf: roundMoney(ls.reduce((s, l) => s + l.debitsCdf, 0)),
      creditsCdf: roundMoney(ls.reduce((s, l) => s + l.creditsCdf, 0)),
      clotureCdf: roundMoney(ls.reduce((s, l) => s + l.clotureCdf, 0)),
      ouvertureUsd: roundMoney(ls.reduce((s, l) => s + l.ouvertureUsd, 0)),
      debitsUsd: roundMoney(ls.reduce((s, l) => s + l.debitsUsd, 0)),
      creditsUsd: roundMoney(ls.reduce((s, l) => s + l.creditsUsd, 0)),
      clotureUsd: roundMoney(ls.reduce((s, l) => s + l.clotureUsd, 0)),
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
  const controleCdf = roundMoney(totalOuvertureCdf + totalDebitsCdf - totalCreditsCdf);
  const controleUsd = roundMoney(totalOuvertureUsd + totalDebitsUsd - totalCreditsUsd);

  return {
    titre: "Tableau de réconciliation de trésorerie",
    norme: "OHADA SYCEBNL — disponibilités (classe 5)",
    lignes,
    totalOuverture: totalOuvertureCdf,
    totalDebits: totalDebitsCdf,
    totalCredits: totalCreditsCdf,
    totalCloture: totalClotureCdf,
    totalOuvertureCdf,
    totalDebitsCdf,
    totalCreditsCdf,
    totalClotureCdf,
    totalOuvertureUsd,
    totalDebitsUsd,
    totalCreditsUsd,
    totalClotureUsd,
    equilibreMouvements:
      Math.abs(controleCdf - totalClotureCdf) < 0.005 &&
      Math.abs(controleUsd - totalClotureUsd) < 0.005,
    banques: parFamille("banque"),
    caisse: parFamille("caisse"),
    mobile: parFamille("mobile"),
    autre: parFamille("autre"),
  };
}

function computeExecutionBudgetaire(ecritures, comptes, budgetLignes) {
  const mvt = mouvementsParCompte(ecritures, comptes, [2, 6, 7]);
  const realisePourPrefixe = (prefixe) => {
    const p = String(prefixe || "").trim();
    if (!p) return { cdf: 0, usd: 0 };
    let totalCdf = 0;
    let totalUsd = 0;
    for (const r of mvt) {
      if (!String(r.numero).startsWith(p)) continue;
      if (r.classe === 7) {
        totalCdf += r.total_credit_cdf - r.total_debit_cdf;
        totalUsd += r.total_credit_usd - r.total_debit_usd;
      } else {
        totalCdf += r.total_debit_cdf - r.total_credit_cdf;
        totalUsd += r.total_debit_usd - r.total_credit_usd;
      }
    }
    return { cdf: roundMoney(totalCdf), usd: roundMoney(totalUsd) };
  };

  const lignesEcrites = new Set();
  for (const e of ecritures || []) {
    for (const l of e.lignes || []) {
      const id = l.budget_ligne_id || l.budgetLigneId;
      if (id) lignesEcrites.add(String(id));
    }
  }

  const lignes = (budgetLignes || [])
    .filter((b) => {
      if (!b) return false;
      if (b.actif !== false) return true;
      if (b.id && lignesEcrites.has(String(b.id))) return true;
      const pref = String(b.compte_prefixe || b.comptePrefixe || "").trim();
      // Ancien cache sans ligne budgétaire : une ligne inactive reste visible
      // seulement si son préfixe a bougé et qu’aucune autre ligne du même préfixe n’est déjà affichée.
      if (!pref || lignesEcrites.size > 0) return false;
      const autreMemePrefixe = (budgetLignes || []).some(
        (autre) =>
          autre &&
          autre !== b &&
          autre.actif !== false &&
          String(autre.compte_prefixe || autre.comptePrefixe || "").trim() === pref
      );
      if (autreMemePrefixe) return false;
      return mvt.some((r) => String(r.numero).startsWith(pref));
    })
    .map((b) => {
      const previsionnel = roundMoney(
        Number(b.montant_previsionnel ?? b.montantPrevisionnel ?? 0)
      );
      const previsionnelUsd = roundMoney(
        Number(b.montant_previsionnel_usd ?? b.montantPrevisionnelUsd ?? 0)
      );
      const realiseNatif = realisePourPrefixe(
        b.compte_prefixe || b.comptePrefixe || ""
      );
      const engagement = roundMoney(
        Number(b.montant_engagement ?? b.montantEngagement ?? 0)
      );
      const engagementUsd = roundMoney(
        Number(b.montant_engagement_usd ?? b.montantEngagementUsd ?? 0)
      );
      const realise = roundMoney(realiseNatif.cdf + Math.max(0, engagement));
      const realiseUsd = roundMoney(realiseNatif.usd + Math.max(0, engagementUsd));
      const ecart = roundMoney(realise - previsionnel);
      const ecartUsd = roundMoney(realiseUsd - previsionnelUsd);
      const disponible = roundMoney(previsionnel - realise);
      const disponibleUsd = roundMoney(previsionnelUsd - realiseUsd);
      const tauxExecution =
        previsionnel > 0 ? roundMoney((realise / previsionnel) * 100) : null;
      const tauxExecutionUsd =
        previsionnelUsd > 0
          ? roundMoney((realiseUsd / previsionnelUsd) * 100)
          : null;
      return {
        id: b.id || b.code,
        code: b.code || "",
        libelle: b.libelle || "",
        compte_prefixe: b.compte_prefixe || b.comptePrefixe || "",
        axe_code: b.axe_code || b.axeCode || null,
        type_ligne: b.type_ligne || b.typeLigne || null,
        previsionnel,
        previsionnelUsd,
        engagement,
        engagementUsd,
        engagementCdf: engagement,
        decaissement: realiseNatif.cdf,
        decaissementUsd: realiseNatif.usd,
        realise,
        realiseCdf: realise,
        realiseUsd,
        realisationUsd: realiseUsd,
        disponible,
        disponibleUsd,
        ecart,
        ecartUsd,
        tauxExecution,
        tauxExecutionUsd,
      };
    });

  const totalPrev = roundMoney(
    lignes.reduce((s, l) => s + l.previsionnel, 0)
  );
  const totalPrevUsd = roundMoney(
    lignes.reduce((s, l) => s + Number(l.previsionnelUsd || 0), 0)
  );
  const totalReal = roundMoney(lignes.reduce((s, l) => s + l.realise, 0));
  const totalRealUsd = roundMoney(lignes.reduce((s, l) => s + Number(l.realiseUsd || 0), 0));
  const totalDisponible = roundMoney(
    lignes.reduce((s, l) => s + Number(l.disponible || 0), 0)
  );
  const totalDisponibleUsd = roundMoney(
    lignes.reduce((s, l) => s + Number(l.disponibleUsd || 0), 0)
  );
  const totalEngagement = roundMoney(
    lignes.reduce((s, l) => s + Number(l.engagementCdf || l.engagement || 0), 0)
  );
  const totalEngagementUsd = roundMoney(
    lignes.reduce((s, l) => s + Number(l.engagementUsd || 0), 0)
  );

  return {
    titre: "Tableau d’exécution budgétaire",
    norme: "OHADA SYCEBNL — prévisionnel vs réalisé, USD et CDF séparés",
    lignes,
    totalPrevisionnel: totalPrev,
    totalPrevisionnelUsd: totalPrevUsd,
    totalEngagement,
    totalEngagementUsd,
    totalRealise: totalReal,
    totalRealiseUsd: totalRealUsd,
    totalDisponible,
    totalDisponibleUsd,
    totalEcart: roundMoney(totalReal - totalPrev),
    totalEcartUsd: roundMoney(totalRealUsd - totalPrevUsd),
    tauxGlobal:
      totalPrev > 0 ? roundMoney((totalReal / totalPrev) * 100) : null,
    tauxGlobalUsd:
      totalPrevUsd > 0 ? roundMoney((totalRealUsd / totalPrevUsd) * 100) : null,
  };
}

module.exports = {
  computeCompteExploitation,
  computeRecoTresorerie,
  computeExecutionBudgetaire,
  isChargeAmortOuDeprec,
};
