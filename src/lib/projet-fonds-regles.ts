/**
 * Règles des fonds projet : soldes natifs CDF et USD, sans contrevaleur.
 * Après un change, l’emploi suit la devise réellement décaissée.
 */

import { normalizeDevise, type DeviseCode } from "./currency";
import {
  piecePortePositionsChange,
  sortieTresoreriePiece,
  type CompteMetaChange,
  type LignePieceChange,
} from "./change-auto";

function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

/**
 * Comptes de fonds reçus / mis à disposition du projet.
 * Inclut fonds propres (101), emprunts (161), schéma officiel 162/462,
 * legacy 701/751 et 707. Exclut 702 (quote-part / neutralisation App. 8)
 * et les gains ou pertes de change 77 / 67, qui restent visibles ailleurs.
 * La quote-part 462 → 702 ne diminue pas les fonds reçus : elle neutralise
 * une charge déjà comptée dans les fonds utilisés.
 */
export function isCompteFondsRecus(numero: string): boolean {
  const n = String(numero || "");
  if (/^702/.test(n)) return false;
  return /^(101|161|162|163|164|165|462|463|464|701|751|707)/.test(n);
}

/** Emplois / dépenses projet : immobilisations cl.2 + charges cl.6. */
export function isCompteFondsUtilises(classe: number): boolean {
  const c = Number(classe);
  return c === 2 || c === 6;
}

/** Quote-part App. 8 : la pièce touche 702, donc le mouvement de fonds n’est pas un reçu. */
export function isCompteQuotePartFonds(numero: string): boolean {
  return /^702/.test(String(numero || ""));
}

/** Créance constatée avant l’encaissement : bailleur 408, client 41. */
export function isCompteCreanceAvantFonds(numero: string): boolean {
  return /^(408|41)/.test(String(numero || ""));
}

/** Dette constatée avant le paiement : fournisseur, personnel, immobilisation. */
export function isCompteDetteAvantFonds(numero: string): boolean {
  return /^(401|404|42|43|44|481)/.test(String(numero || ""));
}

export type SoldesFondsNatif = {
  recusCdf: number;
  recusUsd: number;
  utilisesCdf: number;
  utilisesUsd: number;
  disponibleCdf: number;
  disponibleUsd: number;
};

export type SoldesFondsProjet = {
  axeId: string;
  /** Fonds reçus CDF natifs. Conservé pour les lecteurs historiques. */
  fondsDecaisses: number;
  /** Fonds utilisés CDF natifs. Conservé pour les lecteurs historiques. */
  fondsUtilises: number;
  /** Disponible CDF natif. Le plafond de saisie lit `natif`. */
  fondsDisponible: number;
  sourceDecaisses: "ecritures" | "aucun";
  devise: "CDF";
  natif: SoldesFondsNatif;
};

export type LigneImpactFonds = {
  compteId: string;
  numero?: string;
  classe?: number;
  debit: number;
  credit: number;
  devise?: string;
  taux_cdf?: number;
  axeProjetId?: string | null;
};

export type ImpactFondsNatif = {
  deltaRecusCdf: number;
  deltaRecusUsd: number;
  deltaUtilisesCdf: number;
  deltaUtilisesUsd: number;
};

export type FondsProjetInsuffisantDetail = {
  code: "FONDS_PROJET_INSUFFISANTS";
  axeProjetId: string;
  devise: DeviseCode;
  fondsDecaisses: number;
  fondsUtilises: number;
  pieceUtilises: number;
  manque: number;
};

export type MouvementFondsPiece = {
  axeProjetId: string;
  ecritureId?: string;
  periode?: string;
  numero: string;
  classe: number;
  devise: string;
  debit: number;
  credit: number;
};

function videImpact(): ImpactFondsNatif {
  return {
    deltaRecusCdf: 0,
    deltaRecusUsd: 0,
    deltaUtilisesCdf: 0,
    deltaUtilisesUsd: 0,
  };
}

function ajouterDevise(
  impact: ImpactFondsNatif,
  champ: "deltaRecus" | "deltaUtilises",
  devise: DeviseCode,
  montant: number
) {
  const m = roundMoney(montant);
  if (devise === "USD") {
    if (champ === "deltaRecus") {
      impact.deltaRecusUsd = roundMoney(impact.deltaRecusUsd + m);
    } else {
      impact.deltaUtilisesUsd = roundMoney(impact.deltaUtilisesUsd + m);
    }
  } else if (champ === "deltaRecus") {
    impact.deltaRecusCdf = roundMoney(impact.deltaRecusCdf + m);
  } else {
    impact.deltaUtilisesCdf = roundMoney(impact.deltaUtilisesCdf + m);
  }
}

function piecePorteTresorerie(mouvements: MouvementFondsPiece[]): boolean {
  return mouvements.some(
    (m) =>
      Number(m.classe) === 5 &&
      (Math.abs(roundMoney(m.debit)) > 0.009 || Math.abs(roundMoney(m.credit)) > 0.009)
  );
}

