export type ReleveRapprochement = {
  id: string;
  date: string;
  libelle: string;
  montant: number;
  pointe?: boolean;
};

export type LigneBanqueRapprochement = {
  id: string;
  date: string;
  libelle: string;
  debit: number;
  credit: number;
  devise?: string;
  pointe?: boolean;
};

export type PropositionRapprochement = {
  releveId: string;
  ligneId: string;
  montant: number;
  jours: number;
  devise: string;
};

function joursEntre(a: string, b: string): number {
  const da = Date.parse(`${a}T00:00:00Z`);
  const db = Date.parse(`${b}T00:00:00Z`);
  if (!Number.isFinite(da) || !Number.isFinite(db)) return 999;
  return Math.abs(Math.round((db - da) / 86400000));
}

function montantLigneBanque(ligne: LigneBanqueRapprochement): number {
  const debit = Number(ligne.debit || 0);
  const credit = Number(ligne.credit || 0);
  if (debit > 0.009) return debit;
  if (credit > 0.009) return -credit;
  return 0;
}

/** Propose un rapprochement relevé / écriture, même montant, dates proches. Rien n’est pointé. */
export function proposerRapprochementBancaire(
  releves: ReleveRapprochement[],
  lignes: LigneBanqueRapprochement[],
  opts?: { joursMax?: number }
): PropositionRapprochement[] {
  const joursMax = opts?.joursMax ?? 3;
  const libres = lignes.filter((l) => !l.pointe);
  const pris = new Set<string>();
  const propositions: PropositionRapprochement[] = [];

  for (const releve of releves.filter((r) => !r.pointe)) {
    const montant = Number(releve.montant || 0);
    if (Math.abs(montant) < 0.009) continue;
    let meilleur: { ligne: LigneBanqueRapprochement; jours: number } | null = null;
    for (const ligne of libres) {
      if (pris.has(ligne.id)) continue;
      if (Math.abs(montantLigneBanque(ligne) - montant) > 0.009) continue;
      const jours = joursEntre(releve.date, ligne.date);
      if (jours > joursMax) continue;
      if (!meilleur || jours < meilleur.jours) {
        meilleur = { ligne, jours };
      }
    }
    if (!meilleur) continue;
    pris.add(meilleur.ligne.id);
    propositions.push({
      releveId: releve.id,
      ligneId: meilleur.ligne.id,
      montant,
      jours: meilleur.jours,
      devise: meilleur.ligne.devise || "CDF",
    });
  }
  return propositions;
}
