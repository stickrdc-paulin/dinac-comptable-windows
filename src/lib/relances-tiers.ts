/** Relances DINAC : soldes ouverts des tiers, sans conversion CDF/USD. */

import { normalizeDevise, roundMoney, type DeviseCode } from "./currency";

export type MouvementRelance = {
  tiersId: string;
  date: string;
  debit: number;
  credit: number;
  devise?: string | null;
  lettrage?: string | null;
};

export type SoldeRelance = {
  tiersId: string;
  devise: DeviseCode;
  debit: number;
  credit: number;
  solde: number;
  plusAncienne: string;
  jours: number;
};

function joursEntre(debut: string, fin: string): number {
  const a = Date.parse(`${debut}T00:00:00Z`);
  const b = Date.parse(`${fin}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return 0;
  return Math.round((b - a) / 86400000);
}

export function soldesRelance(
  mouvements: MouvementRelance[],
  aujourdhui: string
): SoldeRelance[] {
  const map = new Map<string, SoldeRelance>();
  for (const m of mouvements) {
    if (String(m.lettrage || "").trim()) continue;
    const devise = normalizeDevise(m.devise);
    const cle = `${m.tiersId}|${devise}`;
    const actuel = map.get(cle) || {
      tiersId: m.tiersId,
      devise,
      debit: 0,
      credit: 0,
      solde: 0,
      plusAncienne: m.date,
      jours: 0,
    };
    actuel.debit = roundMoney(actuel.debit + Number(m.debit || 0));
    actuel.credit = roundMoney(actuel.credit + Number(m.credit || 0));
    actuel.solde = roundMoney(actuel.debit - actuel.credit);
    if (m.date && m.date < actuel.plusAncienne) actuel.plusAncienne = m.date;
    actuel.jours = joursEntre(actuel.plusAncienne, aujourdhui);
    map.set(cle, actuel);
  }
  return [...map.values()]
    .filter((s) => Math.abs(s.solde) > 0.009)
    .sort((a, b) => b.jours - a.jours || a.tiersId.localeCompare(b.tiersId));
}
