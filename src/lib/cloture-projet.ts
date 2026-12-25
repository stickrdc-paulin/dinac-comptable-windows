/** Règles de clôture de projet : rapport d’exécution, reliquat, choix de l’ordonnateur. */

import { formatMoneyNumber, formatMontantDevise, roundMoney } from "./currency";
import {
  dateJourLubumbashi,
  refusEcriturePeriodeProjet,
  type DatesProjet,
} from "./projet-periode";

export type SoldeClotureProjet = {
  numero: string;
  libelle: string;
  devise: "USD" | "CDF";
  debit: number;
  credit: number;
  solde: number;
};

export type PieceProposeeCloture = {
  devise: "USD" | "CDF";
  debitNumero: string;
  creditNumero: string;
  montant: number;
  libelle: string;
  axeProjetId?: string;
  piece?: string;
};

export type ChoixFondsCloture =
  | "retour_bailleur"
  | "fonds_propres"
  | "transfert_projet";

export type ReliquatFondsCloture = {
  usd: number;
  cdf: number;
  aReliquat: boolean;
};

export type LigneRapportClotureBrute = {
  code: string;
  libelle: string;
  nature: "depense" | "produit";
  budgetUsd: number;
  budgetCdf: number;
  realiseUsd: number;
  realiseCdf: number;
};

export type LigneRapportCloture = LigneRapportClotureBrute & {
  disponibleUsd: number;
  disponibleCdf: number;
  pourcentageUsd: number | null;
  pourcentageCdf: number | null;
  depassementUsd: boolean;
  depassementCdf: boolean;
};

export type TotauxSectionRapportCloture = {
  budgetUsd: number;
  budgetCdf: number;
  realiseUsd: number;
  realiseCdf: number;
  disponibleUsd: number;
  disponibleCdf: number;
  pourcentageUsd: number | null;
  pourcentageCdf: number | null;
  depassementUsd: boolean;
  depassementCdf: boolean;
};

export type RapportExecutionCloture = {
  titre: string;
  projetCode: string;
  projetLibelle: string;
  dateCloture: string;
  depenses: LigneRapportCloture[];
  produits: LigneRapportCloture[];
  totauxDepenses: TotauxSectionRapportCloture;
  totauxProduits: TotauxSectionRapportCloture;
  totalDepensesUsd: number;
  totalDepensesCdf: number;
  totalProduitsUsd: number;
  totalProduitsCdf: number;
  depassement: boolean;
  fondsNonUtilisesUsd: number;
  fondsNonUtilisesCdf: number;
};

export type TresorerieCloture = {
  numero: string;
  libelle: string;
  usd: number;
  cdf: number;
};

export type ProjetCibleCloture = {
  id: string;
  code: string;
  libelle: string;
};

export type ClotureEnregistree = {
  dateCloture: string;
  choixFonds: ChoixFondsCloture | null;
  accordBailleur: string | null;
  projetCibleId: string | null;
  pieces: { devise: string; piece: string; montant: number }[];
};

export type EtatClotureProjet = {
  projet: {
    id: string;
    code: string;
    libelle: string;
    dateOuverture: string | null;
    dateDebutPreparation: string | null;
    dateDebutExecution: string | null;
    dateFin: string | null;
    clos: boolean;
    dateCloture: string | null;
  } | null;
  soldes: SoldeClotureProjet[];
  fondsNonConsommes: { usd: number; cdf: number; compte: string }[];
  engagements: { usd: number; cdf: number };
  piecesProposees: PieceProposeeCloture[];
  alertes: string[];
  rapport: RapportExecutionCloture | null;
  reliquat: ReliquatFondsCloture;
  tresorerie: TresorerieCloture[];
  projetsCibles: ProjetCibleCloture[];
  clotureEnregistree: ClotureEnregistree | null;
};

export const CHOIX_FONDS_CLOTURE: {
  id: ChoixFondsCloture;
  libelle: string;
}[] = [
  { id: "retour_bailleur", libelle: "Retour des fonds non utilisés au bailleur" },
  {
    id: "fonds_propres",
    libelle: "Réaffectation aux fonds propres, avec accord du bailleur",
  },
  { id: "transfert_projet", libelle: "Transfert vers un autre projet" },
];

