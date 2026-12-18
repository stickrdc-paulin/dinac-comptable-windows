/**
 * Contrôle des fonds préalables (trésorerie / disponibles) — OHADA / SYCEBNL.
 *
 * Périmètre : classe 5 (banque / caisse / mobile money).
 * Soldes contrôlés **par devise** (CDF et USD séparés sur le même compte).
 */

import { normalizeDevise, roundMoney, type DeviseCode } from "./currency";

export type CompteFondsMeta = {
  id: string;
  numero: string;
  libelle?: string;
  classe: number;
  type_compte?: string;
  sens_solde?: string;
};

export type LigneFonds = {
  compteId: string;
  debit: number;
  credit: number;
  devise?: string;
};

/** Classe 5 SYCEBNL = trésorerie / disponibles. */
export function isCompteTresorerieDisponible(compte: CompteFondsMeta): boolean {
  const classe = Number(compte.classe);
  if (classe === 5) return true;
  const n = String(compte.numero || "");
  return /^(52|53|54|55|57|58)/.test(n);
}

export function soldeDisponible(
  totalDebit: number,
  totalCredit: number,
  sensSolde?: string
): number {
  const brut = roundMoney(Number(totalDebit || 0) - Number(totalCredit || 0));
  if (String(sensSolde || "debiteur").toLowerCase() === "crediteur") {
    return roundMoney(-brut);
  }
  return brut;
}

export function sortieNettePiece(
  debit: number,
  credit: number,
  sensSolde?: string
): number {
  const d = roundMoney(Number(debit || 0));
  const c = roundMoney(Number(credit || 0));
  if (String(sensSolde || "debiteur").toLowerCase() === "crediteur") {
    return roundMoney(d - c);
  }
  return roundMoney(c - d);
}

export function cleSoldeDevise(
  compteId: string,
  devise?: string | null
): string {
  return `${compteId}:${normalizeDevise(devise || "CDF")}`;
}

export type FondsInsuffisantDetail = {
  code: "FONDS_INSUFFISANTS";
  compteId: string;
  numero: string;
  libelle: string;
  devise: DeviseCode;
  soldeDisponible: number;
  sortieDemandee: number;
  manque: number;
};

export function controlerFondsPrealables(opts: {
  lignes: LigneFonds[];
  comptes: CompteFondsMeta[];
  /**
   * Solde avant pièce.
   * Clé = compteId (legacy, toutes devises) ou `compteId:CDF` / `compteId:USD`.
   */
  soldesAvant: Map<string, number>;
}): { ok: true } | { ok: false; detail: FondsInsuffisantDetail } {
  const byId = new Map(opts.comptes.map((c) => [c.id, c]));
  const agregat = new Map<
    string,
    { compteId: string; devise: DeviseCode; debit: number; credit: number }
  >();

  for (const l of opts.lignes) {
    if (!l.compteId) continue;
    const devise = normalizeDevise(l.devise || "CDF");
    const key = cleSoldeDevise(l.compteId, devise);
    const cur = agregat.get(key) || {
      compteId: l.compteId,
      devise,
      debit: 0,
      credit: 0,
    };
    cur.debit = roundMoney(cur.debit + Number(l.debit || 0));
    cur.credit = roundMoney(cur.credit + Number(l.credit || 0));
    agregat.set(key, cur);
  }

  for (const [, mvt] of agregat) {
    const compte = byId.get(mvt.compteId);
    if (!compte || !isCompteTresorerieDisponible(compte)) continue;

    const sortie = sortieNettePiece(mvt.debit, mvt.credit, compte.sens_solde);
    if (!(sortie > 0.009)) continue;

    const key = cleSoldeDevise(mvt.compteId, mvt.devise);
    const dispoDevise = opts.soldesAvant.has(key)
      ? roundMoney(Number(opts.soldesAvant.get(key) || 0))
      : roundMoney(Number(opts.soldesAvant.get(mvt.compteId) || 0));
    if (dispoDevise + 0.009 >= sortie) continue;

    const manque = roundMoney(sortie - dispoDevise);
    return {
      ok: false,
      detail: {
        code: "FONDS_INSUFFISANTS",
        compteId: mvt.compteId,
        numero: compte.numero,
        libelle: compte.libelle || "",
        devise: mvt.devise,
        soldeDisponible: dispoDevise,
        sortieDemandee: sortie,
        manque,
      },
    };
  }

  return { ok: true };
}

export function messageFondsInsuffisants(d: FondsInsuffisantDetail): string {
  const lib = d.libelle ? ` — ${d.libelle}` : "";
  const devise = d.devise || "CDF";
  return (
    `Fonds insuffisants sur le compte ${d.numero}${lib} (${devise}) : ` +
    `disponible ${d.soldeDisponible.toFixed(2)} ${devise}, ` +
    `sortie demandée ${d.sortieDemandee.toFixed(2)} ${devise} ` +
    `(manque ${d.manque.toFixed(2)}). ` +
    `Impossible de sortir plus que le solde dans cette devise.`
  );
}
