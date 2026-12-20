/** États de suivi DINAC : tiers, âge, échéancier, justificatif, projets. CDF et USD restent séparés. */

import { normalizeDevise, roundMoney, type DeviseCode } from "./currency";

export type MouvementSuivi = {
  tiersId: string;
  date: string;
  debit: number;
  credit: number;
  devise?: string | null;
  lettrage?: string | null;
  journal?: string | null;
  numero?: number | null;
  libelle?: string | null;
  piece?: string | null;
  compte?: string | null;
  ligneId?: string | null;
  ecritureId?: string | null;
  dateEcheance?: string | null;
};

export type EcheanceSuivi = {
  ecritureId?: string | null;
  dateEcheance: string;
  regle?: boolean;
};

export type BalanceTiersLigne = {
  tiersId: string;
  devise: DeviseCode;
  debit: number;
  credit: number;
  solde: number;
};

export type TrancheAge = "0-30" | "31-60" | "61-90" | "90+";

export type BalanceAgeeLigne = {
  tiersId: string;
  devise: DeviseCode;
  "0-30": number;
  "31-60": number;
  "61-90": number;
  "90+": number;
  total: number;
};

export type EcheancierLigne = {
  tiersId: string;
  date: string;
  dateEcheance: string;
  dateAge: string;
  origineAge: "échéance" | "écriture";
  jours: number;
  debit: number;
  credit: number;
  soldeLigne: number;
  devise: DeviseCode;
  journal: string;
  numero: number;
  libelle: string;
  piece: string;
  compte: string;
};

export type JustificatifLigne = {
  date: string;
  journal: string;
  numero: number;
  libelle: string;
  piece: string;
  compte: string;
  debit: number;
  credit: number;
  solde: number;
  devise: DeviseCode;
  lettrage: string;
};

export type MouvementAnalytique = {
  projetId: string;
  debit: number;
  credit: number;
  devise?: string | null;
};

export type SoldeAnalytique = {
  projetId: string;
  devise: DeviseCode;
  debit: number;
  credit: number;
  solde: number;
};

