/**
 * Règles de saisie budgétaire : la ligne appartient au projet,
 * le libellé de pièce reste indépendant, le dépassement alerte sans bloquer.
 */

export type TypeLigneBudget = "ressource" | "depense";

export type LigneBudgetSaisie = {
  id: string;
  code: string;
  libelle: string;
  compte_prefixe: string;
  axe_projet_id: string | null;
  actif?: boolean;
  type_ligne?: string | null;
  typeLigne?: string | null;
  phase_projet?: string | null;
};

export type MouvementPieceBudget = {
  compteNumero: string;
  debit: number;
  credit: number;
  devise: string;
};

export function lignesProposeesPourProjet(
  lignes: LigneBudgetSaisie[],
  axeProjetId: string
): LigneBudgetSaisie[] {
  const projet = String(axeProjetId || "").trim();
  if (!projet) return [];
  return lignes.filter(
    (l) => l.actif !== false && String(l.axe_projet_id || "") === projet
  );
}

/** Compte de fonds ou de subvention, contrepartie d’une réception de projet. */
export function estCompteFondsOuSubvention(numero: string): boolean {
  const n = String(numero || "").trim();
  if (!n || /^702/.test(n)) return false;
  return /^(101|161|162|163|164|165|462|463|464|701|707|751)/.test(n);
}

function prefixeLigne(ligne: {
  compte_prefixe?: string | null;
  comptePrefixe?: string | null;
}): string {
  return String(ligne.compte_prefixe || ligne.comptePrefixe || "").trim();
}

export type CompteOhadaBudget = {
  numero: string;
  libelle?: string | null;
  classe?: number | null;
  type_compte?: string | null;
};

/** Fonds reçus du plan SYCEBNL déjà utilisé : ressource, même en classe 1 ou 4. */
export function estPrefixeFondsRessource(prefixe: string): boolean {
  return /^(101|161|162|163|164|165|462|463|464)/.test(String(prefixe || "").trim());
}

/**
 * Préfixe de contrepartie à ramener au compte de charge OHADA.
 * 42 / 421 = personnel dû ; la charge est 641.
 * 401 reste le fournisseur en saisie : la charge n’est pas unique, on ne la devine pas.
 */
export function harmoniserPrefixeBudget(
  prefixe: string | null | undefined
): string {
  const p = String(prefixe || "").trim();
  if (/^421?/.test(p) || p === "42") return "641";
  return p;
}

function typeDepuisCompteOhada(compte: CompteOhadaBudget): TypeLigneBudget | null {
  const numero = String(compte.numero || "").trim();
  if (!numero) return null;
  if (estPrefixeFondsRessource(numero)) return "ressource";
  const classe = Number(compte.classe || numero[0] || 0);
  const nature = String(compte.type_compte || "").trim().toLowerCase();
  if (nature === "produit" || classe === 7) return "ressource";
  if (nature === "charge" || classe === 6 || classe === 2 || classe === 8) {
    return "depense";
  }
  return null;
}

function typeDepuisPrefixeOhada(prefixe: string): TypeLigneBudget | null {
  if (!prefixe) return null;
  if (estPrefixeFondsRessource(prefixe) || /^7/.test(prefixe)) return "ressource";
  if (/^[268]/.test(prefixe)) return "depense";
  return null;
}

/**
 * Type déduit du compte OHADA rattaché au préfixe.
 * Sans plan fourni, la classe OHADA et les fonds SYCEBNL du plan servent de règle.
 * Contrepartie 401, 467, trésorerie 5, préfixe sans compte : vide.
 */
export function typeLigneDepuisCompte(
  prefixe: string | null | undefined,
  comptes?: CompteOhadaBudget[] | null
): TypeLigneBudget | null {
  const p = harmoniserPrefixeBudget(prefixe);
  if (!p) return null;
  if (comptes && comptes.length > 0) {
    const matches = comptes.filter((c) => {
      const n = String(c.numero || "").trim();
      return n === p || n.startsWith(p);
    });
    if (matches.length === 0) return null;
    const types = new Set(
      matches.map((c) => typeDepuisCompteOhada(c)).filter(Boolean)
    );
    if (types.size !== 1) return null;
    const only = [...types][0];
    return only === "ressource" || only === "depense" ? only : null;
  }
  return typeDepuisPrefixeOhada(p);
}

export function typeLigneEnregistre(
  ligne: {
    type_ligne?: string | null;
    typeLigne?: string | null;
    compte_prefixe?: string | null;
    comptePrefixe?: string | null;
  },
  comptes?: CompteOhadaBudget[] | null
): TypeLigneBudget | null {
  return typeLigneDepuisCompte(prefixeLigne(ligne), comptes);
}

