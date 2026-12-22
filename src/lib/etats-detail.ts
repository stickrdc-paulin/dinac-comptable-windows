/** Détail d’un solde d’exploitation non nul — sans accès base. */

function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

/**
 * Subventions legacy Stick (701 / 751) : fonds déjà reçus, hors solde
 * des opérations. La quote-part 702 neutralise les charges (App. 8).
 * Les additionner à 702 compte deux fois les mêmes fonds.
 */
export function estSubventionLegacyHorsSolde(numero: string) {
  return /^(701|751)/.test(String(numero || ""));
}

type LigneSolde = {
  numero: string;
  montantCdf: number;
  montantUsd: number;
};

/**
 * Solde des opérations : charges hors 67, ressources hors 77 et hors 701/751.
 * 702 reste dans les ressources : c’est la quote-part qui neutralise les charges.
 */
export function calculerSoldeOperationsExploitation(opts: {
  charges: LigneSolde[];
  ressources: LigneSolde[];
}) {
  let chargesCdf = 0;
  let chargesUsd = 0;
  let ressourcesCdf = 0;
  let ressourcesUsd = 0;
  for (const l of opts.charges) {
    if (/^67/.test(String(l.numero || ""))) continue;
    chargesCdf = roundMoney(chargesCdf + Number(l.montantCdf || 0));
    chargesUsd = roundMoney(chargesUsd + Number(l.montantUsd || 0));
  }
  for (const l of opts.ressources) {
    const n = String(l.numero || "");
    if (/^77/.test(n) || estSubventionLegacyHorsSolde(n)) continue;
    ressourcesCdf = roundMoney(ressourcesCdf + Number(l.montantCdf || 0));
    ressourcesUsd = roundMoney(ressourcesUsd + Number(l.montantUsd || 0));
  }
  const soldeCdf = roundMoney(ressourcesCdf - chargesCdf);
  const soldeUsd = roundMoney(ressourcesUsd - chargesUsd);
  return {
    chargesCdf,
    chargesUsd,
    ressourcesCdf,
    ressourcesUsd,
    soldeCdf,
    soldeUsd,
    equilibre: Math.abs(soldeCdf) < 0.005 && Math.abs(soldeUsd) < 0.005,
  };
}

/** Résultat bilan ramené au solde d’opérations : hors amort., hors change, hors 701/751. */
export function resultatBilanPourSoldeOperations(opts: {
  resultatCdf: number;
  resultatUsd: number;
  amortCdf: number;
  amortUsd: number;
  changeCdf: number;
  changeUsd: number;
  subventionsLegacyCdf: number;
  subventionsLegacyUsd: number;
}) {
  return {
    cdf: roundMoney(
      Number(opts.resultatCdf || 0) +
        Number(opts.amortCdf || 0) -
        Number(opts.changeCdf || 0) -
        Number(opts.subventionsLegacyCdf || 0)
    ),
    usd: roundMoney(
      Number(opts.resultatUsd || 0) +
        Number(opts.amortUsd || 0) -
        Number(opts.changeUsd || 0) -
        Number(opts.subventionsLegacyUsd || 0)
    ),
  };
}

export type LigneMontantDetail = {
  numero: string;
  libelle: string;
  montant: number;
  montantCdf: number;
  montantUsd: number;
};

export type DetailSoldeExploitation = {
  messages: string[];
  chargesCdf: number;
  chargesUsd: number;
  ressourcesCdf: number;
  ressourcesUsd: number;
  quotePart702Cdf: number;
  quotePart702Usd: number;
  chargesHorsNeutralisationCdf: number;
  chargesHorsNeutralisationUsd: number;
};