export const COMPTE_FONDS_PROPRES = "101000";

/** Fonds non utilisés à la clôture : investissement 162–164, fonctionnement 462–464. */
export const COMPTES_FONDS_CLOTURE = [
  "162000",
  "163000",
  "164000",
  "462000",
  "463000",
  "464000",
] as const;

export function isChoixFondsCloture(v: unknown): v is ChoixFondsCloture {
  return (
    v === "retour_bailleur" || v === "fonds_propres" || v === "transfert_projet"
  );
}

export function reliquatDepuisFonds(
  fonds: { usd: number; cdf: number }[]
): ReliquatFondsCloture {
  let usd = 0;
  let cdf = 0;
  for (const f of fonds) {
    usd = roundMoney(usd + Number(f.usd || 0));
    cdf = roundMoney(cdf + Number(f.cdf || 0));
  }
  return {
    usd,
    cdf,
    aReliquat: usd >= 0.005 || cdf >= 0.005,
  };
}

export function messageConfirmationClotureProjet(code: string) {
  return `clôturer le projet ${code}`;
}

/** Même seuil que l’alerte de saisie : au-delà de 0,009, le réalisé dépasse le budget. */
const SEUIL_DEPASSEMENT = 0.009;

export function pourcentageExecutionBudget(
  budget: number,
  realise: number
): number | null {
  const prevu = roundMoney(budget);
  const fait = roundMoney(realise);
  if (prevu !== 0) return roundMoney((fait / prevu) * 100);
  if (fait !== 0) return null;
  return 0;
}

export function depasseBudget(budget: number, realise: number): boolean {
  return roundMoney(realise) > roundMoney(budget) + SEUIL_DEPASSEMENT;
}

export function completerLigneRapportCloture(
  ligne: LigneRapportClotureBrute
): LigneRapportCloture {
  const budgetUsd = roundMoney(Number(ligne.budgetUsd || 0));
  const budgetCdf = roundMoney(Number(ligne.budgetCdf || 0));
  const realiseUsd = roundMoney(Number(ligne.realiseUsd || 0));
  const realiseCdf = roundMoney(Number(ligne.realiseCdf || 0));
  return {
    code: String(ligne.code || ""),
    libelle: String(ligne.libelle || ""),
    nature: ligne.nature === "produit" ? "produit" : "depense",
    budgetUsd,
    budgetCdf,
    realiseUsd,
    realiseCdf,
    disponibleUsd: roundMoney(budgetUsd - realiseUsd),
    disponibleCdf: roundMoney(budgetCdf - realiseCdf),
    pourcentageUsd: pourcentageExecutionBudget(budgetUsd, realiseUsd),
    pourcentageCdf: pourcentageExecutionBudget(budgetCdf, realiseCdf),
    depassementUsd: depasseBudget(budgetUsd, realiseUsd),
    depassementCdf: depasseBudget(budgetCdf, realiseCdf),
  };
}

export function totauxSectionRapportCloture(
  lignes: LigneRapportCloture[]
): TotauxSectionRapportCloture {
  const budgetUsd = roundMoney(
    lignes.reduce((s, l) => s + Number(l.budgetUsd || 0), 0)
  );
  const budgetCdf = roundMoney(
    lignes.reduce((s, l) => s + Number(l.budgetCdf || 0), 0)
  );
  const realiseUsd = roundMoney(
    lignes.reduce((s, l) => s + Number(l.realiseUsd || 0), 0)
  );
  const realiseCdf = roundMoney(
    lignes.reduce((s, l) => s + Number(l.realiseCdf || 0), 0)
  );
  return {
    budgetUsd,
    budgetCdf,
    realiseUsd,
    realiseCdf,
    disponibleUsd: roundMoney(budgetUsd - realiseUsd),
    disponibleCdf: roundMoney(budgetCdf - realiseCdf),
    pourcentageUsd: pourcentageExecutionBudget(budgetUsd, realiseUsd),
    pourcentageCdf: pourcentageExecutionBudget(budgetCdf, realiseCdf),
    depassementUsd: depasseBudget(budgetUsd, realiseUsd),
    depassementCdf: depasseBudget(budgetCdf, realiseCdf),
  };
}