function entreeTresoreriePiece(mouvements: MouvementFondsPiece[]): {
  cdf: number;
  usd: number;
  devise: DeviseCode | null;
} {
  let cdf = 0;
  let usd = 0;
  for (const m of mouvements) {
    if (Number(m.classe) !== 5) continue;
    const entree = roundMoney(Number(m.debit || 0) - Number(m.credit || 0));
    if (!(entree > 0.009)) continue;
    if (normalizeDevise(m.devise) === "USD") usd = roundMoney(usd + entree);
    else cdf = roundMoney(cdf + entree);
  }
  const devise: DeviseCode | null =
    usd > 0.009 && !(cdf > 0.009)
      ? "USD"
      : cdf > 0.009 && !(usd > 0.009)
        ? "CDF"
        : usd > 0.009
          ? "USD"
          : cdf > 0.009
            ? "CDF"
            : null;
  return { cdf, usd, devise };
}

/**
 * Impute reçus et utilisés d’une pièce, devise native par native.
 * Une constatation sans trésorerie (facture, livraison, travail d’agent)
 * ne change ni les reçus ni les utilisés : les disponibles restent inchangés.
 * Le paiement d’une dette consomme les fonds. L’encaissement d’une créance
 * les fait entrer. Si le change 478 est ouvert et que la trésorerie sort
 * dans l’autre devise, les emplois suivent la devise réellement décaissée.
 */
export function imputerMouvementsPiece(
  mouvements: MouvementFondsPiece[]
): ImpactFondsNatif {
  const impact = videImpact();
  if (mouvements.length === 0) return impact;

  const comptesById = new Map<string, CompteMetaChange>();
  const lignes: LignePieceChange[] = [];
  for (const m of mouvements) {
    const id = `${m.numero}:${m.devise}:${m.debit}:${m.credit}:${lignes.length}`;
    comptesById.set(id, {
      id,
      numero: m.numero,
      classe: Number(m.classe),
    });
    lignes.push({
      compteId: id,
      debit: m.debit,
      credit: m.credit,
      devise: m.devise,
    });
  }

  const pieceQuotePart = mouvements.some((m) => isCompteQuotePartFonds(m.numero));
  const aTresorerie = piecePorteTresorerie(mouvements);
  const devisesPiece = new Set(lignes.map((l) => normalizeDevise(l.devise || "CDF")));
  const changeOuvert =
    piecePortePositionsChange(lignes, comptesById) ||
    (devisesPiece.has("CDF") && devisesPiece.has("USD"));
  const sortie = sortieTresoreriePiece(lignes, comptesById);
  const entree = entreeTresoreriePiece(mouvements);

  let utiliseCdf = 0;
  let utiliseUsd = 0;
  for (const m of mouvements) {
    const devise = normalizeDevise(m.devise);
    const d = roundMoney(m.debit);
    const c = roundMoney(m.credit);
    if (isCompteFondsRecus(m.numero)) {
      if (pieceQuotePart) continue;
      // Facture bailleur 408/701 : le produit est au bilan, les fonds ne sont pas reçus.
      if (!aTresorerie) continue;
      ajouterDevise(impact, "deltaRecus", devise, c - d);
    } else if (isCompteFondsUtilises(m.classe)) {
      // Achat à crédit ou travail d’agent : la charge est au bilan, pas encore un emploi de caisse.
      if (!aTresorerie) continue;
      if (devise === "USD") utiliseUsd = roundMoney(utiliseUsd + (d - c));
      else utiliseCdf = roundMoney(utiliseCdf + (d - c));
    }
  }

  if (
    changeOuvert &&
    sortie.devise &&
    (utiliseCdf > 0.009 || utiliseUsd > 0.009)
  ) {
    const utiliseOrigine =
      utiliseCdf > 0.009 && !(utiliseUsd > 0.009)
        ? "CDF"
        : utiliseUsd > 0.009 && !(utiliseCdf > 0.009)
          ? "USD"
          : null;
    if (utiliseOrigine && utiliseOrigine !== sortie.devise) {
      const montantDecaisse =
        sortie.devise === "USD" ? sortie.usd : sortie.cdf;
      ajouterDevise(impact, "deltaUtilises", sortie.devise, montantDecaisse);
      return impact;
    }
  }

  if (utiliseCdf) ajouterDevise(impact, "deltaUtilises", "CDF", utiliseCdf);
  if (utiliseUsd) ajouterDevise(impact, "deltaUtilises", "USD", utiliseUsd);

  const dejaUtilise =
    impact.deltaUtilisesCdf > 0.009 || impact.deltaUtilisesUsd > 0.009;
  const dejaRecu = impact.deltaRecusCdf > 0.009 || impact.deltaRecusUsd > 0.009;
  const dettePayee = mouvements.some(
    (m) => isCompteDetteAvantFonds(m.numero) && roundMoney(m.debit) > 0.009
  );
  const creanceEncaissee = mouvements.some(
    (m) => isCompteCreanceAvantFonds(m.numero) && roundMoney(m.credit) > 0.009
  );

  if (!dejaUtilise && dettePayee && sortie.devise) {
    const montant = sortie.devise === "USD" ? sortie.usd : sortie.cdf;
    ajouterDevise(impact, "deltaUtilises", sortie.devise, montant);
  }
  if (!dejaRecu && !pieceQuotePart && creanceEncaissee && entree.devise) {
    const montant = entree.devise === "USD" ? entree.usd : entree.cdf;
    ajouterDevise(impact, "deltaRecus", entree.devise, montant);
  }
  return impact;
}