/** Explique un solde d’exploitation ≠ 0 (pas un chiffre orphelin). */
export function expliquerSoldeExploitation(opts: {
  soldeCdf: number;
  soldeUsd: number;
  charges: LigneMontantDetail[];
  ressources: LigneMontantDetail[];
}): DetailSoldeExploitation {
  const quote702 = opts.ressources.filter((l) => /^702/.test(l.numero));
  const quotePart702Cdf = roundMoney(
    quote702.reduce((s, l) => s + l.montantCdf, 0)
  );
  const quotePart702Usd = roundMoney(
    quote702.reduce((s, l) => s + l.montantUsd, 0)
  );
  const chargesCdf = roundMoney(
    opts.charges.reduce((s, l) => s + l.montantCdf, 0)
  );
  const chargesUsd = roundMoney(
    opts.charges.reduce((s, l) => s + l.montantUsd, 0)
  );
  const ressourcesCdf = roundMoney(
    opts.ressources.reduce((s, l) => s + l.montantCdf, 0)
  );
  const ressourcesUsd = roundMoney(
    opts.ressources.reduce((s, l) => s + l.montantUsd, 0)
  );
  const chargesHorsNeutralisationCdf = roundMoney(chargesCdf - quotePart702Cdf);
  const chargesHorsNeutralisationUsd = roundMoney(chargesUsd - quotePart702Usd);
  const messages: string[] = [];

  if (Math.abs(opts.soldeUsd) >= 0.005) {
    messages.push(
      `Solde USD ${opts.soldeUsd.toFixed(2)} = ressources ${ressourcesUsd.toFixed(2)} − charges ${chargesUsd.toFixed(2)}.`
    );
  }
  if (Math.abs(opts.soldeCdf) >= 0.005) {
    messages.push(
      `Solde CDF ${opts.soldeCdf.toFixed(2)} = ressources ${ressourcesCdf.toFixed(2)} − charges ${chargesCdf.toFixed(2)}.`
    );
  }
  if (Math.abs(quotePart702Cdf) >= 0.005 && Math.abs(chargesCdf) < 0.005) {
    messages.push(
      `La quote-part 702 (${quotePart702Cdf.toFixed(2)} CDF) n’a plus de charge en face : les emplois ont été contrepassés ou le 702 n’a pas été extourné.`
    );
  }
  if (
    Math.abs(chargesCdf) >= 0.005 &&
    Math.abs(quotePart702Cdf) < 0.005 &&
    Math.abs(ressourcesCdf) < 0.005
  ) {
    messages.push(
      `Charges ${chargesCdf.toFixed(2)} CDF sans ressource 702 ni autre produit : neutralisation 462→702 manquante, ou charges non rattachées au cycle projet.`
    );
  }
  const autresRes = opts.ressources.filter(
    (l) => !/^702/.test(l.numero) && !estSubventionLegacyHorsSolde(l.numero)
  );
  if (autresRes.length) {
    messages.push(
      "Ressources hors 702 : " +
        autresRes
          .map(
            (l) =>
              `${l.numero} ${l.montantUsd.toFixed(2)} USD / ${l.montantCdf.toFixed(2)} CDF`
          )
          .join(" · ")
    );
  }
  const legacy = opts.ressources.filter((l) =>
    estSubventionLegacyHorsSolde(l.numero)
  );
  if (legacy.length) {
    messages.push(
      "Fonds reçus legacy hors solde (701/751, déjà représentés par la quote-part 702) : " +
        legacy
          .map(
            (l) =>
              `${l.numero} ${l.montantUsd.toFixed(2)} USD / ${l.montantCdf.toFixed(2)} CDF`
          )
          .join(" · ")
    );
  }
  if (opts.charges.length) {
    messages.push(
      "Charges retenues : " +
        opts.charges
          .map(
            (l) =>
              `${l.numero} ${l.montantUsd.toFixed(2)} USD / ${l.montantCdf.toFixed(2)} CDF`
          )
          .join(" · ")
    );
  } else if (
    Math.abs(opts.soldeCdf) >= 0.005 ||
    Math.abs(opts.soldeUsd) >= 0.005
  ) {
    messages.push("Aucune charge nette hors amortissements sur la période.");
  }

  return {
    messages,
    chargesCdf,
    chargesUsd,
    ressourcesCdf,
    ressourcesUsd,
    quotePart702Cdf,
    quotePart702Usd,
    chargesHorsNeutralisationCdf,
    chargesHorsNeutralisationUsd,
  };
}
