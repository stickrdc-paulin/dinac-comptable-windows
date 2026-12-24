/**
 * Opérations trésorerie DINAC — lecture des soldes et comptes clés.
 * Les anciennes portes de post (reçu de fonds, avance, reset…)
 * ne créent plus d’écriture : tout passe par le journal unique.
 */

import { query, withTransaction } from "./db";
import { throwHorsCanalJournal } from "./canal-journal";
import {
  isCompteTresorerieDisponible,
  soldeDisponible,
} from "./fonds-prealables";
import {
  COMPTE_FONDS_ADMIN,
  COMPTE_FONDS_INVEST,
  COMPTE_QUOTE_PART_ADMIN,
  COMPTES_PROJET_OFFICIELS,
} from "./sycebnl-projet";
import type { DeviseCode } from "./currency";

export type FamilleTreso = "banque" | "caisse" | "mobile" | "autre";

export type CompteTresoSolde = {
  id: string;
  numero: string;
  libelle: string;
  devise: string;
  famille: FamilleTreso;
  solde: number;
};

export type ContrepartieDepot =
  | "fonds_propres"
  | "emprunt_161"
  | "bailleur_408"
  | "bailleur_162_462"
  /** @deprecated legacy Stick — redirigé vers bailleur_162_462 */
  | "bailleur_701";

const COMPTES_CLES = [
  {
    numero: "101000",
    libelle: "Fonds propres du projet",
    classe: 1,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: "161000",
    libelle: "Emprunts et prêts reçus",
    classe: 1,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: COMPTE_FONDS_INVEST,
    libelle: "Fonds affectés aux investissements",
    classe: 1,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: "408000",
    libelle: "Bailleurs — ressources à recevoir",
    classe: 4,
    type_compte: "actif",
    sens_solde: "debiteur",
  },
  {
    numero: COMPTE_FONDS_ADMIN,
    libelle: "Fonds d’administration",
    classe: 4,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: COMPTE_QUOTE_PART_ADMIN,
    libelle: "Quote-part de fonds d’administration transférés",
    classe: 7,
    type_compte: "produit",
    sens_solde: "crediteur",
  },
  {
    numero: "467000",
    libelle: "Débiteurs et créditeurs divers",
    classe: 4,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: "467100",
    libelle: "Avances logisticiens / régie d’avance",
    classe: 4,
    type_compte: "actif",
    sens_solde: "debiteur",
  },
  {
    numero: "521000",
    libelle: "Banque locale",
    classe: 5,
    type_compte: "actif",
    sens_solde: "debiteur",
  },
  {
    numero: "531000",
    libelle: "Caisse",
    classe: 5,
    type_compte: "actif",
    sens_solde: "debiteur",
  },
  {
    numero: "571000",
    libelle: "Mobile Money",
    classe: 5,
    type_compte: "actif",
    sens_solde: "debiteur",
  },
  {
    numero: "701000",
    libelle: "Subventions (legacy Stick — migrer vers 162/462)",
    classe: 7,
    type_compte: "produit",
    sens_solde: "crediteur",
  },
  {
    numero: "165000",
    libelle: "Fonds non consommés en fin d’exercice",
    classe: 1,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: "707000",
    libelle: "Produits accessoires / autres ressources",
    classe: 7,
    type_compte: "produit",
    sens_solde: "crediteur",
  },
] as const;

export function familleTresorerie(
  numero: string,
  libelle?: string
): FamilleTreso {
  const n = String(numero || "");
  const lib = String(libelle || "").toLowerCase();
  if (/caisse/.test(lib)) return "caisse";
  if (/^52/.test(n)) return "banque";
  if (/^53/.test(n)) return "caisse";
  if (/^57/.test(n) || /mobile/.test(lib)) return "mobile";
  if (/banque/.test(lib)) return "banque";
  return "autre";
}

export function journalPourFamille(famille: FamilleTreso): "CA" | "BQ" | "MM" | "OD" {
  if (famille === "caisse") return "CA";
  if (famille === "banque") return "BQ";
  if (famille === "mobile") return "MM";
  return "OD";
}