function joursEntre(debut: string, fin: string): number {
  const a = Date.parse(`${debut}T00:00:00Z`);
  const b = Date.parse(`${fin}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return 0;
  return Math.round((b - a) / 86400000);
}

export function trancheAge(jours: number): TrancheAge {
  if (jours <= 30) return "0-30";
  if (jours <= 60) return "31-60";
  if (jours <= 90) return "61-90";
  return "90+";
}

function texteSuivi(m: MouvementSuivi): string {
  return `${m.piece || ""} ${m.libelle || ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Remise à zéro de trésorerie ou sa contrepassation : hors échéancier et hors balance âgée. */
export function estRemiseAZeroSuivi(m: MouvementSuivi): boolean {
  const t = texteSuivi(m);
  return (
    t.includes("reset-tresorerie") ||
    t.includes("cp-reset") ||
    t.includes("remise a zero tresorerie") ||
    t.includes("contrepass reset")
  );
}

/** Date qui sert à l’âge : l’échéance liée si elle existe, sinon la date d’écriture. */
export function dateReferenceAge(m: MouvementSuivi): string {
  const echeance = String(m.dateEcheance || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(echeance)) return echeance;
  return m.date;
}

export function origineAge(m: MouvementSuivi): "échéance" | "écriture" {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(m.dateEcheance || "").trim()) ? "échéance" : "écriture";
}

/** Relie à chaque mouvement la plus proche échéance encore ouverte de la même écriture. */
export function rattacherEcheances(
  mouvements: MouvementSuivi[],
  echeances: EcheanceSuivi[]
): MouvementSuivi[] {
  const parEcriture = new Map<string, string>();
  for (const echeance of echeances) {
    const id = String(echeance.ecritureId || "").trim();
    const date = String(echeance.dateEcheance || "").trim();
    if (!id || echeance.regle || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const actuelle = parEcriture.get(id);
    if (!actuelle || date < actuelle) parEcriture.set(id, date);
  }
  return mouvements.map((m) => {
    const id = String(m.ecritureId || "").trim();
    const dateEcheance = id ? parEcriture.get(id) : undefined;
    return dateEcheance ? { ...m, dateEcheance } : m;
  });
}

function cleTiersDevise(tiersId: string, devise: DeviseCode): string {
  return `${tiersId}|${devise}`;
}

/** Débits, crédits et solde par tiers et par devise. Les lignes lettrées restent dans le total. */
export function balanceDesTiers(mouvements: MouvementSuivi[]): BalanceTiersLigne[] {
  const map = new Map<string, BalanceTiersLigne>();
  for (const m of mouvements) {
    const devise = normalizeDevise(m.devise);
    const cle = cleTiersDevise(m.tiersId, devise);
    const actuel = map.get(cle) || {
      tiersId: m.tiersId,
      devise,
      debit: 0,
      credit: 0,
      solde: 0,
    };
    actuel.debit = roundMoney(actuel.debit + Number(m.debit || 0));
    actuel.credit = roundMoney(actuel.credit + Number(m.credit || 0));
    actuel.solde = roundMoney(actuel.debit - actuel.credit);
    map.set(cle, actuel);
  }
  return [...map.values()]
    .filter((l) => Math.abs(l.debit) > 0.009 || Math.abs(l.credit) > 0.009)
    .sort((a, b) => a.tiersId.localeCompare(b.tiersId) || a.devise.localeCompare(b.devise));
}

/** Grand livre des tiers : mouvements groupés, chaque devise à part. */
export function grandLivreDesTiers(
  mouvements: MouvementSuivi[]
): { tiersId: string; devise: DeviseCode; lignes: JustificatifLigne[]; solde: number }[] {
  const groupes = new Map<string, MouvementSuivi[]>();
  for (const m of mouvements) {
    const devise = normalizeDevise(m.devise);
    const cle = cleTiersDevise(m.tiersId, devise);
    const liste = groupes.get(cle) || [];
    liste.push({ ...m, devise });
    groupes.set(cle, liste);
  }
  const out: { tiersId: string; devise: DeviseCode; lignes: JustificatifLigne[]; solde: number }[] = [];
  for (const [cle, lignes] of groupes) {
    const [tiersId, deviseBrute] = cle.split("|");
    const devise = normalizeDevise(deviseBrute);
    const justifiees = justificatifDeSolde(lignes, devise);
    out.push({
      tiersId,
      devise,
      lignes: justifiees,
      solde: justifiees.length ? justifiees[justifiees.length - 1].solde : 0,
    });
  }
  return out.sort((a, b) => a.tiersId.localeCompare(b.tiersId) || a.devise.localeCompare(b.devise));
}

/** Balance âgée des mouvements non lettrés. L’âge part de l’échéance liée, sinon de la date d’écriture. */
export function balanceAgee(
  mouvements: MouvementSuivi[],
  aujourdhui: string
): BalanceAgeeLigne[] {
  const map = new Map<string, BalanceAgeeLigne>();
  for (const m of mouvements) {
    if (String(m.lettrage || "").trim()) continue;
    if (estRemiseAZeroSuivi(m)) continue;
    const devise = normalizeDevise(m.devise);
    const montant = roundMoney(Number(m.debit || 0) - Number(m.credit || 0));
    if (Math.abs(montant) < 0.009) continue;
    const cle = cleTiersDevise(m.tiersId, devise);
    const actuel = map.get(cle) || {
      tiersId: m.tiersId,
      devise,
      "0-30": 0,
      "31-60": 0,
      "61-90": 0,
      "90+": 0,
      total: 0,
    };
    const tranche = trancheAge(joursEntre(dateReferenceAge(m), aujourdhui));
    actuel[tranche] = roundMoney(actuel[tranche] + montant);
    actuel.total = roundMoney(actuel.total + montant);
    map.set(cle, actuel);
  }
  return [...map.values()]
    .filter((l) => Math.abs(l.total) > 0.009)
    .sort((a, b) => a.tiersId.localeCompare(b.tiersId) || a.devise.localeCompare(b.devise));
}

/** Échéancier des mouvements de tiers encore ouverts, du plus ancien au plus récent. */
export function echeancierDesTiers(
  mouvements: MouvementSuivi[],
  aujourdhui: string
): EcheancierLigne[] {
  return mouvements
    .filter((m) => !String(m.lettrage || "").trim() && !estRemiseAZeroSuivi(m))
    .map((m) => {
      const debit = roundMoney(Number(m.debit || 0));
      const credit = roundMoney(Number(m.credit || 0));
      const dateAge = dateReferenceAge(m);
      return {
        tiersId: m.tiersId,
        date: m.date,
        dateEcheance: String(m.dateEcheance || ""),
        dateAge,
        origineAge: origineAge(m),
        jours: joursEntre(dateAge, aujourdhui),
        debit,
        credit,
        soldeLigne: roundMoney(debit - credit),
        devise: normalizeDevise(m.devise),
        journal: String(m.journal || ""),
        numero: Number(m.numero || 0),
        libelle: String(m.libelle || ""),
        piece: String(m.piece || ""),
        compte: String(m.compte || ""),
      };
    })
    .filter((l) => Math.abs(l.soldeLigne) > 0.009)
    .sort(
      (a, b) =>
        a.dateAge.localeCompare(b.dateAge) ||
        a.date.localeCompare(b.date) ||
        a.numero - b.numero ||
        a.tiersId.localeCompare(b.tiersId)
    );
}

/** Justificatif de solde : chaque mouvement d’un tiers, avec le solde progressif. */
export function justificatifDeSolde(
  mouvements: MouvementSuivi[],
  deviseFiltre?: DeviseCode
): JustificatifLigne[] {
  const lignes = mouvements
    .filter((m) => !deviseFiltre || normalizeDevise(m.devise) === deviseFiltre)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || Number(a.numero || 0) - Number(b.numero || 0));
  const soldes = new Map<DeviseCode, number>();
  return lignes.map((m) => {
    const devise = normalizeDevise(m.devise);
    const debit = roundMoney(Number(m.debit || 0));
    const credit = roundMoney(Number(m.credit || 0));
    const solde = roundMoney((soldes.get(devise) || 0) + debit - credit);
    soldes.set(devise, solde);
    return {
      date: m.date,
      journal: String(m.journal || ""),
      numero: Number(m.numero || 0),
      libelle: String(m.libelle || ""),
      piece: String(m.piece || ""),
      compte: String(m.compte || ""),
      debit,
      credit,
      solde,
      devise,
      lettrage: String(m.lettrage || ""),
    };
  });
}

/** Une ligne sans tiers n’entre dans le suivi que si un seul tiers actif utilise ce compte. */
export function compteCollectifExclusif(
  compteId: string,
  tiers: { compteId?: string | null; actif?: boolean }[]
): boolean {
  const id = String(compteId || "").trim();
  if (!id) return false;
  return (
    tiers.filter((t) => t.actif !== false && String(t.compteId || "").trim() === id).length === 1
  );
}

/** Soldes par axe. Une ligne sans axe est rangée sous « sans-axe ». */
export function soldesParAxe(
  mouvements: { axeId: string; debit: number; credit: number; devise?: string | null }[]
): SoldeAnalytique[] {
  const map = new Map<string, SoldeAnalytique>();
  for (const m of mouvements) {
    const devise = normalizeDevise(m.devise);
    const projetId = String(m.axeId || "").trim() || "sans-axe";
    const cle = `${projetId}|${devise}`;
    const actuel = map.get(cle) || {
      projetId,
      devise,
      debit: 0,
      credit: 0,
      solde: 0,
    };
    actuel.debit = roundMoney(actuel.debit + Number(m.debit || 0));
    actuel.credit = roundMoney(actuel.credit + Number(m.credit || 0));
    actuel.solde = roundMoney(actuel.debit - actuel.credit);
    map.set(cle, actuel);
  }
  return [...map.values()]
    .filter((l) => Math.abs(l.debit) > 0.009 || Math.abs(l.credit) > 0.009)
    .sort((a, b) => a.projetId.localeCompare(b.projetId) || a.devise.localeCompare(b.devise));
}

/** Soldes par projet. Une ligne sans projet est rangée sous « sans-projet ». */
export function soldesParProjet(mouvements: MouvementAnalytique[]): SoldeAnalytique[] {
  return soldesParAxe(
    mouvements.map((m) => ({
      axeId: String(m.projetId || "").trim() || "sans-projet",
      debit: m.debit,
      credit: m.credit,
      devise: m.devise,
    }))
  ).map((l) => ({
    ...l,
    projetId: l.projetId === "sans-axe" ? "sans-projet" : l.projetId,
  }));
}