export function libelleDepassementRapport(
  usd: boolean,
  cdf: boolean
): string {
  if (usd && cdf) return "Dépassement USD et CDF";
  if (usd) return "Dépassement USD";
  if (cdf) return "Dépassement CDF";
  return "";
}

export function formatPourcentageRapport(p: number | null | undefined): string {
  if (p == null || !Number.isFinite(Number(p))) return "—";
  return `${formatMoneyNumber(p)} %`;
}

function ligneVide(
  nature: "depense" | "produit",
  libelle: string
): LigneRapportClotureBrute {
  return {
    code: "",
    libelle,
    nature,
    budgetUsd: 0,
    budgetCdf: 0,
    realiseUsd: 0,
    realiseCdf: 0,
  };
}

export function construireRapportExecutionCloture(opts: {
  projetCode: string;
  projetLibelle: string;
  dateCloture: string;
  depenses: LigneRapportClotureBrute[];
  produits: LigneRapportClotureBrute[];
  fondsNonUtilisesUsd: number;
  fondsNonUtilisesCdf: number;
}): RapportExecutionCloture {
  const depenses = (
    opts.depenses.length > 0
      ? opts.depenses
      : [ligneVide("depense", "Aucune dépense comptabilisée")]
  ).map(completerLigneRapportCloture);
  const produits = (
    opts.produits.length > 0
      ? opts.produits
      : [ligneVide("produit", "Aucun produit comptabilisé")]
  ).map(completerLigneRapportCloture);
  const totauxDepenses = totauxSectionRapportCloture(depenses);
  const totauxProduits = totauxSectionRapportCloture(produits);
  const depassement =
    depenses.some((l) => l.depassementUsd || l.depassementCdf) ||
    produits.some((l) => l.depassementUsd || l.depassementCdf) ||
    totauxDepenses.depassementUsd ||
    totauxDepenses.depassementCdf ||
    totauxProduits.depassementUsd ||
    totauxProduits.depassementCdf;
  return {
    titre: "Rapport d’exécution en dépenses et produits",
    projetCode: opts.projetCode,
    projetLibelle: opts.projetLibelle,
    dateCloture: opts.dateCloture,
    depenses,
    produits,
    totauxDepenses,
    totauxProduits,
    totalDepensesUsd: totauxDepenses.realiseUsd,
    totalDepensesCdf: totauxDepenses.realiseCdf,
    totalProduitsUsd: totauxProduits.realiseUsd,
    totalProduitsCdf: totauxProduits.realiseCdf,
    depassement,
    fondsNonUtilisesUsd: roundMoney(opts.fondsNonUtilisesUsd),
    fondsNonUtilisesCdf: roundMoney(opts.fondsNonUtilisesCdf),
  };
}

/** Recalcule disponible, pourcentage et dépassement d’un rapport déjà enregistré. */
export function normaliserRapportExecutionCloture(
  rapport: RapportExecutionCloture
): RapportExecutionCloture {
  return construireRapportExecutionCloture({
    projetCode: rapport.projetCode,
    projetLibelle: rapport.projetLibelle,
    dateCloture: rapport.dateCloture,
    depenses: rapport.depenses || [],
    produits: rapport.produits || [],
    fondsNonUtilisesUsd: rapport.fondsNonUtilisesUsd,
    fondsNonUtilisesCdf: rapport.fondsNonUtilisesCdf,
  });
}

