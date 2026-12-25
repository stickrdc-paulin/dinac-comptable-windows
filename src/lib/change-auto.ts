/**
 * Ouverture automatique des positions 478 sur une dépense ou un règlement
 * dont la devise n’est pas celle de la trésorerie ou des fonds projet.
 * Taux admin déjà en vigueur. Pas de conversion silencieuse : chaque devise
 * native reste équilibrée par les lignes 478100 / 478200.
 * L’annexe ne définit aucun compte officiel de position de change.
 * 478600 et 479700 restent reconnus s’ils figurent déjà sur une pièce.
 */

import {
  buildLignesReglement,
  cdfPourCouvrirUsd,
  isBalancedNatifParDevise,
  lignesPositionsChangeReglement,
  normalizeDevise,
  roundMoney,
  usdPourCouvrirCdf,
  type DeviseCode,
  type LigneReglement,
  type SensReglement,
} from "./currency";

export type CompteMetaChange = {
  id: string;
  numero: string;
  classe: number;
};

export type LignePieceChange = {
  compteId: string;
  libelle?: string;
  debit: number;
  credit: number;
  devise?: string;
  taux_cdf?: number;
  montant_saisi?: number;
  devise_saisie?: string;
  tiersId?: string;
  axeProjetId?: string;
  budgetLigneId?: string;
};

export function estPositionChange(numero: string): boolean {
  const n = String(numero || "");
  return n === "478600" || n === "479700" || n === "478100" || n === "478200";
}

export function estTresorerieChange(compte: CompteMetaChange): boolean {
  if (Number(compte.classe) === 5) return true;
  return /^(52|53|54|55|57|58)/.test(String(compte.numero || ""));
}

export function piecePortePositionsChange(
  lignes: LignePieceChange[],
  comptesById: Map<string, CompteMetaChange>
): boolean {
  let n = 0;
  for (const l of lignes) {
    const meta = comptesById.get(l.compteId);
    if (meta && estPositionChange(meta.numero)) n += 1;
  }
  return n >= 2;
}

export function pieceAugmenteFondsUtilises(
  lignes: LignePieceChange[],
  comptesById: Map<string, CompteMetaChange>
): boolean {
  for (const l of lignes) {
    const meta = comptesById.get(l.compteId);
    if (!meta) continue;
    const classe = Number(meta.classe);
    if (classe !== 2 && classe !== 6) continue;
    if (roundMoney(Number(l.debit || 0) - Number(l.credit || 0)) > 0.009) {
      return true;
    }
  }
  return false;
}

