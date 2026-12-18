/**
 * Contrôle des fonds préalables (trésorerie / disponibles) — OHADA / SYCEBNL.
 *
 * Périmètre contrôlé : comptes de trésorerie et assimilés (classe 5),
 * typiquement banque (52x), caisse (53x), mobile money / valeurs à encaisser (57x).
 *
 * Hors contrôle : charges (6), produits (7), tiers (4), immobilisations (2),
 * stocks (3), capitaux (1) — un débit n’y exige pas de « fonds » au sens caisse.
 *
 * Lecture Stick « le compte débiteur doit avoir des fonds » :
 * en SYCEBNL les comptes de trésorerie sont à sens débiteur ; la sortie
 * d’argent est un crédit. On contrôle donc la diminution du solde disponible
 * (crédit net sur ces comptes), pas un débit d’ouverture / d’encaissement.
 *
 * Entrées légitimes (solde trésorerie à 0 ou négatif réparé) :
 * reçu de fonds, subvention, prêt (D 52x/53x / C 162000+462000|161000|101000|408000)
 * → débit net sur la caisse/banque → sortieNette ≤ 0 → pas de contrôle.
 * On ne bloque jamais le crédit d’un passif/produit « à partir de 0 »
 * (dette ou produit qui naît avec l’encaissement).
 */

import { roundMoney } from "./currency";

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
};

/** Classe 5 SYCEBNL = trésorerie / disponibles. */
export function isCompteTresorerieDisponible(compte: CompteFondsMeta): boolean {
  const classe = Number(compte.classe);
  if (classe === 5) return true;
  const n = String(compte.numero || "");
  // Filet si classe mal renseignée : préfixes usuels 52/53/54/55/57/58.
  return /^(52|53|54|55|57|58)/.test(n);
}

/** Solde disponible en unités du compte (débit − crédit pour sens débiteur). */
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

/**
 * Montant de sortie nette exigée par la pièce sur un compte contrôlé.
 * sens débiteur : crédit − débit ; sens créditeur : débit − crédit.
 * Si ≤ 0 → encaissement / renforcement : pas de contrôle fonds.
 */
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

export type FondsInsuffisantDetail = {
  code: "FONDS_INSUFFISANTS";
  compteId: string;
  numero: string;
  libelle: string;
  soldeDisponible: number;
  sortieDemandee: number;
  manque: number;
};

export function controlerFondsPrealables(opts: {
  lignes: LigneFonds[];
  comptes: CompteFondsMeta[];
  /** Solde courant avant pièce (id → montant disponible). */
  soldesAvant: Map<string, number>;
}): { ok: true } | { ok: false; detail: FondsInsuffisantDetail } {
  const byId = new Map(opts.comptes.map((c) => [c.id, c]));
  const agregat = new Map<string, { debit: number; credit: number }>();

  for (const l of opts.lignes) {
    if (!l.compteId) continue;
    const cur = agregat.get(l.compteId) || { debit: 0, credit: 0 };
    cur.debit = roundMoney(cur.debit + Number(l.debit || 0));
    cur.credit = roundMoney(cur.credit + Number(l.credit || 0));
    agregat.set(l.compteId, cur);
  }

  for (const [compteId, mvt] of agregat) {
    const compte = byId.get(compteId);
    if (!compte || !isCompteTresorerieDisponible(compte)) continue;

    const sortie = sortieNettePiece(mvt.debit, mvt.credit, compte.sens_solde);
    if (!(sortie > 0.009)) continue;

    const dispo = roundMoney(Number(opts.soldesAvant.get(compteId) || 0));
    if (dispo + 0.009 >= sortie) continue;

    const manque = roundMoney(sortie - dispo);
    return {
      ok: false,
      detail: {
        code: "FONDS_INSUFFISANTS",
        compteId,
        numero: compte.numero,
        libelle: compte.libelle || "",
        soldeDisponible: dispo,
        sortieDemandee: sortie,
        manque,
      },
    };
  }

  return { ok: true };
}

export function messageFondsInsuffisants(d: FondsInsuffisantDetail): string {
  const lib = d.libelle ? ` — ${d.libelle}` : "";
  return (
    `Fonds insuffisants sur le compte ${d.numero}${lib} : ` +
    `disponible ${d.soldeDisponible.toFixed(2)}, ` +
    `sortie demandée ${d.sortieDemandee.toFixed(2)} ` +
    `(manque ${d.manque.toFixed(2)}). ` +
    `Impossible de débiter la trésorerie au-delà du solde.`
  );
}
