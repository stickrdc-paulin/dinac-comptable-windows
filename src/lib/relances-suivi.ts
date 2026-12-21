/**
 * Suivi intelligent des relances et des retards.
 * Le logiciel propose le geste suivant et refuse un règlement
 * sans fonds ou au-delà du solde ouvert. Rien n’est écrit sans confirmation.
 */

import { formatMontantDevise, nombreMontantSaisi, normalizeDevise, roundMoney, type DeviseCode } from "./currency";
import { relanceAPreparer } from "./relances-tiers";

export type GesteSuivi =
  | "preciser"
  | "relancer"
  | "finaliser"
  | "regler"
  | "suivre"
  | "aucun";

export type PorteReglement = "SORTIE" | "ENTREE";

export function libelleGeste(geste: GesteSuivi): string {
  switch (geste) {
    case "preciser":
      return "Préciser l’échéance";
    case "relancer":
      return "Relancer";
    case "finaliser":
      return "Finaliser la relance";
    case "regler":
      return "Régler";
    case "suivre":
      return "Suivre";
    case "aucun":
      return "Aucun geste";
    default: {
      const _jamais: never = geste;
      return _jamais;
    }
  }
}

export function porteDepuisSolde(solde: number): PorteReglement {
  return Number(solde || 0) < 0 ? "SORTIE" : "ENTREE";
}

export function porteDepuisNature(opts: {
  typeEcheance?: string | null;
  suiviPaiement?: boolean;
  solde?: number | null;
}): PorteReglement {
  if (opts.suiviPaiement) return "SORTIE";
  const type = String(opts.typeEcheance || "");
  if (type === "fournisseur" || type === "abonnement" || type === "salaire" || type === "emprunt") {
    return "SORTIE";
  }
  if (type === "pret") return "ENTREE";
  if (opts.solde != null) return porteDepuisSolde(opts.solde);
  return "SORTIE";
}

export function montantSaisie(n: number): string {
  return Math.abs(roundMoney(Number(n || 0))).toFixed(2);
}

export function proposerGesteSuivi(opts: {
  suiviLibelle: string;
  jours: number;
  relanceFinalisee: boolean;
  peutRegler: boolean;
  reglementBloque: boolean;
}): GesteSuivi {
  const suivi = String(opts.suiviLibelle || "");
  if (suivi === "Réglé" || suivi === "regle") return "aucun";
  if (suivi === "Échéance à préciser" || suivi === "a_preciser") return "preciser";
  const enRetard = suivi === "En retard" || suivi === "retard" || suivi === "Dû" || suivi === "du";
  const relanceDue = enRetard || relanceAPreparer(opts.jours);
  if (relanceDue && !opts.relanceFinalisee) return "relancer";
  if (relanceDue && opts.relanceFinalisee) {
    if (opts.peutRegler && !opts.reglementBloque) return "regler";
    return "finaliser";
  }
  if (suivi === "Rappel" || suivi === "rappel" || suivi === "Suivi en cours" || suivi === "Programmé") {
    return "suivre";
  }
  return "suivre";
}

export type PrefillSaisie = {
  porte: PorteReglement;
  tiersId?: string;
  nomOccasionnel?: string;
  compteId?: string;
  montant: string;
  devise: DeviseCode;
  libelle: string;
  date: string;
  projetId?: string;
  budgetLigneId?: string;
  plafond: string;
  jours: number;
};

export type LigneDepenseProposee = {
  id: string;
  code: string;
  libelle: string;
  compte_prefixe?: string | null;
  axe_projet_id?: string | null;
  type_ligne?: string | null;
  actif?: boolean;
};

/** Ligne d’origine si elle existe, sinon une dépense du projet. */
export function proposerLigneDepense(opts: {
  ligneOrigineId?: string | null;
  projetId?: string | null;
  prefixeCharge?: string | null;
  lignes: LigneDepenseProposee[];
}): LigneDepenseProposee | null {
  const projet = String(opts.projetId || "").trim();
  const origine = String(opts.ligneOrigineId || "").trim();
  const duProjet = opts.lignes.filter(
    (l) =>
      l.actif !== false &&
      (!projet || String(l.axe_projet_id || "") === projet)
  );
  if (origine) {
    const trouvee = duProjet.find((l) => l.id === origine) || opts.lignes.find((l) => l.id === origine);
    if (trouvee) return trouvee;
  }
  const depenses = duProjet.filter((l) => {
    const type = String(l.type_ligne || "").toLowerCase();
    if (type === "depense") return true;
    if (type === "ressource") return false;
    return /^[26]/.test(String(l.compte_prefixe || ""));
  });
  if (depenses.length === 0) return null;
  const prefixe = String(opts.prefixeCharge || "").trim();
  const selonCharge = prefixe
    ? depenses.filter((l) => {
        const p = String(l.compte_prefixe || "");
        return p && (prefixe.startsWith(p) || p.startsWith(prefixe));
      })
    : [];
  const choix = selonCharge.length ? selonCharge : depenses;
  return choix.slice().sort((a, b) => a.code.localeCompare(b.code) || a.id.localeCompare(b.id))[0] || null;
}

