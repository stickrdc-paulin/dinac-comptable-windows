/**
 * Échéances, rappels et retards.
 * Écriture seulement quand c’est dû. Principal séparé des intérêts et pénalités.
 * Comptes du plan uniquement — aucune pénalité inventée hors plan.
 */

export const TYPES_ECHEANCE = [
  "emprunt",
  "pret",
  "abonnement",
  "salaire",
  "fournisseur",
] as const;

export type TypeEcheance = (typeof TYPES_ECHEANCE)[number];

export type SuiviEcheance =
  | "programme"
  | "rappel"
  | "du"
  | "retard"
  | "regle"
  | "a_preciser";

export type ComptePlanRef = {
  id: string;
  numero: string;
  libelle: string;
  classe?: number;
  autorise_saisie?: boolean;
  actif?: boolean;
};

export type LigneConstatation = {
  compteId: string;
  libelle: string;
  debit: number;
  credit: number;
  devise: "CDF" | "USD";
};

export type EcheanceMontants = {
  type: TypeEcheance;
  devise: "CDF" | "USD";
  montantPrincipal: number;
  avecInteret: boolean;
  montantInteret: number;
  montantPenalite: number;
  comptePrincipalId: string;
  compteChargeId: string;
  compteDetteId: string;
  compteChargeInteretId: string;
  compteChargePenaliteId: string;
  compteDetteAccessoireId: string;
};

export function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

export function isTypeEcheance(v: unknown): v is TypeEcheance {
  return (TYPES_ECHEANCE as readonly string[]).includes(String(v || ""));
}

/** Intérêt : emprunt / prêt seulement. Salaire, abonnement, fournisseur : pénalité de retard. */
export function interetAutorise(type: TypeEcheance): boolean {
  return type === "emprunt" || type === "pret";
}

export function aujourdhuiKinshasa(d = new Date()): string {
  return d.toLocaleDateString("en-CA", { timeZone: "Africa/Lubumbashi" });
}

export function suiviEcheance(opts: {
  dateEcheance: string;
  dateRappel?: string | null;
  aujourdhui: string;
  regle?: boolean;
}): SuiviEcheance {
  if (opts.regle) return "regle";
  const jour = String(opts.aujourdhui || "");
  const echeance = String(opts.dateEcheance || "");
  const rappel = String(opts.dateRappel || echeance);
  if (!echeance) return "a_preciser";
  if (!jour) return "programme";
  if (jour > echeance) return "retard";
  if (jour === echeance) return "du";
  if (rappel && jour >= rappel) return "rappel";
  return "programme";
}

export function libelleSuivi(s: SuiviEcheance): string {
  switch (s) {
    case "rappel":
      return "Rappel";
    case "du":
      return "Dû";
    case "retard":
      return "En retard";
    case "regle":
      return "Réglé";
    case "a_preciser":
      return "Échéance à préciser";
    case "programme":
      return "Programmé";
    default: {
      const _jamais: never = s;
      return _jamais;
    }
  }
}

export function peutPorterAuBilan(suivi: SuiviEcheance): boolean {
  return suivi === "du" || suivi === "retard";
}

export function penaliteDue(opts: {
  suivi: SuiviEcheance;
  montantPenalite: number;
}): number {
  if (opts.suivi !== "retard") return 0;
  const m = roundMoney(opts.montantPenalite);
  return m > 0 ? m : 0;
}

export function compteDansPlan(
  compte: ComptePlanRef | null | undefined
): boolean {
  if (!compte?.id || !compte.numero) return false;
  if (compte.actif === false) return false;
  if (compte.autorise_saisie === false) return false;
  return true;
}

export function prefixesBudgetSuivi(prefixe: string): TypeEcheance | null {
  const p = String(prefixe || "");
  if (p.startsWith("611")) return "abonnement";
  if (p.startsWith("641")) return "salaire";
  if (p.startsWith("601") || p.startsWith("401")) return "fournisseur";
  return null;
}

function ligne(
  compteId: string,
  libelle: string,
  debit: number,
  credit: number,
  devise: "CDF" | "USD"
): LigneConstatation {
  return {
    compteId,
    libelle,
    debit: roundMoney(debit),
    credit: roundMoney(credit),
    devise,
  };
}

/**
 * Pièce de constatation à l’échéance.
 * Emprunt / prêt : intérêts et pénalités seulement (principal déjà au bilan).
 * Abonnement, salaire, fournisseur : charge / dette du principal, puis pénalité à part.
 */
