"use strict";

/**
 * États SYCEBNL complémentaires (parité web) :
 * compte d’exploitation, réconciliation trésorerie, exécution budgétaire.
 * Calcul 100 % local à partir des écritures / comptes / lignes budget cachées.
 */

function roundMoney(n) {
  return Math.round(Number(n || 0) * 100) / 100;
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

function familleTreso(numero) {
  if (/^52/.test(numero)) return "banque";
  if (/^53/.test(numero)) return "caisse";
  if (/^57/.test(numero)) return "mobile";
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
      const taux = Number(l.taux_cdf != null ? l.taux_cdf : 1) || 1;
      const d = roundMoney(Number(l.debit || 0) * taux);
      const cr = roundMoney(Number(l.credit || 0) * taux);
      const row = map.get(c.numero) || {
        numero: c.numero,
        libelle: c.libelle,
        classe,
        total_debit: 0,
        total_credit: 0,
      };
      row.total_debit = roundMoney(row.total_debit + d);
      row.total_credit = roundMoney(row.total_credit + cr);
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
    map.set(c.numero, { numero: c.numero, libelle: c.libelle, solde: 0 });
  }
  if (!dateDebut) return map;
  for (const e of ecritures || []) {
    const dte = String(e.date_ecriture || "");
    if (!dte || dte >= dateDebut) continue;
    for (const l of e.lignes || []) {
      const c = byId.get(l.compte_id || l.compteId);
      if (!c || Number(c.classe) !== 5) continue;
      const taux = Number(l.taux_cdf != null ? l.taux_cdf : 1) || 1;
      const delta = roundMoney(
        Number(l.debit || 0) * taux - Number(l.credit || 0) * taux
      );
      const row = map.get(c.numero) || {
        numero: c.numero,
        libelle: c.libelle,
        solde: 0,
      };
      row.solde = roundMoney(row.solde + delta);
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
      const m = roundMoney(r.total_debit - r.total_credit);
      if (!m) continue;
      const row = { numero: r.numero, libelle: r.libelle, montant: m };
      if (isChargeAmortOuDeprec(r.numero, r.libelle)) {
        lignesChargesExclues.push(row);
      } else {
        lignesCharges.push(row);
      }
    } else if (r.classe === 7) {
      const m = roundMoney(r.total_credit - r.total_debit);
      if (!m) continue;
      lignesRessources.push({
        numero: r.numero,
        libelle: r.libelle,
        montant: m,
      });
    }
  }

  const totalCharges = roundMoney(
    lignesCharges.reduce((s, l) => s + l.montant, 0)
  );
  const totalRessources = roundMoney(
    lignesRessources.reduce((s, l) => s + l.montant, 0)
  );
  const soldeOperations = roundMoney(totalRessources - totalCharges);

  return {
    titre: "Compte d’exploitation",
    norme: "OHADA SYCEBNL — hors amortissements et dépréciations",
    totalCharges,
    totalRessources,
    soldeOperations,
    equilibre: Math.abs(soldeOperations) < 0.005,
    lignesCharges,
    lignesRessources,
    lignesChargesExclues,
    totalChargesExclues: roundMoney(
      lignesChargesExclues.reduce((s, l) => s + l.montant, 0)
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
        debit: r.total_debit,
        credit: r.total_credit,
      },
    ])
  );

  const numeros = new Set([...ouvMap.keys(), ...mvtMap.keys()]);
  const lignes = [];
  for (const numero of [...numeros].sort()) {
    const ouv = roundMoney((ouvMap.get(numero) || {}).solde || 0);
    const m = mvtMap.get(numero);
    const debits = roundMoney(m?.debit || 0);
    const credits = roundMoney(m?.credit || 0);
    if (!ouv && !debits && !credits) continue;
    lignes.push({
      numero,
      libelle: m?.libelle || (ouvMap.get(numero) || {}).libelle || numero,
      famille: familleTreso(numero),
      ouverture: ouv,
      debits,
      credits,
      cloture: roundMoney(ouv + debits - credits),
    });
  }

  const sum = (fn) => roundMoney(lignes.reduce((s, l) => s + fn(l), 0));
  const parFamille = (fam) => {
    const ls = lignes.filter((l) => l.famille === fam);
    return {
      ouverture: roundMoney(ls.reduce((s, l) => s + l.ouverture, 0)),
      debits: roundMoney(ls.reduce((s, l) => s + l.debits, 0)),
      credits: roundMoney(ls.reduce((s, l) => s + l.credits, 0)),
      cloture: roundMoney(ls.reduce((s, l) => s + l.cloture, 0)),
    };
  };

  const totalOuverture = sum((l) => l.ouverture);
  const totalDebits = sum((l) => l.debits);
  const totalCredits = sum((l) => l.credits);
  const totalCloture = sum((l) => l.cloture);
  const controle = roundMoney(totalOuverture + totalDebits - totalCredits);

  return {
    titre: "Tableau de réconciliation de trésorerie",
    norme: "OHADA SYCEBNL — disponibilités (classe 5)",
    lignes,
    totalOuverture,
    totalDebits,
    totalCredits,
    totalCloture,
    equilibreMouvements: Math.abs(controle - totalCloture) < 0.005,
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
    if (!p) return 0;
    let total = 0;
    for (const r of mvt) {
      if (!String(r.numero).startsWith(p)) continue;
      if (r.classe === 7) total += r.total_credit - r.total_debit;
      else total += r.total_debit - r.total_credit;
    }
    return roundMoney(total);
  };

  const lignes = (budgetLignes || [])
    .filter((b) => b && b.actif !== false)
    .map((b) => {
      const previsionnel = roundMoney(
        Number(b.montant_previsionnel ?? b.montantPrevisionnel ?? 0)
      );
      const realise = realisePourPrefixe(
        b.compte_prefixe || b.comptePrefixe || ""
      );
      const ecart = roundMoney(realise - previsionnel);
      const tauxExecution =
        previsionnel > 0 ? roundMoney((realise / previsionnel) * 100) : null;
      return {
        id: b.id || b.code,
        code: b.code || "",
        libelle: b.libelle || "",
        compte_prefixe: b.compte_prefixe || b.comptePrefixe || "",
        previsionnel,
        realise,
        ecart,
        tauxExecution,
      };
    });

  const totalPrev = roundMoney(
    lignes.reduce((s, l) => s + l.previsionnel, 0)
  );
  const totalReal = roundMoney(lignes.reduce((s, l) => s + l.realise, 0));

  return {
    titre: "Tableau d’exécution budgétaire",
    norme: "OHADA SYCEBNL — prévisionnel vs réalisé",
    lignes,
    totalPrevisionnel: totalPrev,
    totalRealise: totalReal,
    totalEcart: roundMoney(totalReal - totalPrev),
    tauxGlobal:
      totalPrev > 0 ? roundMoney((totalReal / totalPrev) * 100) : null,
  };
}

module.exports = {
  computeCompteExploitation,
  computeRecoTresorerie,
  computeExecutionBudgetaire,
  isChargeAmortOuDeprec,
};
