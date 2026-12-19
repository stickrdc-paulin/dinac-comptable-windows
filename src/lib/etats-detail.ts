/** Détail d’un solde d’exploitation non nul — sans accès base. */

function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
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

  if (Math.abs(opts.soldeCdf) >= 0.005) {
    messages.push(
      `Solde CDF ${opts.soldeCdf.toFixed(2)} = ressources ${ressourcesCdf.toFixed(2)} − charges ${chargesCdf.toFixed(2)}.`
    );
  }
  if (Math.abs(opts.soldeUsd) >= 0.005) {
    messages.push(
      `Solde USD ${opts.soldeUsd.toFixed(2)} = ressources ${ressourcesUsd.toFixed(2)} − charges ${chargesUsd.toFixed(2)}.`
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
  const autresRes = opts.ressources.filter((l) => !/^702/.test(l.numero));
  if (autresRes.length) {
    messages.push(
      "Ressources hors 702 : " +
        autresRes
          .map(
            (l) =>
              `${l.numero} ${l.montantCdf.toFixed(2)} CDF / ${l.montantUsd.toFixed(2)} USD`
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
              `${l.numero} ${l.montantCdf.toFixed(2)} CDF / ${l.montantUsd.toFixed(2)} USD`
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