export function libelleTypeLigne(type: TypeLigneBudget | null): string {
  if (type === "ressource") return "Ressource";
  if (type === "depense") return "Dépense";
  return "Type à préciser";
}

/** Ligne de ressources du projet, distincte des lignes de dépenses. */
export function estLigneRessourceBudget(ligne: {
  code?: string | null;
  compte_prefixe?: string | null;
  comptePrefixe?: string | null;
  type_ligne?: string | null;
  typeLigne?: string | null;
}): boolean {
  return typeLigneEnregistre(ligne) === "ressource";
}

export function estLigneDepenseBudget(ligne: {
  compte_prefixe?: string | null;
  comptePrefixe?: string | null;
  type_ligne?: string | null;
  typeLigne?: string | null;
}): boolean {
  return typeLigneEnregistre(ligne) === "depense";
}

export function lignesProposeesPourSaisie(opts: {
  lignes: LigneBudgetSaisie[];
  axeProjetId: string;
  porteSaisie?: string | null;
  compteContrepartie?: string | null;
}): LigneBudgetSaisie[] {
  const duProjet = lignesProposeesPourProjet(opts.lignes, opts.axeProjetId);
  const porte = String(opts.porteSaisie || "").trim().toUpperCase();
  if (porte === "ENTREE") {
    return duProjet.filter((l) => estLigneRessourceBudget(l));
  }
  if (porte === "SORTIE" || porte === "ACHAT") {
    return duProjet.filter((l) => estLigneDepenseBudget(l));
  }
  return duProjet;
}

export function receptionFondsExigeLigneRessource(opts: {
  porteSaisie?: string | null;
  lignes?: Array<{ compteNumero?: string | null; credit?: number | null }>;
}): boolean {
  return String(opts.porteSaisie || "").trim().toUpperCase() === "ENTREE";
}

export function ligneAppartientAuProjet(
  ligne: LigneBudgetSaisie | null | undefined,
  axeProjetId: string
): boolean {
  if (!ligne || ligne.actif === false) return false;
  const projet = String(axeProjetId || "").trim();
  return Boolean(projet) && String(ligne.axe_projet_id || "") === projet;
}

/** Même règle que l’exécution budgétaire : le numéro commence par le préfixe. */
export function compteCorrespondPrefixeLigne(
  numero: string | null | undefined,
  prefixe: string | null | undefined
): boolean {
  const n = String(numero || "").trim();
  const p = String(prefixe || "").trim();
  if (!n || !p) return false;
  return n.startsWith(p);
}

export function estCompteTresorerieBudget(numero: string | null | undefined): boolean {
  return String(numero || "").trim().startsWith("5");
}

/**
 * Contreparties de règlement déjà prévues pour le préfixe de la ligne.
 * Aligné sur prefixeEngagementPourBudget : 401/408 pour les charges 6,
 * 42/43/44 pour le personnel, 481 pour les immobilisations.
 * 404 suit 401 : le plan fournisseur d’achat à crédit accepte 401 et 404.
 */
export function prefixesContrepartieReglementBudget(
  prefixe: string | null | undefined
): string[] {
  const p = String(prefixe || "").trim();
  if (!p) return [];
  if (/^2/.test(p) || /^481/.test(p)) return ["481"];
  if (/^64/.test(p) || /^66/.test(p)) return ["42", "43", "44"];
  if (/^65/.test(p)) return ["401", "404", "467"];
  if (/^6/.test(p)) return ["401", "404", "408"];
  if (/^(162|163|164|462|463|464|161|707|70|75)/.test(p)) return ["408", "41"];
  if (/^(401|404)/.test(p)) return [];
  return ["401", "404"];
}

export function compteEstContrepartieReglementBudget(
  numero: string | null | undefined,
  prefixe: string | null | undefined
): boolean {
  const n = String(numero || "").trim();
  if (!n) return false;
  return prefixesContrepartieReglementBudget(prefixe).some((p) => n.startsWith(p));
}

/** Positions 478 ajoutées par le règlement croisé ou mixte, sans charge ni produit. */
export function estComptePositionChangeBudget(
  numero: string | null | undefined
): boolean {
  return /^478/.test(String(numero || "").trim());
}

/** Fonds d’administration 462 à 464, quote-part 702 : pièce App. 8. */
export function estCompteFondsAdminBudget(
  numero: string | null | undefined
): boolean {
  return /^(462|463|464)/.test(String(numero || "").trim());
}

export function estCompteQuotePartAdminBudget(
  numero: string | null | undefined
): boolean {
  return /^702/.test(String(numero || "").trim());
}

