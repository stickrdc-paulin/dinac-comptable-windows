import {
  isChargeFonctionnementEmploi,
  isPrefixeRessourceEmploisRessources,
  natureRessourceApp21,
} from "./sycebnl-projet";
import {
  calculerRetraitementsApp21,
  hausseDettesCrediteures,
  prefixeEngagementPourBudget,
  type RetraitementLigne,
} from "./sycebnl-retraitements";
import { roundMoney } from "./currency";
import {
  calculerSoldeOperationsExploitation,
  estSubventionLegacyHorsSolde,
  expliquerSoldeExploitation,
  type DetailSoldeExploitation,
} from "./etats-detail";
import {
  mouvementsNatifPivot,
  periodeEtats,
  soldesTresoNatifAvant,
  type PeriodeEtats,
} from "./etats-source";
import { query } from "./db";
import { isCompteFondsRecus, mouvementsQuotePartFonds } from "./projet-fonds";
import {
  mouvementRetenuPourLigneBudget,
  typeLigneEnregistre,
} from "./budget-saisie-regles";
import {
  idsProjetsRestriction,
  projetAutorise,
  sqlLigneProjetAutorise,
} from "./droits-projets";

export type PeriodeOpts = PeriodeEtats;

export type LigneMontant = {
  numero: string;
  libelle: string;
  /** CDF natif (colonne principale). */
  montant: number;
  montantCdf: number;
  montantUsd: number;
  nature?: string;
  code?: string;
};

/** Amortissements / dépréciations (charges) — exclus du compte d’exploitation. */
export function isChargeAmortOuDeprec(numero: string, libelle?: string) {
  const n = String(numero || "");
  if (/^68/.test(n) || /^69/.test(n)) return true;
  const lab = String(libelle || "").toLowerCase();
  return (
    lab.includes("amortissement") ||
    lab.includes("dépréciation") ||
    lab.includes("depreciation") ||
    lab.includes("provision pour dépréciation")
  );
}

function ligneMontant(
  numero: string,
  libelle: string,
  cdf: number,
  usd: number,
  extra?: { nature?: string; code?: string }
): LigneMontant {
  const montantCdf = roundMoney(cdf);
  const montantUsd = roundMoney(usd);
  return {
    numero,
    libelle,
    montant: montantCdf,
    montantCdf,
    montantUsd,
    ...extra,
  };
}

function nonzero(l: LigneMontant) {
  return Math.abs(l.montantCdf) >= 0.005 || Math.abs(l.montantUsd) >= 0.005;
}

async function retraitementsDeuxDevises(opts: PeriodeOpts) {
  const [cdf, usd] = await Promise.all([
    calculerRetraitementsApp21({ ...opts, devise: "CDF" }),
    calculerRetraitementsApp21({ ...opts, devise: "USD" }),
  ]);
  return { cdf, usd };
}

/**
 * Tableau emplois–ressources — App. 21 + fonds reçus 101/165.
 * Montants natifs USD | CDF (pas de contrevaleur).
 */
