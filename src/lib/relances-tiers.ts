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

export const SEUIL_RELANCE_JOURS = 30;

export function joursEntre(debut: string, fin: string): number {
  const a = Date.parse(`${debut}T00:00:00Z`);
  const b = Date.parse(`${fin}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return 0;
  return Math.round((b - a) / 86400000);
}

export function joursRetardEcheance(dateEcheance: string, aujourdhui: string): number {
  return joursEntre(dateEcheance, aujourdhui);
}

export function relanceAPreparer(jours: number): boolean {
  return Number(jours || 0) >= SEUIL_RELANCE_JOURS;
}

export function texteRelance(opts: {
  code: string;
  nom: string;
  devise: DeviseCode;
  solde: number;
  plusAncienne: string;
  jours: number;
  aujourdhui: string;
}): string {
  const montant = Math.abs(roundMoney(opts.solde)).toFixed(2);
  const sens = opts.solde >= 0 ? "débiteur" : "créditeur";
  return [
    "DINAC — texte de relance",
    `Au ${opts.aujourdhui}`,
    "",
    `${opts.code} — ${opts.nom}`,
    `Solde encore ouvert : ${montant} ${opts.devise} ${sens}`,
    `Plus ancienne écriture non lettrée : ${opts.plusAncienne} (${opts.jours} jours)`,
    "",
    "Ce texte prépare la relance. Il n’envoie rien, ne lettre aucun mouvement et ne ferme pas la dette.",
    "Les montants CDF et USD restent séparés.",
  ].join("\n");
}

export function texteRelanceEcheance(opts: {
  tiers: string;
  libelle: string;
  devise: DeviseCode;
  montant: number;
  dateEcheance: string;
  jours: number;
  aujourdhui: string;
  projet?: string;
  ligne?: string;
}): string {
  const montant = Math.abs(roundMoney(opts.montant)).toFixed(2);
  const lignes = [
    "DINAC — texte de relance",
    `Au ${opts.aujourdhui}`,
    "",
    opts.tiers,
    opts.libelle,
    `Montant encore dû : ${montant} ${opts.devise}`,
    `Date d’échéance : ${opts.dateEcheance || "à préciser"}`,
    `Jours de retard : ${opts.jours}`,
  ];
  if (opts.projet) lignes.push(`Projet : ${opts.projet}`);
  if (opts.ligne) lignes.push(`Ligne budgétaire : ${opts.ligne}`);
  lignes.push(
    "",
    "Ce texte prépare la relance. Il n’envoie rien, n’écrit aucune pièce et ne ferme pas la dette.",
    "Les montants CDF et USD restent séparés."
  );
  return lignes.join("\n");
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