export function prefixeFondsAdminBudget(
  prefixe: string | null | undefined
): boolean {
  return /^(462|463|464)/.test(String(prefixe || "").trim());
}

export function prefixeQuotePartAdminBudget(
  prefixe: string | null | undefined
): boolean {
  return /^702/.test(String(prefixe || "").trim());
}

export function compteAccompagneLigneBudget(
  numero: string | null | undefined,
  prefixe: string | null | undefined
): boolean {
  const n = String(numero || "").trim();
  if (!n) return false;
  if (compteCorrespondPrefixeLigne(n, prefixe)) return true;
  if (estCompteTresorerieBudget(n)) return true;
  if (compteEstContrepartieReglementBudget(n, prefixe)) return true;
  if (estComptePositionChangeBudget(n)) return true;
  if (prefixeFondsAdminBudget(prefixe) && estCompteQuotePartAdminBudget(n)) {
    return true;
  }
  if (prefixeQuotePartAdminBudget(prefixe) && estCompteFondsAdminBudget(n)) {
    return true;
  }
  return false;
}

export function numerosMouvementesPiece(
  mouvements: Array<{
    compteNumero?: string | null;
    debit?: number | null;
    credit?: number | null;
  }>
): string[] {
  const vus = new Set<string>();
  const numeros: string[] = [];
  for (const m of mouvements) {
    const debit = Number(m.debit || 0);
    const credit = Number(m.credit || 0);
    if (debit === 0 && credit === 0) continue;
    const numero = String(m.compteNumero || "").trim();
    if (!numero || vus.has(numero)) continue;
    vus.add(numero);
    numeros.push(numero);
  }
  return numeros;
}

/**
 * Chaque charge, immobilisation ou produit doit porter le préfixe.
 * La trésorerie de classe 5 et la contrepartie de règlement déjà prévue
 * peuvent accompagner. Un règlement 401/521 d’une charge déjà saisie
 * sur ACH reste possible : la pièce de paiement n’a pas à rouvrir le 601.
 */
export function pieceCorrespondPrefixeLigne(
  comptes: Array<string | null | undefined>,
  prefixe: string | null | undefined
): boolean {
  const pref = String(prefixe || "").trim();
  const numeros = [
    ...new Set(comptes.map((c) => String(c || "").trim()).filter(Boolean)),
  ];
  if (!pref || numeros.length === 0) return false;
  if (numeros.some((n) => !compteAccompagneLigneBudget(n, pref))) return false;
  if (numeros.every((n) => estCompteTresorerieBudget(n))) return true;
  if (numeros.some((n) => compteCorrespondPrefixeLigne(n, pref))) return true;
  return numeros.some((n) => compteEstContrepartieReglementBudget(n, pref));
}

export function messageLigneComptesIncompatibles(opts: {
  code: string;
  libelle?: string | null;
  prefixe: string;
  comptes: Array<string | null | undefined>;
}): string | null {
  const prefixe = String(opts.prefixe || "").trim();
  const comptes = [
    ...new Set(
      opts.comptes.map((c) => String(c || "").trim()).filter(Boolean)
    ),
  ];
  if (prefixe && pieceCorrespondPrefixeLigne(comptes, prefixe)) return null;
  const refuse = comptes.find((c) => !compteAccompagneLigneBudget(c, prefixe));
  const horsTreso = comptes.filter((c) => !estCompteTresorerieBudget(c));
  const compte = refuse || horsTreso[0] || comptes[0] || "sans numéro";
  const code = String(opts.code || "").trim() || "choisie";
  const libelle = String(opts.libelle || "").trim();
  const nomLigne = libelle ? `${code} — ${libelle}` : code;
  const prefixeAffiche = prefixe || "absent";
  return `La ligne budgétaire ${nomLigne} (préfixe ${prefixeAffiche}) ne correspond pas au compte ${compte}.`;
}

/** Un mouvement n’entre dans le réalisé d’une ligne que si le préfixe correspond. */
export function mouvementRetenuPourLigneBudget(opts: {
  compteNumero: string;
  prefixe: string;
  budgetLigneIdMouvement?: string | null;
  ligneId: string;
}): boolean {
  if (!compteCorrespondPrefixeLigne(opts.compteNumero, opts.prefixe)) {
    return false;
  }
  const choisie = String(opts.budgetLigneIdMouvement || "").trim();
  if (!choisie || choisie !== opts.ligneId) return false;
  return true;
}