export function numeroContrepartieDepot(type: ContrepartieDepot): string {
  if (type === "fonds_propres") return "101000";
  if (type === "emprunt_161") return "161000";
  if (type === "bailleur_408") return "408000";
  return COMPTE_FONDS_ADMIN;
}

export function libelleContrepartieDepot(type: ContrepartieDepot): string {
  if (type === "fonds_propres") return "Fonds propres du projet (101000)";
  if (type === "emprunt_161") return "Emprunts et prêts reçus (161000)";
  if (type === "bailleur_408") {
    return "Bailleur — ressources à recevoir (408000)";
  }
  return `Fonds bailleur SYCEBNL (${COMPTE_FONDS_INVEST}/${COMPTE_FONDS_ADMIN})`;
}

/** Garantit les comptes clés SYCEBNL manquants (ex. 101000 absents en live). */
export async function ensureComptesTresorerieCles(creePar?: string | null) {
  const livre = await query<{ livre: string | null }>(
    `SELECT dinac_livre_courant() AS livre`
  );
  if (livre.rows[0]?.livre === "reel") {
    await query(
      `UPDATE comptes
       SET libelle = 'Caisse', type_compte = 'actif', sens_solde = 'debiteur',
           classe = 5, actif = TRUE, autorise_saisie = TRUE, modifie_le = NOW()
       WHERE numero = '531000'`
    );
    return;
  }
  const all = [
    ...COMPTES_CLES,
    ...COMPTES_PROJET_OFFICIELS.filter(
      (c) => !COMPTES_CLES.some((k) => k.numero === c.numero)
    ),
  ];
  for (const c of all) {
    await query(
      `INSERT INTO comptes (
         numero, libelle, classe, type_compte, sens_solde, cree_par,
         referentiel, autorise_saisie, compte_systeme, actif, devise
       ) VALUES ($1, $2, $3, $4, $5, $6, 'SYCEBNL', TRUE, TRUE, TRUE, 'CDF')
       ON CONFLICT (livre, numero) DO UPDATE SET
         actif = TRUE,
         autorise_saisie = CASE
           WHEN COALESCE(comptes.autorise_saisie, TRUE) = FALSE THEN FALSE
           ELSE TRUE
         END,
         referentiel = 'SYCEBNL',
         libelle = COALESCE(comptes.libelle, EXCLUDED.libelle),
         modifie_le = NOW()`,
      [
        c.numero,
        c.libelle,
        c.classe,
        c.type_compte,
        c.sens_solde,
        creePar || null,
      ]
    );
  }
  await query(
    `UPDATE comptes
     SET libelle = 'Caisse', type_compte = 'actif', sens_solde = 'debiteur',
         classe = 5, actif = TRUE, autorise_saisie = TRUE, modifie_le = NOW()
     WHERE numero = '531000'`
  );
}

export async function exerciceOuvertId(): Promise<string | null> {
  const ex = await query<{ id: string }>(
    `SELECT id FROM exercices_livre WHERE cloture = FALSE ORDER BY date_debut DESC LIMIT 1`
  );
  return ex.rows[0]?.id || null;
}

export async function listerSoldesTresorerie(
  exerciceId?: string | null
): Promise<CompteTresoSolde[]> {
  const eid = exerciceId === undefined ? await exerciceOuvertId() : exerciceId;
  const res = await query<{
    id: string;
    numero: string;
    libelle: string;
    classe: number;
    sens_solde: string;
    devise: string;
    total_debit: string;
    total_credit: string;
  }>(
    `SELECT c.id, c.numero, c.libelle, c.classe,
            COALESCE(c.sens_solde, 'debiteur') AS sens_solde,
            COALESCE(c.devise, 'CDF') AS devise,
            COALESCE(SUM(CASE WHEN e.id IS NULL THEN 0 ELSE l.debit END), 0)::text AS total_debit,
            COALESCE(SUM(CASE WHEN e.id IS NULL THEN 0 ELSE l.credit END), 0)::text AS total_credit
     FROM comptes c
     LEFT JOIN lignes_ecriture l ON l.compte_id = c.id
     LEFT JOIN ecritures e
       ON e.id = l.ecriture_id
      AND ($1::uuid IS NULL OR e.exercice_id = $1)
     WHERE c.actif = TRUE AND c.classe = 5
       AND COALESCE(c.autorise_saisie, TRUE) = TRUE
     GROUP BY c.id
     ORDER BY c.numero`,
    [eid]
  );

  return res.rows
    .filter((c) =>
      isCompteTresorerieDisponible({
        id: c.id,
        numero: c.numero,
        classe: Number(c.classe),
        sens_solde: c.sens_solde,
      })
    )
    .map((c) => {
      const solde = soldeDisponible(
        Number(c.total_debit || 0),
        Number(c.total_credit || 0),
        c.sens_solde
      );
      return {
        id: c.id,
        numero: c.numero,
        libelle: c.libelle,
        devise: c.devise,
        famille: familleTresorerie(c.numero, c.libelle),
        solde,
      };
    });
}