export async function getEmploisRessources(opts: PeriodeOpts) {
  const p = periodeEtats(opts);
  const [resBrut, retraitements, treso, quotePart] = await Promise.all([
    mouvementsNatifPivot({
      ...p,
      classes: [1, 2, 4, 5, 6, 7],
    }),
    retraitementsDeuxDevises(p),
    getRecoTresorerie(p),
    mouvementsQuotePartFonds(p),
  ]);
  const res = resBrut.map((r) => ({ ...r }));
  for (const q of quotePart) {
    const row = res.find((r) => r.numero === q.numero);
    if (!row || !isCompteFondsRecus(q.numero)) continue;
    if (String(q.devise || "CDF").toUpperCase() === "USD") {
      row.debitUsd = roundMoney(row.debitUsd - q.total_debit);
      row.creditUsd = roundMoney(row.creditUsd - q.total_credit);
    } else {
      row.debitCdf = roundMoney(row.debitCdf - q.total_debit);
      row.creditCdf = roundMoney(row.creditCdf - q.total_credit);
    }
  }
  const lignesEmplois: LigneMontant[] = [];
  const lignesRessources: LigneMontant[] = [];
  const lignesExclues: LigneMontant[] = [];

  let brutImmoCdf = 0;
  let brutImmoUsd = 0;
  let brutAchatsCdf = 0;
  let brutAchatsUsd = 0;
  let brutTransportsCdf = 0;
  let brutTransportsUsd = 0;
  let brutServicesCdf = 0;
  let brutServicesUsd = 0;
  let brutImpotsCdf = 0;
  let brutImpotsUsd = 0;
  let brutAutresCdf = 0;
  let brutAutresUsd = 0;
  let brutPersonnelCdf = 0;
  let brutPersonnelUsd = 0;
  let brutFinancierCdf = 0;
  let brutFinancierUsd = 0;

  for (const r of res) {
    const dC = r.debitCdf;
    const cC = r.creditCdf;
    const dU = r.debitUsd;
    const cU = r.creditUsd;
    const num = String(r.numero || "");

    if (isPrefixeRessourceEmploisRessources(num) || /^(701|751)/.test(num)) {
      const mC = roundMoney(cC - dC);
      const mU = roundMoney(cU - dU);
      if (!mC && !mU) continue;
      if (/^702/.test(num)) continue;
      lignesRessources.push(
        ligneMontant(r.numero, r.libelle, mC, mU, {
          nature: natureRessourceApp21(num),
          code: /^(101|165)/.test(num)
            ? "FD"
            : /^(161|162|462)/.test(num)
              ? "FA/FB"
              : /^(163|463)/.test(num)
                ? "FC"
                : "FD",
        })
      );
      continue;
    }

    if (r.classe === 2) {
      if (/^276/.test(num)) {
        const row = ligneMontant(
          r.numero,
          `${r.libelle} (exclu note 3 — intérêts courus)`,
          dC - cC,
          dU - cU,
          { nature: "exclu", code: "FL" }
        );
        if (nonzero(row)) lignesExclues.push(row);
        continue;
      }
      const mC = roundMoney(dC - cC);
      const mU = roundMoney(dU - cU);
      if (!mC && !mU) continue;
      brutImmoCdf = roundMoney(brutImmoCdf + mC);
      brutImmoUsd = roundMoney(brutImmoUsd + mU);
      lignesEmplois.push(
        ligneMontant(r.numero, r.libelle, mC, mU, {
          nature: "acquisition immobilisation",
          code: /^21/.test(num)
            ? "FE"
            : /^22/.test(num)
              ? "FF"
              : /^23/.test(num)
                ? "FG/FH"
                : /^24/.test(num)
                  ? "FI/FJ"
                  : /^25/.test(num)
                    ? "FK"
                    : /^2[67]/.test(num)
                      ? "FL"
                      : "immo",
        })
      );
      continue;
    }

    if (r.classe === 6 && isChargeFonctionnementEmploi(num)) {
      if (/^603/.test(num)) {
        const row = ligneMontant(
          r.numero,
          `${r.libelle} (exclu note 4 — variation stocks)`,
          dC - cC,
          dU - cU,
          { nature: "exclu", code: "FM" }
        );
        if (nonzero(row)) lignesExclues.push(row);
        continue;
      }
      if (/^49/.test(num)) {
        const row = ligneMontant(
          r.numero,
          `${r.libelle} (exclu notes 6/8 — provisions CT)`,
          dC - cC,
          dU - cU,
          { nature: "exclu", code: "FQ" }
        );
        if (nonzero(row)) lignesExclues.push(row);
        continue;
      }
      const mC = roundMoney(dC - cC);
      const mU = roundMoney(dU - cU);
      if (!mC && !mU) continue;
      const code = /^60/.test(num)
        ? "FM"
        : /^61/.test(num)
          ? "FN"
          : /^6[23]/.test(num)
            ? "FO"
            : /^64/.test(num)
              ? "FP"
              : /^65/.test(num)
                ? "FQ"
                : /^66/.test(num)
                  ? "FR"
                  : /^67/.test(num)
                    ? "FS"
                    : "charge";
      if (code === "FM") {
        brutAchatsCdf = roundMoney(brutAchatsCdf + mC);
        brutAchatsUsd = roundMoney(brutAchatsUsd + mU);
      } else if (code === "FN") {
        brutTransportsCdf = roundMoney(brutTransportsCdf + mC);
        brutTransportsUsd = roundMoney(brutTransportsUsd + mU);
      } else if (code === "FO") {
        brutServicesCdf = roundMoney(brutServicesCdf + mC);
        brutServicesUsd = roundMoney(brutServicesUsd + mU);
      } else if (code === "FP") {
        brutImpotsCdf = roundMoney(brutImpotsCdf + mC);
        brutImpotsUsd = roundMoney(brutImpotsUsd + mU);
      } else if (code === "FQ") {
        brutAutresCdf = roundMoney(brutAutresCdf + mC);
        brutAutresUsd = roundMoney(brutAutresUsd + mU);
      } else if (code === "FR") {
        brutPersonnelCdf = roundMoney(brutPersonnelCdf + mC);
        brutPersonnelUsd = roundMoney(brutPersonnelUsd + mU);
      } else if (code === "FS") {
        brutFinancierCdf = roundMoney(brutFinancierCdf + mC);
        brutFinancierUsd = roundMoney(brutFinancierUsd + mU);
      }
      lignesEmplois.push(
        ligneMontant(r.numero, r.libelle, mC, mU, {
          nature: "charge de fonctionnement",
          code,
        })
      );
    }
  }

  const scaleBy = (
    match: (l: LigneMontant) => boolean,
    brut: number,
    net: number,
    nature: string,
    devise: "cdf" | "usd"
  ) => {
    if (!brut || Math.abs(brut - net) < 0.005) return;
    const ratio = net / brut;
    for (const l of lignesEmplois) {
      if (!match(l)) continue;
      if (devise === "cdf") {
        l.montantCdf = roundMoney(l.montantCdf * ratio);
        l.montant = l.montantCdf;
      } else {
        l.montantUsd = roundMoney(l.montantUsd * ratio);
      }
      l.nature = nature;
    }
  };

  const acqCdf = roundMoney(
    Math.max(0, brutImmoCdf - retraitements.cdf.ajustementImmo)
  );
  const acqUsd = roundMoney(
    Math.max(0, brutImmoUsd - retraitements.usd.ajustementImmo)
  );
  const achatsCdf = roundMoney(
    Math.max(0, brutAchatsCdf - retraitements.cdf.ajustementAchats)
  );
  const achatsUsd = roundMoney(
    Math.max(0, brutAchatsUsd - retraitements.usd.ajustementAchats)
  );
  const impotsCdf = roundMoney(
    Math.max(0, brutImpotsCdf - retraitements.cdf.ajustementImpots)
  );
  const impotsUsd = roundMoney(
    Math.max(0, brutImpotsUsd - retraitements.usd.ajustementImpots)
  );
  const autresCdf = roundMoney(
    Math.max(0, brutAutresCdf - retraitements.cdf.ajustementAutresCharges)
  );
  const autresUsd = roundMoney(
    Math.max(0, brutAutresUsd - retraitements.usd.ajustementAutresCharges)
  );
  const personnelCdf = roundMoney(
    Math.max(0, brutPersonnelCdf - retraitements.cdf.ajustementPersonnel)
  );
  const personnelUsd = roundMoney(
    Math.max(0, brutPersonnelUsd - retraitements.usd.ajustementPersonnel)
  );
  const financierCdf = roundMoney(
    Math.max(0, brutFinancierCdf - retraitements.cdf.ajustementFinancier)
  );
  const financierUsd = roundMoney(
    Math.max(0, brutFinancierUsd - retraitements.usd.ajustementFinancier)
  );

  scaleBy(
    (l) => !!l.nature?.startsWith("acquisition"),
    brutImmoCdf,
    acqCdf,
    "acquisition immobilisation (caisse, notes 2–3)",
    "cdf"
  );
  scaleBy(
    (l) => !!l.nature?.startsWith("acquisition"),
    brutImmoUsd,
    acqUsd,
    "acquisition immobilisation (caisse, notes 2–3)",
    "usd"
  );
  scaleBy((l) => l.code === "FM", brutAchatsCdf, achatsCdf, "charge de fonctionnement (caisse, note 4)", "cdf");
  scaleBy((l) => l.code === "FM", brutAchatsUsd, achatsUsd, "charge de fonctionnement (caisse, note 4)", "usd");
  scaleBy((l) => l.code === "FP", brutImpotsCdf, impotsCdf, "charge de fonctionnement (caisse, note 5)", "cdf");
  scaleBy((l) => l.code === "FP", brutImpotsUsd, impotsUsd, "charge de fonctionnement (caisse, note 5)", "usd");
  scaleBy((l) => l.code === "FQ", brutAutresCdf, autresCdf, "charge de fonctionnement (caisse, note 6)", "cdf");
  scaleBy((l) => l.code === "FQ", brutAutresUsd, autresUsd, "charge de fonctionnement (caisse, note 6)", "usd");
  scaleBy((l) => l.code === "FR", brutPersonnelCdf, personnelCdf, "charge de fonctionnement (caisse, note 7)", "cdf");
  scaleBy((l) => l.code === "FR", brutPersonnelUsd, personnelUsd, "charge de fonctionnement (caisse, note 7)", "usd");
  scaleBy((l) => l.code === "FS", brutFinancierCdf, financierCdf, "charge de fonctionnement (caisse, note 8)", "cdf");
  scaleBy((l) => l.code === "FS", brutFinancierUsd, financierUsd, "charge de fonctionnement (caisse, note 8)", "usd");

  const depensesCdf = roundMoney(
    achatsCdf +
      brutTransportsCdf +
      brutServicesCdf +
      impotsCdf +
      autresCdf +
      personnelCdf +
      financierCdf
  );
  const depensesUsd = roundMoney(
    achatsUsd +
      brutTransportsUsd +
      brutServicesUsd +
      impotsUsd +
      autresUsd +
      personnelUsd +
      financierUsd
  );
  const emploisCdf = roundMoney(depensesCdf + acqCdf);
  const emploisUsd = roundMoney(depensesUsd + acqUsd);
  const ressourcesCdf = roundMoney(
    lignesRessources.reduce((s, l) => s + l.montantCdf, 0)
  );
  const ressourcesUsd = roundMoney(
    lignesRessources.reduce((s, l) => s + l.montantUsd, 0)
  );
  const fondsBailleursCdf = roundMoney(
    lignesRessources
      .filter((l) => (l.code || "").startsWith("FA") || l.code === "FA/FB")
      .reduce((s, l) => s + l.montantCdf, 0)
  );
  const fondsBailleursUsd = roundMoney(
    lignesRessources
      .filter((l) => (l.code || "").startsWith("FA") || l.code === "FA/FB")
      .reduce((s, l) => s + l.montantUsd, 0)
  );
  const autresFinancementsCdf = roundMoney(
    lignesRessources
      .filter((l) => l.code === "FC" || l.code === "FD")
      .reduce((s, l) => s + l.montantCdf, 0)
  );
  const autresFinancementsUsd = roundMoney(
    lignesRessources
      .filter((l) => l.code === "FC" || l.code === "FD")
      .reduce((s, l) => s + l.montantUsd, 0)
  );

  const soldeCdf = roundMoney(ressourcesCdf - emploisCdf);
  const soldeUsd = roundMoney(ressourcesUsd - emploisUsd);
  const fondsDisponibleDebutCdf = treso.totalOuvertureCdf;
  const fondsDisponibleDebutUsd = treso.totalOuvertureUsd;
  const fondsDisponibleFinCdf = treso.totalClotureCdf;
  const fondsDisponibleFinUsd = treso.totalClotureUsd;
  const montantNetEncaisseCdf = roundMoney(soldeCdf + fondsDisponibleDebutCdf);
  const montantNetEncaisseUsd = roundMoney(soldeUsd + fondsDisponibleDebutUsd);

  const lignesRetrait: RetraitementLigne[] = [
    ...retraitements.cdf.lignes.map((l) => ({
      ...l,
      libelle: `${l.libelle} (CDF)`,
    })),
    ...retraitements.usd.lignes.map((l) => ({
      ...l,
      libelle: `${l.libelle} (USD)`,
    })),
  ];

  return {
    titre: "Tableau emplois–ressources",
    norme:
      "OHADA SYCEBNL — App. 21 (ressources 101/161/162/165/462… ; emplois cl.2+cl.6 + notes 2–8 ; FU–GZ). Montants natifs USD | CDF.",
    emplois: emploisCdf,
    ressources: ressourcesCdf,
    solde: soldeCdf,
    depenses: depensesCdf,
    acquisitions: acqCdf,
    fondsBailleurs: fondsBailleursCdf,
    fondsBailleursUsd,
    autresFinancements: autresFinancementsCdf,
    autresFinancementsUsd,
    emploisCdf,
    emploisUsd,
    ressourcesCdf,
    ressourcesUsd,
    soldeCdf,
    soldeUsd,
    depensesCdf,
    depensesUsd,
    acquisitionsCdf: acqCdf,
    acquisitionsUsd: acqUsd,
    lignesEmplois,
    lignesRessources,
    lignesExclues,
    retraitements: lignesRetrait,
    totalRessources: ressourcesCdf,
    totalEmplois: emploisCdf,
    excedentDeficit: soldeCdf,
    totalRessourcesCdf: ressourcesCdf,
    totalRessourcesUsd: ressourcesUsd,
    totalEmploisCdf: emploisCdf,
    totalEmploisUsd: emploisUsd,
    excedentDeficitCdf: soldeCdf,
    excedentDeficitUsd: soldeUsd,
    fondsDisponibleDebut: fondsDisponibleDebutCdf,
    fondsDisponibleDebutCdf,
    fondsDisponibleDebutUsd,
    montantNetEncaisse: montantNetEncaisseCdf,
    montantNetEncaisseCdf,
    montantNetEncaisseUsd,
    fondsDisponibleFin: fondsDisponibleFinCdf,
    fondsDisponibleFinCdf,
    fondsDisponibleFinUsd,
    controleEquilibre:
      Math.abs(montantNetEncaisseCdf - fondsDisponibleFinCdf) < 0.005 &&
      Math.abs(montantNetEncaisseUsd - fondsDisponibleFinUsd) < 0.005,
    notes:
      "Colonnes USD et CDF = soldes natifs (pas de contrevaleur). 101 et 165 inclus comme fonds reçus projet. 702 hors ressources. La quote-part 702 ne diminue pas les fonds reçus. Trésorerie début/fin = cl.5 native.",
  };
}

