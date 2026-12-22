/** Règles de clôture de projet : rapport d’exécution, reliquat, choix de l’ordonnateur. */

import { formatMontantDevise, roundMoney } from "./currency";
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

export type LigneRapportCloture = {
  code: string;
  libelle: string;
  nature: "depense" | "produit";
  budgetUsd: number;
  budgetCdf: number;
  realiseUsd: number;
  realiseCdf: number;
};

export type RapportExecutionCloture = {
  titre: string;
  projetCode: string;
  projetLibelle: string;
  dateCloture: string;
  depenses: LigneRapportCloture[];
  produits: LigneRapportCloture[];
  totalDepensesUsd: number;
  totalDepensesCdf: number;
  totalProduitsUsd: number;
  totalProduitsCdf: number;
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

function ligneVide(
  nature: "depense" | "produit",
  libelle: string
): LigneRapportCloture {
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
  depenses: LigneRapportCloture[];
  produits: LigneRapportCloture[];
  fondsNonUtilisesUsd: number;
  fondsNonUtilisesCdf: number;
}): RapportExecutionCloture {
  const depenses =
    opts.depenses.length > 0
      ? opts.depenses
      : [ligneVide("depense", "Aucune dépense comptabilisée")];
  const produits =
    opts.produits.length > 0
      ? opts.produits
      : [ligneVide("produit", "Aucun produit comptabilisé")];
  const totalDepensesUsd = roundMoney(
    depenses.reduce((s, l) => s + Number(l.realiseUsd || 0), 0)
  );
  const totalDepensesCdf = roundMoney(
    depenses.reduce((s, l) => s + Number(l.realiseCdf || 0), 0)
  );
  const totalProduitsUsd = roundMoney(
    produits.reduce((s, l) => s + Number(l.realiseUsd || 0), 0)
  );
  const totalProduitsCdf = roundMoney(
    produits.reduce((s, l) => s + Number(l.realiseCdf || 0), 0)
  );
  return {
    titre: "Rapport d’exécution en dépenses et produits",
    projetCode: opts.projetCode,
    projetLibelle: opts.projetLibelle,
    dateCloture: opts.dateCloture,
    depenses,
    produits,
    totalDepensesUsd,
    totalDepensesCdf,
    totalProduitsUsd,
    totalProduitsCdf,
    fondsNonUtilisesUsd: roundMoney(opts.fondsNonUtilisesUsd),
    fondsNonUtilisesCdf: roundMoney(opts.fondsNonUtilisesCdf),
  };
}

export function lignesRapportDepuisSoldes(
  soldes: SoldeClotureProjet[]
): { depenses: LigneRapportCloture[]; produits: LigneRapportCloture[] } {
  const depensesMap = new Map<string, LigneRapportCloture>();
  const produitsMap = new Map<string, LigneRapportCloture>();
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
  const tri = (a: LigneRapportCloture, b: LigneRapportCloture) =>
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
    "budget_cdf",
    "realise_cdf",
  ];
  const lignes: string[][] = [];
  const pousser = (section: string, l: LigneRapportCloture) => {
    lignes.push([
      section,
      l.code,
      l.libelle,
      formatMontantDevise(l.budgetUsd, "USD"),
      formatMontantDevise(l.realiseUsd, "USD"),
      formatMontantDevise(l.budgetCdf, "CDF"),
      formatMontantDevise(l.realiseCdf, "CDF"),
    ]);
  };
  for (const l of rapport.produits) pousser("produit", l);
  lignes.push([
    "total_produits",
    "",
    "Total produits",
    formatMontantDevise(0, "USD"),
    formatMontantDevise(rapport.totalProduitsUsd, "USD"),
    formatMontantDevise(0, "CDF"),
    formatMontantDevise(rapport.totalProduitsCdf, "CDF"),
  ]);
  for (const l of rapport.depenses) pousser("depense", l);
  lignes.push([
    "total_depenses",
    "",
    "Total dépenses",
    formatMontantDevise(0, "USD"),
    formatMontantDevise(rapport.totalDepensesUsd, "USD"),
    formatMontantDevise(0, "CDF"),
    formatMontantDevise(rapport.totalDepensesCdf, "CDF"),
  ]);
  lignes.push([
    "fonds_non_utilises",
    "",
    "Fonds non utilisés",
    formatMontantDevise(0, "USD"),
    formatMontantDevise(rapport.fondsNonUtilisesUsd, "USD"),
    formatMontantDevise(0, "CDF"),
    formatMontantDevise(rapport.fondsNonUtilisesCdf, "CDF"),
  ]);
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
  if (/^521/.test(n)) return 0;
  if (/^531/.test(n)) return 1;
  if (/^57/.test(n)) return 2;
  return 3;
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