export function lienSaisiePrefill(prefill: PrefillSaisie): string {
  const q = new URLSearchParams();
  q.set("porte", prefill.porte);
  if (prefill.tiersId) q.set("tiersId", prefill.tiersId);
  if (prefill.nomOccasionnel) q.set("nomOccasionnel", prefill.nomOccasionnel);
  if (prefill.compteId) q.set("compteId", prefill.compteId);
  q.set("montant", prefill.montant);
  q.set("devise", prefill.devise);
  q.set("libelle", prefill.libelle);
  q.set("date", prefill.date);
  if (prefill.projetId) q.set("projetId", prefill.projetId);
  if (prefill.budgetLigneId) q.set("budgetLigneId", prefill.budgetLigneId);
  q.set("plafond", prefill.plafond);
  q.set("jours", String(prefill.jours));
  q.set("depuis", "relance");
  return `/saisie-assistee?${q.toString()}`;
}

export function lirePrefillSaisie(sp: Record<string, string | undefined>): PrefillSaisie | null {
  if (String(sp.depuis || "") !== "relance") return null;
  const porte = sp.porte === "ENTREE" ? "ENTREE" : "SORTIE";
  const devise = normalizeDevise(sp.devise);
  const montant = montantSaisie(nombreMontantSaisi(sp.montant || 0));
  const plafond = montantSaisie(nombreMontantSaisi(sp.plafond || sp.montant || 0));
  if (!(Number(montant) > 0)) return null;
  const montantBorne =
    Number(plafond) > 0 && Number(montant) > Number(plafond) ? plafond : montant;
  return {
    porte,
    tiersId: String(sp.tiersId || "").trim() || undefined,
    nomOccasionnel: String(sp.nomOccasionnel || "").trim() || undefined,
    compteId: String(sp.compteId || "").trim() || undefined,
    montant: montantBorne,
    devise,
    libelle: String(sp.libelle || "").trim(),
    date: String(sp.date || "").trim(),
    projetId: String(sp.projetId || "").trim() || undefined,
    budgetLigneId: String(sp.budgetLigneId || "").trim() || undefined,
    plafond,
    jours: Math.max(0, Math.round(Number(sp.jours || 0))),
  };
}

export function refusMontantAuDelaSolde(
  montant: number,
  soldeOuvert: number,
  devise: string
): string | null {
  const demande = roundMoney(Math.abs(Number(montant || 0)));
  const ouvert = roundMoney(Math.abs(Number(soldeOuvert || 0)));
  if (!(demande > 0)) return "Saisir une somme supérieure à zéro.";
  if (demande > ouvert + 0.009) {
    return (
      `Le montant ${formatMontantDevise(demande, devise)} dépasse le solde ouvert ` +
      `${formatMontantDevise(ouvert, devise)}. Aucun règlement n’est proposé au-delà du solde.`
    );
  }
  return null;
}

export function refusFondsCompte(
  montant: number,
  disponible: number,
  devise: string
): string | null {
  const demande = roundMoney(Math.abs(Number(montant || 0)));
  const dispo = roundMoney(Number(disponible || 0));
  if (dispo + 0.009 >= demande) return null;
  return (
    `Fonds insuffisants sur les comptes de trésorerie : disponible ` +
    `${formatMontantDevise(dispo, devise)}, règlement demandé ` +
    `${formatMontantDevise(demande, devise)}. Aucune pièce n’est écrite.`
  );
}

/**
 * Un paiement de fournisseur (classe 4) ne consomme pas à nouveau les fonds
 * du projet : la charge a déjà été utilisée à l’achat. Le blocage projet
 * s’applique seulement si la pièce ferait passer les disponibles sous zéro.
 */
export function refusFondsProjet(opts: {
  disponible: number;
  montant: number;
  devise: string;
  consommeFondsProjet: boolean;
}): string | null {
  if (!opts.consommeFondsProjet) return null;
  const demande = roundMoney(Math.abs(Number(opts.montant || 0)));
  const dispo = roundMoney(Number(opts.disponible || 0));
  if (dispo + 0.009 >= demande) return null;
  return (
    `Fonds projet insuffisants : disponible ${formatMontantDevise(dispo, opts.devise)}, ` +
    `règlement demandé ${formatMontantDevise(demande, opts.devise)}. ` +
    `Aucune pièce n’est écrite.`
  );
}

export function controleReglement(opts: {
  montant: number;
  soldeOuvert: number;
  devise: string;
  tresorerieDisponible: number;
  projetDisponible: number;
  consommeFondsProjet: boolean;
}): { ok: true } | { ok: false; erreur: string } {
  const solde = refusMontantAuDelaSolde(opts.montant, opts.soldeOuvert, opts.devise);
  if (solde) return { ok: false, erreur: solde };
  const compte = refusFondsCompte(opts.montant, opts.tresorerieDisponible, opts.devise);
  if (compte) return { ok: false, erreur: compte };
  const projet = refusFondsProjet({
    disponible: opts.projetDisponible,
    montant: opts.montant,
    devise: opts.devise,
    consommeFondsProjet: opts.consommeFondsProjet,
  });
  if (projet) return { ok: false, erreur: projet };
  return { ok: true };
}