export type { DetailSoldeExploitation };
export { expliquerSoldeExploitation };

/**
 * Compte d’exploitation : charges hors amortissements / dépréciations,
 * ressources d’opérations = quote-part 702 et autres produits, hors
 * subventions legacy 701/751 (fonds reçus, pas une seconde ressource).
 * Soldes natifs USD | CDF.
 */
export async function getCompteExploitation(opts: PeriodeOpts) {
  const res = await mouvementsNatifPivot({ ...periodeEtats(opts), classes: [6, 7] });
  const lignesCharges: LigneMontant[] = [];
  const lignesChargesExclues: LigneMontant[] = [];
  const lignesRessources: LigneMontant[] = [];
  const lignesRessourcesHorsSolde: LigneMontant[] = [];

  for (const r of res) {
    if (r.classe === 6) {
      const row = ligneMontant(
        r.numero,
        r.libelle,
        r.debitCdf - r.creditCdf,
        r.debitUsd - r.creditUsd
      );
      if (!nonzero(row)) continue;
      if (isChargeAmortOuDeprec(r.numero, r.libelle)) {
        lignesChargesExclues.push(row);
      } else {
        lignesCharges.push(row);
      }
    } else if (r.classe === 7) {
      const row = ligneMontant(
        r.numero,
        r.libelle,
        r.creditCdf - r.debitCdf,
        r.creditUsd - r.debitUsd
      );
      if (!nonzero(row)) continue;
      if (estSubventionLegacyHorsSolde(r.numero)) {
        lignesRessourcesHorsSolde.push(row);
      } else {
        lignesRessources.push(row);
      }
    }
  }

  const totalChargesCdf = roundMoney(
    lignesCharges.reduce((s, l) => s + l.montantCdf, 0)
  );
  const totalChargesUsd = roundMoney(
    lignesCharges.reduce((s, l) => s + l.montantUsd, 0)
  );
  const totalRessourcesCdf = roundMoney(
    lignesRessources.reduce((s, l) => s + l.montantCdf, 0)
  );
  const totalRessourcesUsd = roundMoney(
    lignesRessources.reduce((s, l) => s + l.montantUsd, 0)
  );
  const totalRessourcesHorsSoldeCdf = roundMoney(
    lignesRessourcesHorsSolde.reduce((s, l) => s + l.montantCdf, 0)
  );
  const totalRessourcesHorsSoldeUsd = roundMoney(
    lignesRessourcesHorsSolde.reduce((s, l) => s + l.montantUsd, 0)
  );
  const operations = calculerSoldeOperationsExploitation({
    charges: lignesCharges,
    ressources: [...lignesRessources, ...lignesRessourcesHorsSolde],
  });
  const soldeCdf = operations.soldeCdf;
  const soldeUsd = operations.soldeUsd;
  const equilibre = operations.equilibre;
  const detail = expliquerSoldeExploitation({
    soldeCdf,
    soldeUsd,
    charges: lignesCharges,
    ressources: lignesRessources,
  });

  return {
    titre: "Compte d’exploitation",
    norme:
      "OHADA SYCEBNL — hors amort./dépréc. ; neutralité via 462 → 702 (App. 8). Les subventions legacy 701/751 restent visibles hors solde : ce sont des fonds reçus, pas une seconde ressource à ajouter à la quote-part 702. Les gains et pertes de change 77/67 restent visibles, hors solde des opérations. Montants natifs USD | CDF.",
    totalCharges: totalChargesCdf,
    totalRessources: totalRessourcesCdf,
    soldeOperations: soldeCdf,
    totalChargesCdf,
    totalChargesUsd,
    totalRessourcesCdf,
    totalRessourcesUsd,
    totalRessourcesHorsSoldeCdf,
    totalRessourcesHorsSoldeUsd,
    soldeOperationsCdf: soldeCdf,
    soldeOperationsUsd: soldeUsd,
    equilibre,
    lignesCharges,
    lignesRessources,
    lignesRessourcesHorsSolde,
    lignesChargesExclues,
    totalChargesExclues: roundMoney(
      lignesChargesExclues.reduce((s, l) => s + l.montantCdf, 0)
    ),
    totalChargesExcluesCdf: roundMoney(
      lignesChargesExclues.reduce((s, l) => s + l.montantCdf, 0)
    ),
    totalChargesExcluesUsd: roundMoney(
      lignesChargesExclues.reduce((s, l) => s + l.montantUsd, 0)
    ),
    detailSolde: detail,
  };
}