export function lignesRapportDepuisSoldes(
  soldes: SoldeClotureProjet[]
): { depenses: LigneRapportClotureBrute[]; produits: LigneRapportClotureBrute[] } {
  const depensesMap = new Map<string, LigneRapportClotureBrute>();
  const produitsMap = new Map<string, LigneRapportClotureBrute>();
  for (const s of soldes) {
    const n = String(s.numero || "");
    const nature: "depense" | "produit" | null = /^6/.test(n)
      ? "depense"
      : /^7/.test(n)
        ? "produit"
        : null;
    if (!nature) continue;
    const map = nature === "depense" ? depensesMap : produitsMap;
    const actuel = map.get(n) || {
      code: n,
      libelle: s.libelle,
      nature,
      budgetUsd: 0,
      budgetCdf: 0,
      realiseUsd: 0,
      realiseCdf: 0,
    };
    const montant =
      nature === "depense"
        ? roundMoney(s.debit - s.credit)
        : roundMoney(s.credit - s.debit);
    if (s.devise === "USD") actuel.realiseUsd = roundMoney(actuel.realiseUsd + montant);
    else actuel.realiseCdf = roundMoney(actuel.realiseCdf + montant);
    map.set(n, actuel);
  }
  const tri = (a: LigneRapportClotureBrute, b: LigneRapportClotureBrute) =>
    a.code.localeCompare(b.code);
  return {
    depenses: [...depensesMap.values()].sort(tri),
    produits: [...produitsMap.values()].sort(tri),
  };
}

export function lignesCsvRapportExecutionCloture(
  rapport: RapportExecutionCloture
): { entetes: string[]; lignes: string[][] } {
  const entetes = [
    "section",
    "code",
    "libelle",
    "budget_usd",
    "realise_usd",
    "disponible_usd",
    "pourcentage_usd",
    "budget_cdf",
    "realise_cdf",
    "disponible_cdf",
    "pourcentage_cdf",
    "signalement",
  ];
  const lignes: string[][] = [];
  const normalise = normaliserRapportExecutionCloture(rapport);
  const pousser = (section: string, l: LigneRapportCloture) => {
    lignes.push([
      section,
      l.code,
      l.libelle,
      formatMontantDevise(l.budgetUsd, "USD"),
      formatMontantDevise(l.realiseUsd, "USD"),
      formatMontantDevise(l.disponibleUsd, "USD"),
      formatPourcentageRapport(l.pourcentageUsd),
      formatMontantDevise(l.budgetCdf, "CDF"),
      formatMontantDevise(l.realiseCdf, "CDF"),
      formatMontantDevise(l.disponibleCdf, "CDF"),
      formatPourcentageRapport(l.pourcentageCdf),
      libelleDepassementRapport(l.depassementUsd, l.depassementCdf),
    ]);
  };
  const pousserTotal = (
    section: string,
    libelle: string,
    totaux: TotauxSectionRapportCloture
  ) => {
    lignes.push([
      section,
      "",
      libelle,
      formatMontantDevise(totaux.budgetUsd, "USD"),
      formatMontantDevise(totaux.realiseUsd, "USD"),
      formatMontantDevise(totaux.disponibleUsd, "USD"),
      formatPourcentageRapport(totaux.pourcentageUsd),
      formatMontantDevise(totaux.budgetCdf, "CDF"),
      formatMontantDevise(totaux.realiseCdf, "CDF"),
      formatMontantDevise(totaux.disponibleCdf, "CDF"),
      formatPourcentageRapport(totaux.pourcentageCdf),
      libelleDepassementRapport(totaux.depassementUsd, totaux.depassementCdf),
    ]);
  };
  for (const l of normalise.produits) pousser("produit", l);
  pousserTotal("total_produits", "Total produits", normalise.totauxProduits);
  for (const l of normalise.depenses) pousser("depense", l);
  pousserTotal("total_depenses", "Total dépenses", normalise.totauxDepenses);
  lignes.push([
    "fonds_non_utilises",
    "",
    "Fonds non utilisés",
    formatMontantDevise(0, "USD"),
    formatMontantDevise(normalise.fondsNonUtilisesUsd, "USD"),
    formatMontantDevise(0, "USD"),
    "",
    formatMontantDevise(0, "CDF"),
    formatMontantDevise(normalise.fondsNonUtilisesCdf, "CDF"),
    formatMontantDevise(0, "CDF"),
    "",
    "",
  ]);
  if (normalise.depassement) {
    lignes.push([
      "depassement",
      "",
      "Dépassement budgétaire signalé. La clôture n’est pas bloquée. Aucune pièce n’est écrite pour ce motif.",
      formatMontantDevise(0, "USD"),
      formatMontantDevise(0, "USD"),
      formatMontantDevise(0, "USD"),
      "",
      formatMontantDevise(0, "CDF"),
      formatMontantDevise(0, "CDF"),
      formatMontantDevise(0, "CDF"),
      "",
      "Dépassement budgétaire",
    ]);
  }
  return { entetes, lignes };
}

