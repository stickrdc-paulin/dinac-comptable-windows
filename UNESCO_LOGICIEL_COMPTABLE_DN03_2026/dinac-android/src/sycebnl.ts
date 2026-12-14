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

export function computeEmploisRessources(
  ecritures: any[],
  comptes: any[]
): {
  emplois: number;
  ressources: number;
  solde: number;
  lignesEmplois: { numero: string; libelle: string; montant: number }[];
  lignesRessources: { numero: string; libelle: string; montant: number }[];
} {
  const byId = new Map(comptes.map((c) => [c.id, c]));
  const emp = new Map<string, { numero: string; libelle: string; montant: number }>();
  const res = new Map<string, { numero: string; libelle: string; montant: number }>();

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
        row.montant += m;
        emp.set(c.numero, row);
      } else if (classe === 7) {
        const m = cr - d;
        if (!m) continue;
        const row = res.get(c.numero) || {
          numero: c.numero,
          libelle: c.libelle,
          montant: 0,
        };
        row.montant += m;
        res.set(c.numero, row);
      }
    }
  }

  const lignesEmplois = [...emp.values()].sort((a, b) =>
    a.numero.localeCompare(b.numero)
  );
  const lignesRessources = [...res.values()].sort((a, b) =>
    a.numero.localeCompare(b.numero)
  );
  const emplois = lignesEmplois.reduce((s, r) => s + r.montant, 0);
  const ressources = lignesRessources.reduce((s, r) => s + r.montant, 0);
  return {
    emplois: Math.round(emplois * 100) / 100,
    ressources: Math.round(ressources * 100) / 100,
    solde: Math.round((ressources - emplois) * 100) / 100,
    lignesEmplois,
    lignesRessources,
  };
}