/** Sortie nette de trésorerie, par devise native. */
export function sortieTresoreriePiece(
  lignes: LignePieceChange[],
  comptesById: Map<string, CompteMetaChange>
): { cdf: number; usd: number; devise: DeviseCode | null } {
  let cdf = 0;
  let usd = 0;
  for (const l of lignes) {
    const meta = comptesById.get(l.compteId);
    if (!meta || !estTresorerieChange(meta)) continue;
    const sortie = roundMoney(Number(l.credit || 0) - Number(l.debit || 0));
    if (!(sortie > 0.009)) continue;
    if (normalizeDevise(l.devise || "CDF") === "USD") {
      usd = roundMoney(usd + sortie);
    } else {
      cdf = roundMoney(cdf + sortie);
    }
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

function couvertureMemeDevise(opts: {
  devise: DeviseCode;
  montant: number;
  soldeCdf: number;
  soldeUsd: number;
}): boolean {
  const m = roundMoney(opts.montant);
  if (opts.devise === "USD") return roundMoney(opts.soldeUsd) + 0.009 >= m;
  return roundMoney(opts.soldeCdf) + 0.009 >= m;
}

function couvertureAutreDevise(opts: {
  deviseObligation: DeviseCode;
  montantObligation: number;
  tauxDirectionUsd: number;
  soldeCdf: number;
  soldeUsd: number;
}): { ok: boolean; montantCdf: number; montantUsd: number } {
  const taux = Number(opts.tauxDirectionUsd);
  if (!(taux > 0)) return { ok: false, montantCdf: 0, montantUsd: 0 };
  if (opts.deviseObligation === "CDF") {
    const { montantUsd, residuCdf } = usdPourCouvrirCdf(
      opts.montantObligation,
      taux
    );
    const cdf = residuCdf > 0.009 ? residuCdf : 0;
    if (
      cdf > 0.009 &&
      roundMoney(opts.soldeCdf) + 0.009 < cdf &&
      roundMoney(opts.soldeUsd) + 0.009 >= roundMoney(montantUsd + 0.01)
    ) {
      const usdPlus = roundMoney(montantUsd + 0.01);
      const trop = roundMoney(usdPlus * taux - opts.montantObligation);
      if (trop >= -0.014 && trop <= 0.014) {
        return { ok: true, montantCdf: 0, montantUsd: usdPlus };
      }
    }
    const ok =
      roundMoney(opts.soldeUsd) + 0.009 >= montantUsd &&
      (cdf < 0.01 || roundMoney(opts.soldeCdf) + 0.009 >= cdf);
    return { ok, montantCdf: cdf, montantUsd };
  }
  const cdf = cdfPourCouvrirUsd(opts.montantObligation, taux);
  return {
    ok: roundMoney(opts.soldeCdf) + 0.009 >= cdf,
    montantCdf: cdf,
    montantUsd: 0,
  };
}

function fondsCouvrent(
  devise: DeviseCode,
  montant: number,
  disponibleCdf: number,
  disponibleUsd: number
): boolean {
  if (devise === "USD") return roundMoney(disponibleUsd) + 0.009 >= montant;
  return roundMoney(disponibleCdf) + 0.009 >= montant;
}

function fondsAutreCouvrent(opts: {
  deviseObligation: DeviseCode;
  montantObligation: number;
  tauxDirectionUsd: number;
  disponibleCdf: number;
  disponibleUsd: number;
}): boolean {
  const autre = couvertureAutreDevise({
    deviseObligation: opts.deviseObligation,
    montantObligation: opts.montantObligation,
    tauxDirectionUsd: opts.tauxDirectionUsd,
    soldeCdf: Number.POSITIVE_INFINITY,
    soldeUsd: Number.POSITIVE_INFINITY,
  });
  if (opts.deviseObligation === "CDF") {
    return (
      fondsCouvrent("USD", autre.montantUsd, opts.disponibleCdf, opts.disponibleUsd) &&
      (autre.montantCdf < 0.01 ||
        fondsCouvrent("CDF", autre.montantCdf, opts.disponibleCdf, opts.disponibleUsd))
    );
  }
  return fondsCouvrent("CDF", autre.montantCdf, opts.disponibleCdf, opts.disponibleUsd);
}

/**
 * Choisit les montants de règlement. Si la même devise ne peut pas sortir
 * (trésorerie ou fonds projet), bascule vers l’autre devise au taux admin.
 */
export function montantsReglementAuto(opts: {
  sens: SensReglement;
  deviseObligation: DeviseCode;
  montantObligation: number;
  tauxDirectionUsd: number;
  soldeTresoCdf: number;
  soldeTresoUsd: number;
  disponibleProjetCdf?: number;
  disponibleProjetUsd?: number;
  controlerFondsProjet?: boolean;
}): {
  montantCdf: number;
  montantUsd: number;
  ouvertAuto: boolean;
} {
  const montant = roundMoney(opts.montantObligation);
  const devise = opts.deviseObligation;
  const meme = {
    montantCdf: devise === "CDF" ? montant : 0,
    montantUsd: devise === "USD" ? montant : 0,
    ouvertAuto: false,
  };
  if (opts.sens !== "PAIEMENT" || !(montant > 0)) return meme;

  const tresoMeme = couvertureMemeDevise({
    devise,
    montant,
    soldeCdf: opts.soldeTresoCdf,
    soldeUsd: opts.soldeTresoUsd,
  });
  const projetMeme =
    !opts.controlerFondsProjet ||
    fondsCouvrent(
      devise,
      montant,
      Number(opts.disponibleProjetCdf || 0),
      Number(opts.disponibleProjetUsd || 0)
    );
  if (tresoMeme && projetMeme) return meme;

  const autre = couvertureAutreDevise({
    deviseObligation: devise,
    montantObligation: montant,
    tauxDirectionUsd: opts.tauxDirectionUsd,
    soldeCdf: opts.soldeTresoCdf,
    soldeUsd: opts.soldeTresoUsd,
  });
  if (!autre.ok) return meme;
  if (
    opts.controlerFondsProjet &&
    !fondsAutreCouvrent({
      deviseObligation: devise,
      montantObligation: montant,
      tauxDirectionUsd: opts.tauxDirectionUsd,
      disponibleCdf: Number(opts.disponibleProjetCdf || 0),
      disponibleUsd: Number(opts.disponibleProjetUsd || 0),
    })
  ) {
    return meme;
  }
  return {
    montantCdf: autre.montantCdf,
    montantUsd: autre.montantUsd,
    ouvertAuto: true,
  };
}

type ObligationDetectee = {
  sens: SensReglement;
  compteContrepartieId: string;
  compteTresoId: string;
  montantObligation: number;
  deviseObligation: DeviseCode;
  montantCdf: number;
  montantUsd: number;
};

export function detecterObligationPiece(
  lignes: LignePieceChange[],
  comptesById: Map<string, CompteMetaChange>
): ObligationDetectee | null {
  if (piecePortePositionsChange(lignes, comptesById)) return null;
  const tresoIds = new Set<string>();
  const contreIds = new Set<string>();
  for (const l of lignes) {
    const meta = comptesById.get(l.compteId);
    if (!meta) return null;
    if (estPositionChange(meta.numero)) return null;
    if (estTresorerieChange(meta)) tresoIds.add(l.compteId);
    else contreIds.add(l.compteId);
  }
  if (tresoIds.size !== 1 || contreIds.size !== 1) return null;
  const compteTresoId = [...tresoIds][0];
  const compteContrepartieId = [...contreIds][0];

  let debitContreCdf = 0;
  let creditContreCdf = 0;
  let debitContreUsd = 0;
  let creditContreUsd = 0;
  let creditTresoCdf = 0;
  let debitTresoCdf = 0;
  let creditTresoUsd = 0;
  let debitTresoUsd = 0;
  for (const l of lignes) {
    const usd = normalizeDevise(l.devise || "CDF") === "USD";
    const debit = roundMoney(Number(l.debit || 0));
    const credit = roundMoney(Number(l.credit || 0));
    if (l.compteId === compteContrepartieId) {
      if (usd) {
        debitContreUsd = roundMoney(debitContreUsd + debit);
        creditContreUsd = roundMoney(creditContreUsd + credit);
      } else {
        debitContreCdf = roundMoney(debitContreCdf + debit);
        creditContreCdf = roundMoney(creditContreCdf + credit);
      }
    } else if (l.compteId === compteTresoId) {
      if (usd) {
        debitTresoUsd = roundMoney(debitTresoUsd + debit);
        creditTresoUsd = roundMoney(creditTresoUsd + credit);
      } else {
        debitTresoCdf = roundMoney(debitTresoCdf + debit);
        creditTresoCdf = roundMoney(creditTresoCdf + credit);
      }
    }
  }

  const paiement =
    creditTresoCdf + creditTresoUsd > 0.009 &&
    debitContreCdf + debitContreUsd > 0.009;
  const encaissement =
    debitTresoCdf + debitTresoUsd > 0.009 &&
    creditContreCdf + creditContreUsd > 0.009;
  if (paiement === encaissement) return null;

  const deviseObligation: DeviseCode = paiement
    ? debitContreUsd > 0.009
      ? "USD"
      : "CDF"
    : creditContreUsd > 0.009
      ? "USD"
      : "CDF";
  if (
    (debitContreCdf > 0.009 && debitContreUsd > 0.009) ||
    (creditContreCdf > 0.009 && creditContreUsd > 0.009)
  ) {
    return null;
  }
  const montantObligation = paiement
    ? deviseObligation === "USD"
      ? debitContreUsd
      : debitContreCdf
    : deviseObligation === "USD"
      ? creditContreUsd
      : creditContreCdf;
  if (!(montantObligation > 0.009)) return null;

  return {
    sens: paiement ? "PAIEMENT" : "ENCAISSEMENT",
    compteContrepartieId,
    compteTresoId,
    montantObligation,
    deviseObligation,
    montantCdf: roundMoney(debitTresoCdf + creditTresoCdf),
    montantUsd: roundMoney(debitTresoUsd + creditTresoUsd),
  };
}

function recopierMeta(
  source: LignePieceChange[],
  construites: LigneReglement[]
): LignePieceChange[] {
  return construites.map((l) => {
    const saisie = source.find((x) => x.compteId === l.compteId);
    return {
      compteId: l.compteId,
      libelle: saisie?.libelle || l.libelle,
      debit: l.debit,
      credit: l.credit,
      devise: l.devise,
      taux_cdf: l.taux_cdf,
      montant_saisi: l.montant_saisi,
      devise_saisie: l.devise_saisie,
      tiersId: saisie?.tiersId,
      axeProjetId: saisie?.axeProjetId,
      budgetLigneId: saisie?.budgetLigneId,
    };
  });
}

/**
 * Ajoute les positions 478 si la pièce mélange déjà CDF et USD,
 * ou réécrit le règlement dans l’autre devise lorsque la même devise
 * ne peut pas sortir.
 */
export function ouvrirChangeSurPiece(opts: {
  lignes: LignePieceChange[];
  comptesById: Map<string, CompteMetaChange>;
  compteChangeUsdId: string;
  compteChangeCdfId: string;
  tauxDirectionUsd: number;
  soldeTresoCdf: number;
  soldeTresoUsd: number;
  disponibleProjetCdf?: number;
  disponibleProjetUsd?: number;
  libelle?: string;
}): { lignes: LignePieceChange[]; ouvert: boolean } {
  if (!opts.compteChangeUsdId || !opts.compteChangeCdfId) {
    return { lignes: opts.lignes, ouvert: false };
  }
  if (!(Number(opts.tauxDirectionUsd) > 0)) {
    return { lignes: opts.lignes, ouvert: false };
  }
  if (piecePortePositionsChange(opts.lignes, opts.comptesById)) {
    return { lignes: opts.lignes, ouvert: false };
  }

  const detectee = detecterObligationPiece(opts.lignes, opts.comptesById);
  if (!detectee) {
    return completerPositionsSiMixte(opts);
  }

  const memeDevise =
    (detectee.deviseObligation === "CDF" && detectee.montantUsd < 0.01) ||
    (detectee.deviseObligation === "USD" && detectee.montantCdf < 0.01);
  const devisesTresoMixtes =
    detectee.montantCdf > 0.009 && detectee.montantUsd > 0.009;

  let montantCdf = detectee.montantCdf;
  let montantUsd = detectee.montantUsd;
  let ouvert = false;

  if (memeDevise && detectee.sens === "PAIEMENT") {
    const choisi = montantsReglementAuto({
      sens: detectee.sens,
      deviseObligation: detectee.deviseObligation,
      montantObligation: detectee.montantObligation,
      tauxDirectionUsd: opts.tauxDirectionUsd,
      soldeTresoCdf: opts.soldeTresoCdf,
      soldeTresoUsd: opts.soldeTresoUsd,
      disponibleProjetCdf: opts.disponibleProjetCdf,
      disponibleProjetUsd: opts.disponibleProjetUsd,
      controlerFondsProjet: pieceAugmenteFondsUtilises(
        opts.lignes,
        opts.comptesById
      ),
    });
    montantCdf = choisi.montantCdf;
    montantUsd = choisi.montantUsd;
    ouvert = choisi.ouvertAuto;
  } else if (!memeDevise || devisesTresoMixtes) {
    ouvert = true;
  } else {
    return { lignes: opts.lignes, ouvert: false };
  }

  if (!ouvert && memeDevise) {
    return { lignes: opts.lignes, ouvert: false };
  }

  try {
    const built = buildLignesReglement({
      compteContrepartieId: detectee.compteContrepartieId,
      compteTresoId: detectee.compteTresoId,
      compteChangeUsdId: opts.compteChangeUsdId,
      compteChangeCdfId: opts.compteChangeCdfId,
      sens: detectee.sens,
      montantObligation: detectee.montantObligation,
      deviseObligation: detectee.deviseObligation,
      montantCdf,
      montantUsd,
      tauxDirectionUsd: opts.tauxDirectionUsd,
      libelle: opts.libelle,
    });
    return {
      lignes: recopierMeta(opts.lignes, built.lignes),
      ouvert: built.mixteOuCroise,
    };
  } catch {
    return completerPositionsSiMixte(opts);
  }
}

function completerPositionsSiMixte(opts: {
  lignes: LignePieceChange[];
  comptesById: Map<string, CompteMetaChange>;
  compteChangeUsdId: string;
  compteChangeCdfId: string;
  tauxDirectionUsd: number;
}): { lignes: LignePieceChange[]; ouvert: boolean } {
  const devises = new Set(
    opts.lignes.map((l) => normalizeDevise(l.devise || "CDF"))
  );
  if (!(devises.has("CDF") && devises.has("USD"))) {
    return { lignes: opts.lignes, ouvert: false };
  }
  if (isBalancedNatifParDevise(opts.lignes)) {
    return { lignes: opts.lignes, ouvert: false };
  }
  const detectee = detecterObligationPiece(opts.lignes, opts.comptesById);
  if (!detectee) return { lignes: opts.lignes, ouvert: false };
  const positions = lignesPositionsChangeReglement({
    sens: detectee.sens,
    montantObligation: detectee.montantObligation,
    deviseObligation: detectee.deviseObligation,
    montantCdf: detectee.montantCdf,
    montantUsd: detectee.montantUsd,
    tauxDirectionUsd: opts.tauxDirectionUsd,
    compteChangeUsdId: opts.compteChangeUsdId,
    compteChangeCdfId: opts.compteChangeCdfId,
  });
  if (!positions || positions.length === 0) {
    return { lignes: opts.lignes, ouvert: false };
  }
  return {
    lignes: [...opts.lignes, ...positions],
    ouvert: true,
  };
}