export type CompteTresoLigne = {
  numero: string;
  libelle: string;
  famille: "banque" | "caisse" | "mobile" | "autre";
  ouverture: number;
  debits: number;
  credits: number;
  cloture: number;
  ouvertureCdf: number;
  ouvertureUsd: number;
  debitsCdf: number;
  debitsUsd: number;
  creditsCdf: number;
  creditsUsd: number;
  clotureCdf: number;
  clotureUsd: number;
};

function familleTreso(
  numero: string,
  libelle?: string
): CompteTresoLigne["famille"] {
  const n = String(numero || "");
  const lib = String(libelle || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
  if (/caisse/.test(lib)) return "caisse";
  if (/mobile|money|electronique/.test(lib)) return "mobile";
  if (/^55/.test(n)) return "mobile";
  if (/^57/.test(n)) return "caisse";
  if (/^52/.test(n) || /^53/.test(n) || /^54/.test(n)) return "banque";
  if (/banque/.test(lib)) return "banque";
  return "autre";
}

/**
 * Réconciliation de trésorerie : ouverture, mouvements, clôture natifs CDF | USD.
 */
export async function getRecoTresorerie(opts: PeriodeOpts) {
  const p = periodeEtats(opts);
  const [ouvRes, mvt] = await Promise.all([
    soldesTresoNatifAvant({
      avant: p.dateDebut || null,
      exerciceId: p.exerciceId,
      axeProjetId: p.axeProjetId,
      axeFondsId: p.axeFondsId,
      axeBailleurId: p.axeBailleurId,
    }),
    mouvementsNatifPivot({ ...p, classes: [5] }),
  ]);

  type Acc = {
    libelle: string;
    ouvCdf: number;
    ouvUsd: number;
    dCdf: number;
    dUsd: number;
    cCdf: number;
    cUsd: number;
  };
  const acc = new Map<string, Acc>();
  const ensure = (numero: string, libelle: string) => {
    let a = acc.get(numero);
    if (!a) {
      a = {
        libelle,
        ouvCdf: 0,
        ouvUsd: 0,
        dCdf: 0,
        dUsd: 0,
        cCdf: 0,
        cUsd: 0,
      };
      acc.set(numero, a);
    }
    return a;
  };

  for (const r of ouvRes.rows) {
    const a = ensure(r.numero, r.libelle);
    const solde = roundMoney(Number(r.solde));
    if (String(r.devise).toUpperCase() === "USD") a.ouvUsd = roundMoney(a.ouvUsd + solde);
    else a.ouvCdf = roundMoney(a.ouvCdf + solde);
  }
  for (const r of mvt) {
    const a = ensure(r.numero, r.libelle);
    a.dCdf = r.debitCdf;
    a.dUsd = r.debitUsd;
    a.cCdf = r.creditCdf;
    a.cUsd = r.creditUsd;
  }

  const comptes5 = await query<{ numero: string; libelle: string }>(
    `SELECT numero, libelle FROM comptes WHERE actif = TRUE AND classe = 5 ORDER BY numero`
  );
  for (const c of comptes5.rows) ensure(c.numero, c.libelle);

  const lignes: CompteTresoLigne[] = [];
  for (const numero of [...acc.keys()].sort()) {
    const a = acc.get(numero)!;
    const clotureCdf = roundMoney(a.ouvCdf + a.dCdf - a.cCdf);
    const clotureUsd = roundMoney(a.ouvUsd + a.dUsd - a.cUsd);
    if (
      !a.ouvCdf &&
      !a.ouvUsd &&
      !a.dCdf &&
      !a.dUsd &&
      !a.cCdf &&
      !a.cUsd
    ) {
      continue;
    }
    lignes.push({
      numero,
      libelle: a.libelle,
      famille: familleTreso(numero, a.libelle),
      ouverture: a.ouvCdf,
      debits: a.dCdf,
      credits: a.cCdf,
      cloture: clotureCdf,
      ouvertureCdf: a.ouvCdf,
      ouvertureUsd: a.ouvUsd,
      debitsCdf: a.dCdf,
      debitsUsd: a.dUsd,
      creditsCdf: a.cCdf,
      creditsUsd: a.cUsd,
      clotureCdf,
      clotureUsd,
    });
  }

  const sum = (fn: (l: CompteTresoLigne) => number) =>
    roundMoney(lignes.reduce((s, l) => s + fn(l), 0));

  const parFamille = (fam: CompteTresoLigne["famille"]) => {
    const ls = lignes.filter((l) => l.famille === fam);
    return {
      ouverture: roundMoney(ls.reduce((s, l) => s + l.ouvertureCdf, 0)),
      debits: roundMoney(ls.reduce((s, l) => s + l.debitsCdf, 0)),
      credits: roundMoney(ls.reduce((s, l) => s + l.creditsCdf, 0)),
      cloture: roundMoney(ls.reduce((s, l) => s + l.clotureCdf, 0)),
      ouvertureCdf: roundMoney(ls.reduce((s, l) => s + l.ouvertureCdf, 0)),
      ouvertureUsd: roundMoney(ls.reduce((s, l) => s + l.ouvertureUsd, 0)),
      debitsCdf: roundMoney(ls.reduce((s, l) => s + l.debitsCdf, 0)),
      debitsUsd: roundMoney(ls.reduce((s, l) => s + l.debitsUsd, 0)),
      creditsCdf: roundMoney(ls.reduce((s, l) => s + l.creditsCdf, 0)),
      creditsUsd: roundMoney(ls.reduce((s, l) => s + l.creditsUsd, 0)),
      clotureCdf: roundMoney(ls.reduce((s, l) => s + l.clotureCdf, 0)),
      clotureUsd: roundMoney(ls.reduce((s, l) => s + l.clotureUsd, 0)),
    };
  };

  const totalOuvertureCdf = sum((l) => l.ouvertureCdf);
  const totalOuvertureUsd = sum((l) => l.ouvertureUsd);
  const totalDebitsCdf = sum((l) => l.debitsCdf);
  const totalDebitsUsd = sum((l) => l.debitsUsd);
  const totalCreditsCdf = sum((l) => l.creditsCdf);
  const totalCreditsUsd = sum((l) => l.creditsUsd);
  const totalClotureCdf = sum((l) => l.clotureCdf);
  const totalClotureUsd = sum((l) => l.clotureUsd);
  const controleCdf = roundMoney(
    totalOuvertureCdf + totalDebitsCdf - totalCreditsCdf
  );
  const controleUsd = roundMoney(
    totalOuvertureUsd + totalDebitsUsd - totalCreditsUsd
  );

  return {
    titre: "Tableau de réconciliation de trésorerie",
    norme: "OHADA SYCEBNL — disponibilités (classe 5), soldes natifs USD | CDF",
    lignes,
    totalOuverture: totalOuvertureCdf,
    totalDebits: totalDebitsCdf,
    totalCredits: totalCreditsCdf,
    totalCloture: totalClotureCdf,
    totalOuvertureCdf,
    totalOuvertureUsd,
    totalDebitsCdf,
    totalDebitsUsd,
    totalCreditsCdf,
    totalCreditsUsd,
    totalClotureCdf,
    totalClotureUsd,
    equilibreMouvements:
      Math.abs(controleCdf - totalClotureCdf) < 0.005 &&
      Math.abs(controleUsd - totalClotureUsd) < 0.005,
    banques: parFamille("banque"),
    caisse: parFamille("caisse"),
    mobile: parFamille("mobile"),
    autre: parFamille("autre"),
  };
}

export type BudgetExecLigne = {
  id: string;
  code: string;
  libelle: string;
  compte_prefixe: string;
  axe_projet_id: string | null;
  axe_code: string | null;
  previsionnel: number;
  previsionnelUsd: number;
  type_ligne: "ressource" | "depense" | null;
  decaissement: number;
  engagement: number;
  engagementUsd: number;
  engagementCdf: number;
  realisation: number;
  disponible: number;
  disponibleUsd: number;
  tauxExecution: number | null;
  tauxExecutionUsd: number | null;
  realise: number;
  ecart: number;
  decaissementCdf: number;
  decaissementUsd: number;
  realisationCdf: number;
  realisationUsd: number;
};

/**
 * Exécution budgétaire — App. 22. Réalisé natif USD | CDF.
 * Le budget saisi porte un montant USD et un montant CDF, sans conversion.
 */
export async function getExecutionBudgetaire(opts: PeriodeOpts) {
  const p = periodeEtats(opts);
  const exerciceId = p.exerciceId || null;
  const applyDates = !p.exerciceId || p.strictDates === true;
  const projetsAutorises = await idsProjetsRestriction();
  const lignesBudget = await query<{
    id: string;
    code: string;
    libelle: string;
    compte_prefixe: string;
    montant_previsionnel: string;
    montant_previsionnel_usd: string;
    type_ligne: string | null;
    montant_engagement: string | null;
    montant_engagement_usd: string | null;
    axe_projet_id: string | null;
    axe_fonds_id: string | null;
    axe_bailleur_id: string | null;
    axe_code: string | null;
  }>(
    `SELECT b.id, b.code, b.libelle, b.compte_prefixe, b.montant_previsionnel::text,
            COALESCE(b.montant_previsionnel_usd, 0)::text AS montant_previsionnel_usd,
            b.type_ligne,
            COALESCE(b.montant_engagement, 0)::text AS montant_engagement,
            COALESCE(b.montant_engagement_usd, 0)::text AS montant_engagement_usd,
            b.axe_projet_id, b.axe_fonds_id, b.axe_bailleur_id,
            COALESCE(ap.code, af.code, ab.code) AS axe_code
     FROM budget_lignes b
     LEFT JOIN axes_analytiques ap ON ap.id = b.axe_projet_id
     LEFT JOIN axes_analytiques af ON af.id = b.axe_fonds_id
     LEFT JOIN axes_analytiques ab ON ab.id = b.axe_bailleur_id
     WHERE (
         b.actif = TRUE
         OR EXISTS (
           SELECT 1
           FROM lignes_ecriture lx
           WHERE lx.budget_ligne_id = b.id
         )
       )
       AND ($1::uuid IS NULL OR b.exercice_id = $1)
       AND ($2::uuid IS NULL OR b.axe_projet_id = $2)
       AND ($3::uuid IS NULL OR b.axe_fonds_id = $3)
       AND ($4::uuid IS NULL OR b.axe_bailleur_id = $4)
       AND ($5::uuid[] IS NULL OR b.axe_projet_id IS NULL OR b.axe_projet_id = ANY($5::uuid[]))
     ORDER BY COALESCE(ap.code, af.code, ab.code), b.code`,
    [
      exerciceId,
      p.axeProjetId || null,
      p.axeFondsId || null,
      p.axeBailleurId || null,
      projetsAutorises,
    ]
  );

  const mvt = await query<{
    numero: string;
    devise: string;
    debit: string;
    credit: string;
    axe_projet_id: string | null;
    axe_fonds_id: string | null;
    axe_bailleur_id: string | null;
    budget_ligne_id: string | null;
  }>(
    `SELECT c.numero,
            COALESCE(NULLIF(TRIM(l.devise), ''), COALESCE(NULLIF(TRIM(c.devise), ''), 'CDF'), 'CDF') AS devise,
            l.debit::text, l.credit::text,
            l.axe_projet_id, l.axe_fonds_id, l.axe_bailleur_id, l.budget_ligne_id
     FROM lignes_ecriture l
     JOIN ecritures e ON e.id = l.ecriture_id
     JOIN comptes c ON c.id = l.compte_id
     WHERE c.actif = TRUE
       AND c.classe = ANY(ARRAY[1, 2, 4, 6, 7])
       AND ($1::uuid IS NULL OR e.exercice_id = $1)
       AND (
         $2::boolean = FALSE
         OR (
           ($3::date IS NULL OR e.date_ecriture >= $3::date)
           AND ($4::date IS NULL OR e.date_ecriture <= $4::date)
         )
       )
       AND ($5::uuid IS NULL OR l.axe_projet_id = $5)
       AND ($6::uuid IS NULL OR l.axe_fonds_id = $6)
       AND ($7::uuid IS NULL OR l.axe_bailleur_id = $7)
       AND COALESCE(e.hors_budget, FALSE) = FALSE
       AND ${sqlLigneProjetAutorise("l", 8)}`,
    [
      p.exerciceId,
      applyDates,
      p.dateDebut,
      p.dateFin,
      p.axeProjetId,
      p.axeFondsId,
      p.axeBailleurId,
      projetsAutorises,
    ]
  );

  const brutPourLigne = (b: (typeof lignesBudget.rows)[0]) => {
    const pref = String(b.compte_prefixe || "").trim();
    let cdf = 0;
    let usd = 0;
    if (!pref) return { cdf, usd };
    for (const r of mvt.rows) {
      const ligneChoisie = r.budget_ligne_id;
      if (
        !mouvementRetenuPourLigneBudget({
          compteNumero: r.numero,
          prefixe: pref,
          budgetLigneIdMouvement: ligneChoisie,
          ligneId: b.id,
        })
      ) {
        continue;
      }
      if (ligneChoisie) {
        if (ligneChoisie !== b.id) continue;
      } else if (b.axe_projet_id) {
        if (r.axe_projet_id !== b.axe_projet_id) continue;
      } else if (b.axe_fonds_id) {
        if (r.axe_fonds_id !== b.axe_fonds_id) continue;
      } else if (b.axe_bailleur_id) {
        if (r.axe_bailleur_id !== b.axe_bailleur_id) continue;
      }
      const debit = Number(r.debit || 0);
      const credit = Number(r.credit || 0);
      const usdLigne = String(r.devise || "CDF").toUpperCase() === "USD";
      if (isPrefixeRessourceEmploisRessources(r.numero) || /^7/.test(r.numero)) {
        if (usdLigne) usd += credit - debit;
        else cdf += credit - debit;
      } else if (usdLigne) {
        usd += debit - credit;
      } else {
        cdf += debit - credit;
      }
    }
    return { cdf: roundMoney(cdf), usd: roundMoney(usd) };
  };

  const famillesEngagement = new Map<
    string,
    { cloture: number; clotureUsd: number; hausse: number; hausseUsd: number }
  >();
  const ensureFamille = async (
    key: string,
    prefixeLike: string[],
    axes: {
      axeProjetId: string | null;
      axeFondsId: string | null;
      axeBailleurId: string | null;
    }
  ) => {
    if (famillesEngagement.has(key)) return famillesEngagement.get(key)!;
    if (!prefixeLike.length) {
      const z = { cloture: 0, clotureUsd: 0, hausse: 0, hausseUsd: 0 };
      famillesEngagement.set(key, z);
      return z;
    }
    const exclure = prefixeLike.join("|") === "481" ? /^4813/ : undefined;
    const [h, hUsd] = await Promise.all([
      hausseDettesCrediteures({
        ...p,
        axeProjetId: axes.axeProjetId,
        axeFondsId: axes.axeFondsId,
        axeBailleurId: axes.axeBailleurId,
        prefixeLike,
        devise: "CDF",
        exclure,
      }),
      hausseDettesCrediteures({
        ...p,
        axeProjetId: axes.axeProjetId,
        axeFondsId: axes.axeFondsId,
        axeBailleurId: axes.axeBailleurId,
        prefixeLike,
        devise: "USD",
        exclure,
      }),
    ]);
    const val = {
      cloture: h.cloture,
      clotureUsd: hUsd.cloture,
      hausse: h.hausse,
      hausseUsd: hUsd.hausse,
    };
    famillesEngagement.set(key, val);
    return val;
  };

  const lignes: BudgetExecLigne[] = [];
  for (const b of lignesBudget.rows) {
    const previsionnel = roundMoney(Number(b.montant_previsionnel));
    const previsionnelUsd = roundMoney(Number(b.montant_previsionnel_usd || 0));
    const typeLigne = typeLigneEnregistre({
      type_ligne: b.type_ligne,
      compte_prefixe: b.compte_prefixe,
    });
    const brut = brutPourLigne(b);
    const engPrefixes = prefixeEngagementPourBudget(b.compte_prefixe);
    const famKey = [
      engPrefixes.join("|") || "none",
      b.axe_projet_id || "",
      b.axe_fonds_id || "",
      b.axe_bailleur_id || "",
    ].join(":");
    const fam = await ensureFamille(famKey, engPrefixes, {
      axeProjetId: b.axe_projet_id,
      axeFondsId: b.axe_fonds_id,
      axeBailleurId: b.axe_bailleur_id,
    });
    const manuel = roundMoney(Number(b.montant_engagement || 0));
    const manuelUsd = roundMoney(Number(b.montant_engagement_usd || 0));
    const engagement = roundMoney(Math.max(0, fam.cloture) + Math.max(0, manuel));
    const engagementUsd = roundMoney(
      Math.max(0, fam.clotureUsd) + Math.max(0, manuelUsd)
    );
    const isRessource =
      /^(101|161|162|163|164|165|462|463|464|701|702|707|75)/.test(
        String(b.compte_prefixe || "")
      );
    const decaissementCdf = isRessource
      ? Math.max(0, brut.cdf)
      : roundMoney(Math.max(0, brut.cdf - fam.hausse));
    const decaissementUsd = isRessource
      ? Math.max(0, brut.usd)
      : roundMoney(Math.max(0, brut.usd - fam.hausseUsd));
    const realisationCdf = roundMoney(decaissementCdf + engagement);
    const realisationUsd = roundMoney(decaissementUsd + engagementUsd);
    const disponible = roundMoney(previsionnel - realisationCdf);
    const disponibleUsd = roundMoney(previsionnelUsd - realisationUsd);
    const tauxExecution =
      previsionnel !== 0
        ? roundMoney((realisationCdf / previsionnel) * 100)
        : realisationCdf !== 0
          ? null
          : 0;
    const tauxExecutionUsd =
      previsionnelUsd !== 0
        ? roundMoney((realisationUsd / previsionnelUsd) * 100)
        : realisationUsd !== 0
          ? null
          : 0;
    lignes.push({
      id: b.id,
      code: b.code,
      libelle: b.libelle,
      compte_prefixe: b.compte_prefixe,
      axe_projet_id: b.axe_projet_id,
      axe_code: b.axe_code,
      previsionnel,
      previsionnelUsd,
      type_ligne: typeLigne,
      decaissement: decaissementCdf,
      engagement,
      engagementUsd,
      engagementCdf: engagement,
      realisation: realisationCdf,
      disponible,
      disponibleUsd,
      tauxExecution,
      tauxExecutionUsd,
      realise: realisationCdf,
      ecart: roundMoney(realisationCdf - previsionnel),
      decaissementCdf,
      decaissementUsd,
      realisationCdf,
      realisationUsd,
    });
  }

  const totalPrevisionnel = roundMoney(
    lignes.reduce((s, l) => s + l.previsionnel, 0)
  );
  const totalPrevisionnelUsd = roundMoney(
    lignes.reduce((s, l) => s + l.previsionnelUsd, 0)
  );
  const totalDecaissement = roundMoney(
    lignes.reduce((s, l) => s + l.decaissement, 0)
  );
  const totalDecaissementUsd = roundMoney(
    lignes.reduce((s, l) => s + l.decaissementUsd, 0)
  );
  const totalEngagement = roundMoney(
    lignes.reduce((s, l) => s + l.engagement, 0)
  );
  const totalEngagementUsd = roundMoney(
    lignes.reduce((s, l) => s + l.engagementUsd, 0)
  );
  const totalRealise = roundMoney(lignes.reduce((s, l) => s + l.realisation, 0));
  const totalRealiseUsd = roundMoney(
    lignes.reduce((s, l) => s + l.realisationUsd, 0)
  );
  const totalDisponible = roundMoney(
    lignes.reduce((s, l) => s + l.disponible, 0)
  );
  const totalDisponibleUsd = roundMoney(
    lignes.reduce((s, l) => s + l.disponibleUsd, 0)
  );
  const totalEcart = roundMoney(totalRealise - totalPrevisionnel);
  const tauxGlobal =
    totalPrevisionnel !== 0
      ? roundMoney((totalRealise / totalPrevisionnel) * 100)
      : null;
  const totalEcartUsd = roundMoney(totalRealiseUsd - totalPrevisionnelUsd);
  const tauxGlobalUsd =
    totalPrevisionnelUsd !== 0
      ? roundMoney((totalRealiseUsd / totalPrevisionnelUsd) * 100)
      : null;

  return {
    titre: "Tableau d’exécution budgétaire",
    norme:
      "OHADA SYCEBNL — App. 22 (1 budget · 2 décaissement · 3 engagement · 4=2+3 · 5=1−4 · %)",
    lignes,
    totalPrevisionnel,
    totalPrevisionnelUsd,
    totalDecaissement,
    totalDecaissementUsd,
    totalEngagement,
    totalEngagementUsd,
    totalRealise,
    totalRealiseUsd,
    totalDisponible,
    totalDisponibleUsd,
    totalEcart,
    totalEcartUsd,
    tauxGlobal,
    tauxGlobalUsd,
    sansBudget: lignes.length === 0,
    notes:
      "Budget saisi en USD puis en CDF, sans conversion. Chaque ligne indique Ressource ou Dépense. Le réalisé USD et le réalisé CDF sont affichés séparément. Le réalisé suit le projet et la ligne budgétaire choisie à la saisie. Une ligne inactive reste visible dès qu’elle porte des écritures. L’engagement se lit en USD et en CDF, sans conversion.",
  };
}

export async function listAxesProjet() {
  const res = await query<{ id: string; code: string; libelle: string }>(
    `SELECT id, code, libelle FROM axes_analytiques
     WHERE type_axe = 'projet' AND actif = TRUE
     ORDER BY code`
  );
  const ids = await idsProjetsRestriction();
  if (ids == null) return res;
  return { ...res, rows: res.rows.filter((r) => projetAutorise(ids, r.id)) };
}