/** Porte à rejouer à la validation. Une pièce ancienne sans porte enregistrée ne passe pas en silence. */
export function porteARejouer(opts: {
  porteSaisie?: string | null;
  achatCredit?: boolean;
  ecritureReglement?: boolean;
  sensReglement?: string | null;
  ecritureChange?: boolean;
  typeLigne?: string | null;
}): string | null {
  const porte = String(opts.porteSaisie || "").trim().toUpperCase();
  if (porte) return porte;
  if (opts.ecritureChange) return "CHANGE";
  if (opts.achatCredit) return "ACHAT";
  if (opts.ecritureReglement) {
    return String(opts.sensReglement || "").trim().toUpperCase() === "ENCAISSEMENT"
      ? "ENTREE"
      : "SORTIE";
  }
  const type = String(opts.typeLigne || "").trim().toLowerCase();
  if (type === "ressource") return "ENTREE";
  if (type === "depense") return "SORTIE";
  return null;
}

export function impactCdfPieceSurPrefixe(
  mouvements: MouvementPieceBudget[],
  prefixe: string
): number {
  const pref = String(prefixe || "").trim();
  if (!pref) return 0;
  let cdf = 0;
  for (const m of mouvements) {
    const numero = String(m.compteNumero || "");
    if (!numero.startsWith(pref)) continue;
    const devise = String(m.devise || "CDF").trim().toUpperCase();
    if (devise === "USD") continue;
    const debit = Number(m.debit || 0);
    const credit = Number(m.credit || 0);
    if (/^7/.test(numero) || /^(101|161|162|163|164|165|462|463|464)/.test(numero)) {
      cdf += credit - debit;
    } else {
      cdf += debit - credit;
    }
  }
  return Math.round(cdf * 100) / 100;
}

/** Impact natif USD de la pièce sur le préfixe. Le CDF n’est pas converti. */
export function impactUsdPieceSurPrefixe(
  mouvements: MouvementPieceBudget[],
  prefixe: string
): number {
  const pref = String(prefixe || "").trim();
  if (!pref) return 0;
  let usd = 0;
  for (const m of mouvements) {
    const numero = String(m.compteNumero || "");
    if (!numero.startsWith(pref)) continue;
    const devise = String(m.devise || "CDF").trim().toUpperCase();
    if (devise !== "USD") continue;
    const debit = Number(m.debit || 0);
    const credit = Number(m.credit || 0);
    if (/^7/.test(numero) || /^(101|161|162|163|164|165|462|463|464)/.test(numero)) {
      usd += credit - debit;
    } else {
      usd += debit - credit;
    }
  }
  return Math.round(usd * 100) / 100;
}

