export type SoldeClotureProjet = {
  numero: string;
  libelle: string;
  devise: "USD" | "CDF";
  debit: number;
  credit: number;
  solde: number;
};

export type PieceProposeeCloture = {
  devise: "USD" | "CDF";
  debitNumero: string;
  creditNumero: string;
  montant: number;
  libelle: string;
};

export type EtatClotureProjet = {
  projet: {
    id: string;
    code: string;
    libelle: string;
    dateOuverture: string | null;
    dateDebutPreparation: string | null;
    dateDebutExecution: string | null;
    dateFin: string | null;
    clos: boolean;
    dateCloture: string | null;
  } | null;
  soldes: SoldeClotureProjet[];
  fondsNonConsommes: { usd: number; cdf: number; compte: string }[];
  engagements: { usd: number; cdf: number };
  piecesProposees: PieceProposeeCloture[];
  alertes: string[];
};
