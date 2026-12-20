export type ReleveRapprochement = {
  id: string;
  date: string;
  libelle: string;
  montant: number;
  devise?: string | null;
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

function deviseNormale(value: string | null | undefined): "CDF" | "USD" | "" {
  const d = String(value || "").trim().toUpperCase();
  if (d === "USD") return "USD";
  if (d === "CDF") return "CDF";
  return "";
}

/** Propose un rapprochement relevé / écriture, même montant, même devise, dates proches. Rien n’est pointé. */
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
    const deviseReleve = deviseNormale(releve.devise);
    const candidats: { ligne: LigneBanqueRapprochement; jours: number }[] = [];
    for (const ligne of libres) {
      if (pris.has(ligne.id)) continue;
      if (Math.abs(montantLigneBanque(ligne) - montant) > 0.009) continue;
      const jours = joursEntre(releve.date, ligne.date);
      if (jours > joursMax) continue;
      const deviseLigne = deviseNormale(ligne.devise) || "CDF";
      if (deviseReleve && deviseLigne !== deviseReleve) continue;
      candidats.push({ ligne, jours });
    }
    if (candidats.length === 0) continue;
    if (!deviseReleve) {
      const devises = new Set(
        candidats.map((c) => deviseNormale(c.ligne.devise) || "CDF")
      );
      if (devises.size !== 1) continue;
    }
    candidats.sort((a, b) => a.jours - b.jours);
    const meilleur = candidats[0];
    pris.add(meilleur.ligne.id);
    propositions.push({
      releveId: releve.id,
      ligneId: meilleur.ligne.id,
      montant,
      jours: meilleur.jours,
      devise: deviseNormale(meilleur.ligne.devise) || "CDF",
    });
  }
  return propositions;
}