export async function resetSoldesTresorerie(opts: {
  utilisateurId: string;
  confirmation: string;
}): Promise<never> {
  void opts;
  throwHorsCanalJournal();
}

export async function creerRecuFonds(opts: {
  utilisateurId: string;
  destinationCompteId: string;
  contrepartie: ContrepartieDepot;
  montant: number;
  dateEcriture: string;
  devise?: DeviseCode | string;
  piece?: string;
  pieceJointeNom?: string;
  pieceJointeBase64?: string;
  libelle?: string;
  axeProjetId?: string;
  axeFondsId?: string;
  axeBailleurId?: string;
  ratioInvestissement?: number;
  montantInvestissement?: number;
  montantAdministration?: number;
}): Promise<never> {
  void opts;
  throwHorsCanalJournal();
}

export async function creerNeutralisationFondsAdmin(opts: {
  utilisateurId: string;
  montant: number;
  dateEcriture: string;
  piece?: string;
  libelle?: string;
  axeProjetId?: string;
  axeFondsId?: string;
  axeBailleurId?: string;
}): Promise<never> {
  void opts;
  throwHorsCanalJournal();
}

export async function creerRetourCaisseBanque(opts: {
  utilisateurId: string;
  caisseCompteId: string;
  banqueCompteId: string;
  montant: number;
  dateEcriture: string;
  piece?: string;
  pieceJointeNom?: string;
  pieceJointeBase64?: string;
  libelle?: string;
  axeProjetId?: string;
}): Promise<never> {
  void opts;
  throwHorsCanalJournal();
}

export async function creerAvanceLogisticien(opts: {
  utilisateurId: string;
  caisseCompteId: string;
  montant: number;
  dateEcriture: string;
  logisticienNom?: string;
  piece?: string;
  pieceJointeNom?: string;
  pieceJointeBase64?: string;
  libelle?: string;
  axeProjetId?: string;
  axeFondsId?: string;
  axeBailleurId?: string;
}): Promise<never> {
  void opts;
  throwHorsCanalJournal();
}

export async function creerRetourAvanceLogisticien(opts: {
  utilisateurId: string;
  caisseCompteId: string;
  chargeCompteId: string;
  montantDepense: number;
  montantRendu: number;
  dateEcriture: string;
  logisticienNom?: string;
  piece?: string;
  pieceJointeNom?: string;
  pieceJointeBase64?: string;
  libelle?: string;
  axeProjetId?: string;
  axeFondsId?: string;
  axeBailleurId?: string;
}): Promise<never> {
  void opts;
  throwHorsCanalJournal();
}

export async function listerComptesCharges() {
  const res = await query<{
    id: string;
    numero: string;
    libelle: string;
  }>(
    `SELECT id, numero, libelle FROM comptes
     WHERE actif = TRUE AND autorise_saisie = TRUE
       AND (classe = 6 OR type_compte = 'charge')
     ORDER BY numero`
  );
  return res.rows;
}

/** Diagnostic lecture seule (tests / scripts). */
export async function diagnosticTresorerie() {
  return withTransaction(async () => {
    const soldes = await listerSoldesTresorerie();
    return { soldes };
  });
}