export function csvRapportExecutionCloture(rapport: RapportExecutionCloture) {
  const { entetes, lignes } = lignesCsvRapportExecutionCloture(rapport);
  const esc = (v: string) => {
    if (/[;"\n\r]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
    return v;
  };
  return [entetes, ...lignes].map((r) => r.map(esc).join(";")).join("\r\n");
}

export function refusProjetCibleTransfert(opts: {
  projet: DatesProjet | null | undefined;
  dateCloture: string;
  aujourdhui?: string;
}): string | null {
  if (!opts.projet) return "PROJET_CIBLE_INVALIDE";
  if (opts.projet.clos) return "PROJET_CIBLE_INVALIDE";
  return refusEcriturePeriodeProjet({
    projet: opts.projet,
    dateEcriture: opts.dateCloture,
    nature: "ressource",
    aujourdhui: opts.aujourdhui || dateJourLubumbashi(),
    clotureProjet: false,
  });
}

export function validerChoixFondsCloture(opts: {
  reliquat: ReliquatFondsCloture;
  choix?: string | null;
  accordBailleur?: string | null;
  projetCibleId?: string | null;
  projetSourceId?: string | null;
  projetsCiblesIds?: string[];
}): { ok: true; choix: ChoixFondsCloture | null } | { ok: false; erreur: string } {
  if (!opts.reliquat.aReliquat) {
    return { ok: true, choix: null };
  }
  const choix = String(opts.choix || "").trim();
  if (!choix) return { ok: false, erreur: "CHOIX_FONDS_REQUIS" };
  if (!isChoixFondsCloture(choix)) {
    return { ok: false, erreur: "CHOIX_FONDS_INVALIDE" };
  }
  switch (choix) {
    case "retour_bailleur":
      return { ok: true, choix };
    case "fonds_propres": {
      const accord = String(opts.accordBailleur || "").trim();
      if (!accord) return { ok: false, erreur: "ACCORD_BAILLEUR_REQUIS" };
      return { ok: true, choix };
    }
    case "transfert_projet": {
      const cible = String(opts.projetCibleId || "").trim();
      if (!cible) return { ok: false, erreur: "PROJET_CIBLE_REQUIS" };
      if (opts.projetSourceId && cible === opts.projetSourceId) {
        return { ok: false, erreur: "PROJET_CIBLE_INVALIDE" };
      }
      if (
        opts.projetsCiblesIds &&
        !opts.projetsCiblesIds.includes(cible)
      ) {
        return { ok: false, erreur: "PROJET_CIBLE_INVALIDE" };
      }
      return { ok: true, choix };
    }
    default: {
      const _jamais: never = choix;
      return { ok: false, erreur: `CHOIX_FONDS_INVALIDE:${_jamais}` };
    }
  }
}

function prioriteTreso(numero: string) {
  const n = String(numero || "");
  if (/^52/.test(n)) return 0;
  if (/^57/.test(n)) return 1;
  if (/^55/.test(n)) return 2;
  if (/^53/.test(n)) return 3;
  return 4;
}

export function allouerReliquatSurTresorerie(
  montant: number,
  devise: "USD" | "CDF",
  tresorerie: TresorerieCloture[]
): { allocations: { numero: string; montant: number }[]; manque: number } {
  const besoin = roundMoney(Math.max(0, montant));
  const comptes = [...tresorerie]
    .map((t) => ({
      numero: t.numero,
      dispo: roundMoney(devise === "USD" ? t.usd : t.cdf),
    }))
    .filter((t) => t.dispo >= 0.005)
    .sort((a, b) => {
      const p = prioriteTreso(a.numero) - prioriteTreso(b.numero);
      if (p !== 0) return p;
      return b.dispo - a.dispo;
    });
  const allocations: { numero: string; montant: number }[] = [];
  let reste = besoin;
  for (const c of comptes) {
    if (reste < 0.005) break;
    const pris = roundMoney(Math.min(c.dispo, reste));
    if (pris < 0.005) continue;
    allocations.push({ numero: c.numero, montant: pris });
    reste = roundMoney(reste - pris);
  }
  return { allocations, manque: reste < 0.005 ? 0 : reste };
}

export function construirePiecesChoixFonds(opts: {
  choix: ChoixFondsCloture | null;
  fondsNonConsommes: { compte: string; usd: number; cdf: number }[];
  tresorerie: TresorerieCloture[];
  projetSourceId: string;
  projetCibleId?: string | null;
}): { pieces: PieceProposeeCloture[]; erreur: string | null } {
  if (!opts.choix) return { pieces: [], erreur: null };
  const pieces: PieceProposeeCloture[] = [];
  const soldesTreso = opts.tresorerie.map((t) => ({ ...t }));

  for (const fonds of opts.fondsNonConsommes) {
    for (const devise of ["USD", "CDF"] as const) {
      const montant = devise === "USD" ? fonds.usd : fonds.cdf;
      if (montant < 0.005) continue;
      switch (opts.choix) {
        case "fonds_propres":
          pieces.push({
            devise,
            debitNumero: fonds.compte,
            creditNumero: COMPTE_FONDS_PROPRES,
            montant,
            libelle: `Réaffectation aux fonds propres ${fonds.compte} — ${devise}`,
            axeProjetId: opts.projetSourceId,
          });
          break;
        case "retour_bailleur":
        case "transfert_projet": {
          const alloc = allouerReliquatSurTresorerie(
            montant,
            devise,
            soldesTreso
          );
          if (alloc.manque >= 0.005) {
            return { pieces: [], erreur: "TRESORERIE_RELIQUAT_INSUFFISANTE" };
          }
          for (const a of alloc.allocations) {
            pieces.push({
              devise,
              debitNumero: fonds.compte,
              creditNumero: a.numero,
              montant: a.montant,
              libelle:
                opts.choix === "retour_bailleur"
                  ? `Retour au bailleur ${fonds.compte} — ${devise}`
                  : `Transfert hors projet ${fonds.compte} — ${devise}`,
              axeProjetId: opts.projetSourceId,
            });
            if (opts.choix === "transfert_projet") {
              const cible = String(opts.projetCibleId || "").trim();
              pieces.push({
                devise,
                debitNumero: a.numero,
                creditNumero: fonds.compte,
                montant: a.montant,
                libelle: `Transfert vers le projet cible ${fonds.compte} — ${devise}`,
                axeProjetId: cible,
                piece: "cible",
              });
            }
            const t = soldesTreso.find((x) => x.numero === a.numero);
            if (t) {
              if (devise === "USD") t.usd = roundMoney(t.usd - a.montant);
              else t.cdf = roundMoney(t.cdf - a.montant);
            }
          }
          break;
        }
        default: {
          const _jamais: never = opts.choix;
          return { pieces: [], erreur: `CHOIX_FONDS_INVALIDE:${_jamais}` };
        }
      }
    }
  }
  return { pieces, erreur: null };
}

export function messageErreurClotureProjet(code: string): string | null {
  switch (code) {
    case "CHOIX_FONDS_REQUIS":
      return "Des fonds non utilisés restent. L’ordonnateur doit choisir : retour au bailleur, réaffectation aux fonds propres, ou transfert vers un autre projet.";
    case "CHOIX_FONDS_INVALIDE":
      return "Le choix des fonds non utilisés est invalide.";
    case "ACCORD_BAILLEUR_REQUIS":
      return "La réaffectation aux fonds propres exige l’accord du bailleur.";
    case "PROJET_CIBLE_REQUIS":
      return "Le transfert exige un projet destinataire.";
    case "PROJET_CIBLE_INVALIDE":
      return "Le projet destinataire est invalide, déjà clos, ou hors de sa période à la date de clôture.";
    case "TRESORERIE_RELIQUAT_INSUFFISANTE":
      return "La trésorerie native du projet ne couvre pas les fonds non utilisés. Aucune conversion n’est faite.";
    case "CONFIRMATION_CLOTURE_PROJET":
      return "Pour confirmer, recopier la phrase demandée.";
    default:
      return null;
  }
}
