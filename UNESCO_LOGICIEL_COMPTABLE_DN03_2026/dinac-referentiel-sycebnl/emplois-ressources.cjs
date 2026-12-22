"use strict";

function roundMoney(n) {
  return Math.round(Number(n || 0) * 100) / 100;
}

function computeEmploisRessources(ecritures, comptes) {
  const byId = new Map((comptes || []).map((c) => [c.id, c]));
  const emp = new Map();
  const res = new Map();

  for (const e of ecritures || []) {
    for (const l of e.lignes || []) {
      const c = byId.get(l.compte_id || l.compteId);
      if (!c) continue;
      const classe = Number(c.classe || String(c.numero || "0")[0] || 0);
      const d = Number(l.debit || 0);
      const cr = Number(l.credit || 0);
      if (classe === 6) {
        const m = d - cr;
        if (!m) continue;
        const row = emp.get(c.numero) || {
          numero: c.numero,
          libelle: c.libelle,
          montant: 0,
        };
        row.montant = roundMoney(row.montant + m);
        emp.set(c.numero, row);
      } else if (classe === 7) {
        const m = cr - d;
        if (!m) continue;
        const row = res.get(c.numero) || {
          numero: c.numero,
          libelle: c.libelle,
          montant: 0,
        };
        row.montant = roundMoney(row.montant + m);
        res.set(c.numero, row);
      }
    }
  }

  const lignesEmplois = [...emp.values()].sort((a, b) =>
    String(a.numero).localeCompare(String(b.numero))
  );
  const lignesRessources = [...res.values()].sort((a, b) =>
    String(a.numero).localeCompare(String(b.numero))
  );
  const emplois = roundMoney(
    lignesEmplois.reduce((s, r) => s + r.montant, 0)
  );
  const ressources = roundMoney(
    lignesRessources.reduce((s, r) => s + r.montant, 0)
  );
  return {
    emplois,
    ressources,
    solde: roundMoney(ressources - emplois),
    lignesEmplois,
    lignesRessources,
  };
}

module.exports = { computeEmploisRessources };
