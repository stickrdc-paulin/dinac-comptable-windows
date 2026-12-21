/**
 * Règles de saisie budgétaire : la ligne appartient au projet,
 * le libellé de pièce reste indépendant, le dépassement alerte sans bloquer.
 */

export type LigneBudgetSaisie = {
  id: string;
  code: string;
  libelle: string;
  compte_prefixe: string;
  axe_projet_id: string | null;
  actif?: boolean;
};

export type MouvementPieceBudget = {
  compteNumero: string;
  debit: number;
  credit: number;
  devise: string;
};

export function lignesProposeesPourProjet(
  lignes: LigneBudgetSaisie[],
  axeProjetId: string
): LigneBudgetSaisie[] {
  const projet = String(axeProjetId || "").trim();
  if (!projet) return [];
  return lignes.filter(
    (l) => l.actif !== false && String(l.axe_projet_id || "") === projet
  );
}

export function ligneAppartientAuProjet(
  ligne: LigneBudgetSaisie | null | undefined,
  axeProjetId: string
): boolean {
  if (!ligne || ligne.actif === false) return false;
  const projet = String(axeProjetId || "").trim();
  return Boolean(projet) && String(ligne.axe_projet_id || "") === projet;
}

export function impactCdfPieceSurPrefixe(
  mouvements: MouvementPieceBudget[],
  prefixe: string
): number {
  const pref = String(prefixe || "").trim();
  if (!pref) return 0;
  let cdf = 0;
  for (const m of mouvements) {
    const numero = String(m.compteNumero || "");
    if (!numero.startsWith(pref)) continue;
    const devise = String(m.devise || "CDF").trim().toUpperCase();
    if (devise === "USD") continue;
    const debit = Number(m.debit || 0);
    const credit = Number(m.credit || 0);
    if (/^7/.test(numero) || /^(101|161|162|163|164|165|462|463|464)/.test(numero)) {
      cdf += credit - debit;
    } else {
      cdf += debit - credit;
    }
  }
  return Math.round(cdf * 100) / 100;
}

export function messageAlerteDepassement(opts: {
  code: string;
  libelle: string;
  previsionnel: number;
  realisationApres: number;
}): string | null {
  const previsionnel = Number(opts.previsionnel || 0);
  const realisation = Number(opts.realisationApres || 0);
  if (realisation <= previsionnel + 0.009) return null;
  const budget = previsionnel.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const realise = realisation.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `Dépassement de la ligne ${opts.code} — ${opts.libelle} : réalisé CDF ${realise} pour un budget CDF ${budget}. La pièce reste enregistrée.`;
}