export function lignesConstatation(
  e: EcheanceMontants,
  suivi: SuiviEcheance
): { ok: true; lignes: LigneConstatation[] } | { ok: false; code: string } {
  if (!peutPorterAuBilan(suivi)) {
    return { ok: false, code: "ECHEANCE_NON_DUE" };
  }
  const devise = e.devise === "USD" ? "USD" : "CDF";
  const lignes: LigneConstatation[] = [];
  const principal = roundMoney(e.montantPrincipal);
  const interet =
    interetAutorise(e.type) && e.avecInteret ? roundMoney(e.montantInteret) : 0;
  const penalite = penaliteDue({
    suivi,
    montantPenalite: e.montantPenalite,
  });

  if (e.type === "emprunt" || e.type === "pret") {
    if (interet > 0) {
      if (!e.compteChargeInteretId || !e.compteDetteAccessoireId) {
        return { ok: false, code: "COMPTE_PLAN_REQUIS" };
      }
      lignes.push(
        ligne(
          e.compteChargeInteretId,
          "Intérêts échus",
          interet,
          0,
          devise
        )
      );
      lignes.push(
        ligne(
          e.compteDetteAccessoireId,
          "Intérêts à payer",
          0,
          interet,
          devise
        )
      );
    }
  } else if (principal > 0) {
    if (!e.compteChargeId || !e.compteDetteId) {
      return { ok: false, code: "COMPTE_PLAN_REQUIS" };
    }
    lignes.push(
      ligne(e.compteChargeId, "Principal dû", principal, 0, devise)
    );
    lignes.push(ligne(e.compteDetteId, "Principal dû", 0, principal, devise));
  }

  if (penalite > 0) {
    if (!e.compteChargePenaliteId || !e.compteDetteAccessoireId) {
      return { ok: false, code: "COMPTE_PLAN_REQUIS" };
    }
    lignes.push(
      ligne(
        e.compteChargePenaliteId,
        "Pénalité de retard",
        penalite,
        0,
        devise
      )
    );
    lignes.push(
      ligne(
        e.compteDetteAccessoireId,
        "Pénalité de retard",
        0,
        penalite,
        devise
      )
    );
  }

  if (lignes.length === 0) {
    return { ok: false, code: "RIEN_A_PORTER" };
  }
  return { ok: true, lignes };
}

export function messageEcheance(code: string): string {
  if (code === "ECHEANCE_NON_DUE") {
    return "Écriture refusée : on ne porte au bilan qu’à l’échéance, pas avant.";
  }
  if (code === "RIEN_A_PORTER") {
    return "Rien à porter : le principal d’emprunt est déjà au bilan, et aucun intérêt ni pénalité n’est dû.";
  }
  if (code === "COMPTE_HORS_PLAN" || code === "COMPTE_PLAN_REQUIS") {
    return "Compte hors plan. Intérêts et pénalités n’utilisent que des comptes du plan.";
  }
  if (code === "PENALITE_HORS_PLAN") {
    return "Pénalité refusée : le compte de charge doit appartenir au plan.";
  }
  if (code === "DEJA_PORTE") {
    return "Cette échéance est déjà portée au bilan.";
  }
  if (code === "SUIVI_PAIEMENT") {
    return "Cette échéance suit le paiement d’un achat à crédit. Elle ne se porte pas une seconde fois au bilan.";
  }
  if (code === "ECHEANCE_INTROUVABLE") {
    return "Échéance introuvable.";
  }
  if (code === "TYPE_ECHEANCE_INVALIDE") {
    return "Nature d’échéance inconnue.";
  }
  if (code === "DATE_INVALIDE") {
    return "Date d’échéance invalide.";
  }
  if (code === "BUDGET_LIGNE_INTROUVABLE") {
    return "Ligne budgétaire introuvable.";
  }
  if (code === "AXE_PROJET_REQUIS") {
    return "Axe projet obligatoire pour porter au bilan.";
  }
  if (code === "ECRITURE_MANQUANTE") {
    return "Écriture de constatation non créée.";
  }
  if (code === "REEVAL_USD_APRES") {
    return "La réévaluation des devises est déjà enregistrée. Aucune nouvelle pièce USD n’est acceptée sur cet exercice.";
  }
  return code;
}