/**
 * Impact d’une pièce sur reçus / utilisés par axe projet, devises natives.
 */
export function impactPieceFondsProjet(
  lignes: LigneImpactFonds[],
  comptesById: Map<string, { numero: string; classe: number }>,
  axeProjetIdGlobal?: string | null
): Record<string, ImpactFondsNatif> {
  const parAxe = new Map<string, MouvementFondsPiece[]>();

  for (const l of lignes) {
    const axe = l.axeProjetId || axeProjetIdGlobal || null;
    if (!axe) continue;
    const meta = comptesById.get(l.compteId);
    const numero = l.numero || meta?.numero || "";
    const classe = l.classe != null ? Number(l.classe) : Number(meta?.classe || 0);
    const liste = parAxe.get(axe) || [];
    liste.push({
      axeProjetId: axe,
      numero,
      classe,
      devise: l.devise || "CDF",
      debit: Number(l.debit || 0),
      credit: Number(l.credit || 0),
    });
    parAxe.set(axe, liste);
  }

  const out: Record<string, ImpactFondsNatif> = {};
  for (const [axe, mouvements] of parAxe) {
    out[axe] = imputerMouvementsPiece(mouvements);
  }
  return out;
}

export function messageFondsProjetInsuffisants(
  d: FondsProjetInsuffisantDetail
): string {
  const devise = d.devise || "CDF";
  return (
    `Fonds projet insuffisants : disponibles ne peuvent pas être négatifs. ` +
    `Reçus (décaissés) ${d.fondsDecaisses.toFixed(2)} ${devise}, ` +
    `déjà utilisés ${roundMoney(d.fondsUtilises - d.pieceUtilises).toFixed(2)} ${devise}, ` +
    `cette pièce +${d.pieceUtilises.toFixed(2)} ${devise} ` +
    `(manque ${d.manque.toFixed(2)} ${devise}). ` +
    `Saisir d’abord un reçu de fonds (ex. D banque/caisse · C 101000 / 162000 / 462000) avec l’axe projet.`
  );
}

function disponibleNatif(
  avant: SoldesFondsProjet | undefined,
  devise: DeviseCode
): { recus: number; utilises: number } {
  if (devise === "USD") {
    return {
      recus: roundMoney(Math.max(0, Number(avant?.natif?.recusUsd || 0))),
      utilises: roundMoney(Number(avant?.natif?.utilisesUsd || 0)),
    };
  }
  return {
    recus: roundMoney(Math.max(0, Number(avant?.natif?.recusCdf || 0))),
    utilises: roundMoney(Number(avant?.natif?.utilisesCdf || 0)),
  };
}

/**
 * Bloque une pièce qui ferait utilisés > reçus sur un projet,
 * devise native par native. Aucune contrevaleur CDF.
 */
export function controlerFondsProjetApresPiece(opts: {
  soldesAvant: Record<string, SoldesFondsProjet>;
  impact: Record<string, ImpactFondsNatif>;
}): { ok: true } | { ok: false; detail: FondsProjetInsuffisantDetail } {
  for (const [axeId, delta] of Object.entries(opts.impact)) {
    const avant = opts.soldesAvant[axeId];
    const devises: DeviseCode[] = ["USD", "CDF"];
    for (const devise of devises) {
      const deltaUtilises =
        devise === "USD" ? delta.deltaUtilisesUsd : delta.deltaUtilisesCdf;
      const deltaRecus =
        devise === "USD" ? delta.deltaRecusUsd : delta.deltaRecusCdf;
      if (!(deltaUtilises > 0.009)) continue;
      const base = disponibleNatif(avant, devise);
      const recus = roundMoney(Math.max(0, base.recus + deltaRecus));
      const utilises = roundMoney(base.utilises + deltaUtilises);
      if (utilises <= recus + 0.009) continue;
      return {
        ok: false,
        detail: {
          code: "FONDS_PROJET_INSUFFISANTS",
          axeProjetId: axeId,
          devise,
          fondsDecaisses: recus,
          fondsUtilises: utilises,
          pieceUtilises: roundMoney(deltaUtilises),
          manque: roundMoney(utilises - recus),
        },
      };
    }
  }
  return { ok: true };
}