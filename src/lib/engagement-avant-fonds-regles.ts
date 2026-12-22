/**
 * Plafond d’engagement avant fonds : une constatation sans trésorerie
 * passe seulement si les fonds reçus la couvrent, ou si un décideur
 * a autorisé un plafond qui la couvre encore. CDF et USD restent séparés.
 */

import { normalizeDevise, type DeviseCode } from "./currency";
import {
  isCompteCreanceAvantFonds,
  isCompteFondsUtilises,
  type MouvementFondsPiece,
  type SoldesFondsProjet,
} from "./projet-fonds-regles";

function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

export type SourceEngagement = "facture_bailleur" | "somme_decidee";

export type PlafondEngagement = {
  autoriseCdf: number;
  autoriseUsd: number;
};

export type EngagementsProjet = {
  sansCaisseCdf: number;
  sansCaisseUsd: number;
  creanceOuverteCdf: number;
  creanceOuverteUsd: number;
};

export type EngagementRefuseDetail = {
  code: "ENGAGEMENT_SANS_AUTORISATION" | "ENGAGEMENT_AU_DELA_PLAFOND";
  axeProjetId: string;
  devise: DeviseCode;
  plafond: number;
  dejaEngage: number;
  piece: number;
  manque: number;
};

export function sourceEngagementDemande(
  valeur: string | null | undefined
): SourceEngagement | null {
  const s = String(valeur || "").trim();
  if (s === "facture_bailleur") return "facture_bailleur";
  if (s === "somme_decidee") return "somme_decidee";
  return null;
}

export function piecePorteTresorerieEngagement(
  mouvements: MouvementFondsPiece[]
): boolean {
  return mouvements.some(
    (m) =>
      Number(m.classe) === 5 &&
      (Math.abs(roundMoney(m.debit)) > 0.009 ||
        Math.abs(roundMoney(m.credit)) > 0.009)
  );
}

/** Charge ou immobilisation constatée sans sortie de trésorerie. */
export function montantConstatationAvantFonds(
  mouvements: MouvementFondsPiece[]
): { cdf: number; usd: number } {
  if (piecePorteTresorerieEngagement(mouvements)) return { cdf: 0, usd: 0 };
  let cdf = 0;
  let usd = 0;
  for (const m of mouvements) {
    if (!isCompteFondsUtilises(Number(m.classe))) continue;
    const net = roundMoney(Number(m.debit || 0) - Number(m.credit || 0));
    if (!(net > 0.009)) continue;
    if (normalizeDevise(m.devise) === "USD") usd = roundMoney(usd + net);
    else cdf = roundMoney(cdf + net);
  }
  return { cdf, usd };
}

export function pieceEstFactureBailleurAvantFonds(
  mouvements: MouvementFondsPiece[]
): boolean {
  if (piecePorteTresorerieEngagement(mouvements)) return false;
  return mouvements.some(
    (m) =>
      isCompteCreanceAvantFonds(m.numero) && roundMoney(m.debit) > 0.009
  );
}

function disponible(
  soldes: SoldesFondsProjet | undefined,
  devise: DeviseCode
): number {
  if (devise === "USD") return roundMoney(Number(soldes?.natif?.disponibleUsd || 0));
  return roundMoney(Number(soldes?.natif?.disponibleCdf || 0));
}

function recus(soldes: SoldesFondsProjet | undefined, devise: DeviseCode): number {
  if (devise === "USD") return roundMoney(Math.max(0, Number(soldes?.natif?.recusUsd || 0)));
  return roundMoney(Math.max(0, Number(soldes?.natif?.recusCdf || 0)));
}

function plafondDe(
  plafond: PlafondEngagement | undefined,
  devise: DeviseCode
): number {
  if (devise === "USD") return roundMoney(Math.max(0, Number(plafond?.autoriseUsd || 0)));
  return roundMoney(Math.max(0, Number(plafond?.autoriseCdf || 0)));
}

function sansCaisseDe(
  engagements: EngagementsProjet | undefined,
  devise: DeviseCode
): number {
  if (devise === "USD") return roundMoney(Number(engagements?.sansCaisseUsd || 0));
  return roundMoney(Number(engagements?.sansCaisseCdf || 0));
}