/** Texte comparable : minuscules, sans accent, sans ponctuation. */
export function normaliserTexteBudget(valeur: string): string {
  return String(valeur || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Préfixe de ligne : les trois premiers chiffres du compte, ou le numéro s’il est plus court. */
export function prefixeCompteOhada(numero: string): string {
  const n = String(numero || "").trim();
  if (!n) return "";
  return n.length <= 3 ? n : n.slice(0, 3);
}

const REGLES_CODIFICATION_BUDGET: {
  type: TypeLigneBudget;
  prefixe: string;
  mots: string[];
}[] = [
  {
    type: "depense",
    prefixe: "601",
    mots: ["achat", "achats", "fourniture", "fournitures", "consommable", "consommables"],
  },
  {
    type: "depense",
    prefixe: "611",
    mots: [
      "service exterieur",
      "services exterieurs",
      "service",
      "services",
      "loyer",
      "transport",
      "entretien",
    ],
  },
  {
    type: "depense",
    prefixe: "641",
    mots: [
      "remuneration",
      "remunerations",
      "personnel",
      "salaire",
      "salaires",
      "paie",
    ],
  },
  {
    type: "depense",
    prefixe: "676",
    mots: ["perte de change", "pertes de change"],
  },
  {
    type: "depense",
    prefixe: "651",
    mots: ["autre charge", "autres charges", "emploi du projet", "emplois du projet"],
  },
  {
    type: "ressource",
    prefixe: "162",
    mots: ["investissement", "investissements"],
  },
  {
    type: "ressource",
    prefixe: "462",
    mots: ["fonds d administration", "fonds administration", "administration"],
  },
  {
    type: "ressource",
    prefixe: "702",
    mots: ["quote part", "quotepart"],
  },
  {
    type: "ressource",
    prefixe: "462",
    mots: ["subvention", "subventions"],
  },
  {
    type: "ressource",
    prefixe: "707",
    mots: ["produit accessoire", "produits accessoires"],
  },
  {
    type: "ressource",
    prefixe: "165",
    mots: ["non consomme", "non consommes"],
  },
  {
    type: "ressource",
    prefixe: "164",
    mots: ["autre fonds", "autres fonds", "fonds recu", "fonds recus"],
  },
  {
    type: "ressource",
    prefixe: "161",
    mots: ["emprunt", "emprunts", "pret recu", "prets recus"],
  },
  {
    type: "ressource",
    prefixe: "101",
    mots: ["fonds propre", "fonds propres"],
  },
  {
    type: "ressource",
    prefixe: "163",
    mots: ["contrepartie etat"],
  },
];

function prefixeUtilisablePourType(
  prefixe: string,
  type: TypeLigneBudget,
  comptes?: CompteOhadaBudget[] | null
): boolean {
  return typeLigneDepuisCompte(prefixe, comptes) === type;
}

function prefixeParDefautBudget(
  type: TypeLigneBudget,
  comptes?: CompteOhadaBudget[] | null
): string | null {
  const defaut = type === "ressource" ? "164" : "651";
  if (prefixeUtilisablePourType(defaut, type, comptes)) return defaut;
  const secours = type === "ressource" ? "462" : "601";
  if (prefixeUtilisablePourType(secours, type, comptes)) return secours;
  if (comptes && comptes.length > 0) {
    for (const compte of comptes) {
      if (typeDepuisCompteOhada(compte) !== type) continue;
      const prefixe = prefixeCompteOhada(compte.numero);
      if (prefixeUtilisablePourType(prefixe, type, comptes)) return prefixe;
    }
  }
  return prefixeUtilisablePourType(defaut, type, null) ? defaut : null;
}

/**
 * Compte OHADA posé derrière la saisie.
 * L’auteur du budget donne le libellé et le type ; il ne saisit pas de code.
 * Sans correspondance claire, la ressource va sur 164 et la dépense sur 651.
 */
export function prefixeBudgetAutomatique(
  libelle: string,
  type: TypeLigneBudget,
  comptes?: CompteOhadaBudget[] | null
): string | null {
  if (type !== "ressource" && type !== "depense") return null;
  const texte = normaliserTexteBudget(libelle);
  let meilleurScore = 0;
  let meilleurPrefixe = "";

  const retenir = (prefixe: string, score: number) => {
    if (score <= meilleurScore) return;
    if (!prefixeUtilisablePourType(prefixe, type, comptes)) return;
    meilleurScore = score;
    meilleurPrefixe = prefixe;
  };

  if (texte) {
    for (const regle of REGLES_CODIFICATION_BUDGET) {
      if (regle.type !== type) continue;
      for (const mot of regle.mots) {
        const m = normaliserTexteBudget(mot);
        if (m && (` ${texte} `).includes(` ${m} `)) {
          retenir(regle.prefixe, 20 + m.length);
        }
      }
    }
    if (comptes && comptes.length > 0) {
      for (const compte of comptes) {
        if (typeDepuisCompteOhada(compte) !== type) continue;
        const prefixe = prefixeCompteOhada(compte.numero);
        const libCompte = normaliserTexteBudget(compte.libelle || "");
        if (!libCompte) continue;
        let score = 0;
        if (texte.includes(libCompte) || libCompte.includes(texte)) score += 12;
        for (const mot of libCompte.split(" ")) {
          if (mot.length >= 5 && (` ${texte} `).includes(` ${mot} `)) score += 3;
        }
        retenir(prefixe, score);
      }
    }
  }

  if (meilleurPrefixe) return meilleurPrefixe;
  return prefixeParDefautBudget(type, comptes);
}

/** Code interne de ligne, tiré du libellé. Ce n’est pas un code de compte. */
export function codeBudgetDepuisLibelle(libelle: string): string {
  const compact = normaliserTexteBudget(libelle).replace(/\s+/g, "").toUpperCase();
  return (compact.slice(0, 8) || "LIGNE").slice(0, 20);
}

export function typeLigneDemande(
  valeur: string | null | undefined
): TypeLigneBudget | null {
  const t = String(valeur || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (t === "ressource") return "ressource";
  if (t === "depense") return "depense";
  return null;
}

export function messageAlerteDepassement(opts: {
  code: string;
  libelle: string;
  previsionnel: number;
  realisationApres: number;
  devise?: "USD" | "CDF";
}): string | null {
  const previsionnel = Number(opts.previsionnel || 0);
  const realisation = Number(opts.realisationApres || 0);
  if (realisation <= previsionnel + 0.009) return null;
  const devise = opts.devise === "USD" ? "USD" : "CDF";
  const budget = previsionnel.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const realise = realisation.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `Dépassement de la ligne ${opts.code} — ${opts.libelle} : réalisé ${devise} ${realise} pour un budget ${devise} ${budget}. La pièce reste enregistrée.`;
}