export function messageEngagementRefuse(d: EngagementRefuseDetail): string {
  if (d.code === "ENGAGEMENT_SANS_AUTORISATION") {
    return (
      `Constatation avant fonds refusée : aucun plafond d’engagement n’est autorisé ` +
      `pour ce projet en ${d.devise}. L’ordonnateur ou le validateur doit d’abord autoriser une somme.`
    );
  }
  return (
    `Constatation avant fonds refusée : plafond ${d.plafond.toFixed(2)} ${d.devise}, ` +
    `déjà engagé ${d.dejaEngage.toFixed(2)} ${d.devise}, ` +
    `cette pièce ${d.piece.toFixed(2)} ${d.devise} ` +
    `(manque ${d.manque.toFixed(2)} ${d.devise}).`
  );
}

/**
 * Refuse une constatation sans caisse que ni les fonds reçus ni le plafond
 * autorisé ne couvrent. Le plafond ne sert pas au paiement.
 */
export function controlerEngagementAvantFonds(opts: {
  axeProjetId: string;
  piece: { cdf: number; usd: number };
  soldes?: SoldesFondsProjet;
  plafond?: PlafondEngagement;
  engagements?: EngagementsProjet;
}): { ok: true } | { ok: false; detail: EngagementRefuseDetail } {
  const devises: DeviseCode[] = ["USD", "CDF"];
  for (const devise of devises) {
    const piece = devise === "USD" ? opts.piece.usd : opts.piece.cdf;
    if (!(piece > 0.009)) continue;
    const dispo = disponible(opts.soldes, devise);
    if (dispo + 0.009 >= piece) continue;
    const besoin = roundMoney(piece - Math.max(0, dispo));
    const autorise = plafondDe(opts.plafond, devise);
    const dejaSansCaisse = sansCaisseDe(opts.engagements, devise);
    const dejaSurPlafond = roundMoney(
      Math.max(0, dejaSansCaisse - recus(opts.soldes, devise))
    );
    const reste = roundMoney(autorise - dejaSurPlafond);
    if (!(autorise > 0.009)) {
      return {
        ok: false,
        detail: {
          code: "ENGAGEMENT_SANS_AUTORISATION",
          axeProjetId: opts.axeProjetId,
          devise,
          plafond: 0,
          dejaEngage: dejaSurPlafond,
          piece: besoin,
          manque: besoin,
        },
      };
    }
    if (besoin <= reste + 0.009) continue;
    return {
      ok: false,
      detail: {
        code: "ENGAGEMENT_AU_DELA_PLAFOND",
        axeProjetId: opts.axeProjetId,
        devise,
        plafond: autorise,
        dejaEngage: dejaSurPlafond,
        piece: besoin,
        manque: roundMoney(besoin - Math.max(0, reste)),
      },
    };
  }
  return { ok: true };
}

export function refusAutorisationEngagement(opts: {
  source: SourceEngagement | null;
  montant: number;
  devise: string;
  creanceOuverte: number;
}): string | null {
  if (!opts.source) {
    return "Indiquer si le plafond repose sur une facture bailleur impayée ou sur une somme décidée.";
  }
  const montant = roundMoney(opts.montant);
  if (!(montant > 0.009)) return "Le plafond d’engagement doit être supérieur à zéro.";
  const devise = normalizeDevise(opts.devise);
  if (opts.source === "facture_bailleur") {
    const ouverte = roundMoney(opts.creanceOuverte);
    if (!(ouverte > 0.009)) {
      return `Aucune facture bailleur impayée en ${devise} pour ce projet.`;
    }
    if (montant > ouverte + 0.009) {
      return (
        `Le plafond ${montant.toFixed(2)} ${devise} dépasse la facture bailleur encore impayée ` +
        `${ouverte.toFixed(2)} ${devise}.`
      );
    }
  }
  switch (opts.source) {
    case "facture_bailleur":
    case "somme_decidee":
      return null;
    default: {
      const _jamais: never = opts.source;
      return _jamais;
    }
  }
}
