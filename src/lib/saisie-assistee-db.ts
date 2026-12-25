import { query } from "./db";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";
import { assertEcritureLivreAutorisee } from "./livres-contexte";
import { createEcritureEquilibree } from "./accounting";
import { assertLigneBudgetSaisie } from "./budget-saisie";
import { assertSaisieProjetBailleur } from "./projet-bailleurs";
import { assertEcriturePeriodeProjet } from "./projet-periode-db";
import { assertJournalAutorise } from "./droits-journaux";
import { assertProjetEcritureAutorise } from "./droits-projets";
import {
  canPayerPersonnelOrganisation,
  canValiderBrouillard,
  type Role,
} from "./roles";
import { porteARejouer, typeLigneEnregistre } from "./budget-saisie-regles";
import { CANAL_JOURNAL } from "./canal-journal";
import { savePieceJointeLocale } from "./pieces";
import { journalEnregistrementTreso, refusAchatCredit } from "./saisie-journal";
import { pieceEstAchatCredit, refusDateEcheanceAchat } from "./achat-credit-echeance";
import {
  pieceSalaireOrganisation,
  REFUS_POSE_PAIEMENT_ORGANISATION,
} from "./rh-personnel";
import {
  enregistrerEcheanceAchatCredit,
  lierEcheanceAchatValide,
  reglerEcheancesApresPaiement,
} from "./achat-credit-echeance-db";
import {
  dateIsoValide,
  datesAbonnementDues,
  journalInterneDepuisSaisie,
  lignesDepuisReleve,
  lignesExtourne,
  lignesValides,
  journalDepuisReleve,
  memeMontantsPiece,
  motifJustificatifRequis,
  prochaineDateAbonnement,
  type DeviseNative,
  type LigneAssistee,
  type PeriodiciteAbonnement,
  deviseNative,
  devisePropositionReleve,
} from "./saisie-assistee";

export type PieceAssistee = {
  journalCode: string;
  dateEcriture: string;
  piece?: string;
  libelle: string;
  lignes: LigneAssistee[];
  axeProjetId?: string;
  axeFondsId?: string;
  axeBailleurId?: string;
  budgetLigneId?: string;
  porteSaisie?: string;
  /** Extourne d’une pièce ancienne sans ligne : ne pas bloquer. */
  ligneBudgetFacultative?: boolean;
  motifAbsence?: string;
  pieceJointeNom?: string;
  pieceJointeBase64?: string;
  confirmerDoublon?: boolean;
  achatCredit?: boolean;
  dateEcheance?: string;
  ecritureChange?: boolean;
  ecritureReglement?: boolean;
  reglement?: {
    sens: "PAIEMENT" | "ENCAISSEMENT";
    compteContrepartieId: string;
    compteTresoId: string;
    montantObligation: number;
    deviseObligation: "CDF" | "USD";
    montantCdf: number;
    montantUsd: number;
  };
};

export class DoublonPieceError extends Error {
  doublon = true;
  constructor(message: string) {
    super(message);
    this.name = "DoublonPieceError";
  }
}

function familleJournal(code: string): string {
  return journalInterneDepuisSaisie(code);
}

function lireLignes(value: unknown): LigneAssistee[] {
  if (!Array.isArray(value)) return [];
  return value.map((raw) => {
    const l = raw as LigneAssistee;
    return {
      compteId: String(l.compteId || ""),
      compteNumero: l.compteNumero ? String(l.compteNumero) : undefined,
      libelle: l.libelle ? String(l.libelle) : undefined,
      debit: Number(l.debit || 0),
      credit: Number(l.credit || 0),
      devise: deviseNative(l.devise),
      tiersId: l.tiersId ? String(l.tiersId) : undefined,
      axeProjetId: l.axeProjetId ? String(l.axeProjetId) : undefined,
      budgetLigneId: l.budgetLigneId ? String(l.budgetLigneId) : undefined,
      taux_cdf: l.taux_cdf,
      montant_saisi: l.montant_saisi,
      devise_saisie: l.devise_saisie,
    };
  });
}

/** Complète les lignes du brouillard avec le numéro et la classe, pour reconnaître un salaire d’organisation. */
export async function completerComptesBrouillard<
  T extends { lignes?: unknown },
>(rows: T[]): Promise<T[]> {
  const ids = new Set<string>();
  for (const row of rows) {
    const lignes = Array.isArray(row.lignes) ? row.lignes : [];
    for (const raw of lignes) {
      const ligne = raw as { compteId?: string; compte_id?: string };
      const id = String(ligne.compteId || ligne.compte_id || "").trim();
      if (id) ids.add(id);
    }
  }
  if (!ids.size) return rows;
  const comptes = await query<{ id: string; numero: string; classe: number }>(
    `SELECT id::text, numero, classe FROM comptes WHERE id = ANY($1::uuid[])`,
    [[...ids]]
  );
  const parId = new Map(comptes.rows.map((c) => [c.id, c]));
  return rows.map((row) => ({
    ...row,
    lignes: (Array.isArray(row.lignes) ? row.lignes : []).map((raw) => {
      const ligne = raw as Record<string, unknown>;
      const compte = parId.get(String(ligne.compteId || ligne.compte_id || ""));
      return {
        ...ligne,
        compteNumero: ligne.compteNumero || compte?.numero,
        numero: ligne.numero || compte?.numero,
        classe: ligne.classe ?? compte?.classe,
      };
    }),
  }));
}

export async function carteComptes(): Promise<Map<string, string>> {
  const res = await query<{ id: string; numero: string }>(
    `SELECT id, numero FROM comptes WHERE actif = TRUE`
  );
  return new Map(res.rows.map((r) => [r.numero, r.id]));
}

export async function insererBrouillard(
  piece: PieceAssistee,
  opts: {
    origine: "manuel" | "modele" | "abonnement" | "lot" | "releve" | "extourne";
    origineId?: string;
    releveId?: string;
    utilisateurId: string;
  }
): Promise<string> {
  assertEcritureLivreAutorisee();
  await ensureSycebnlSchema();
  const journal = journalInterneDepuisSaisie(piece.journalCode);
  const auteur = await query<{ role: Role }>(
    `SELECT role FROM utilisateurs WHERE id = $1`,
    [opts.utilisateurId]
  );
  if (!auteur.rows[0]) throw new Error("UTILISATEUR_INCONNU");
  await assertJournalAutorise(opts.utilisateurId, auteur.rows[0].role, journal);
  const refus = lignesValides(piece.lignes);
  if (refus) throw new Error(refus);
  if (!piece.libelle.trim()) throw new Error("Le libellé est obligatoire.");
  if (!dateIsoValide(piece.dateEcriture)) throw new Error("La date de la pièce est obligatoire.");
  const idsComptes = [
    ...new Set(piece.lignes.map((l) => l.compteId).filter(Boolean)),
  ];
  const numerosComptes = idsComptes.length
    ? (
        await query<{ id: string; numero: string; classe: number }>(
          `SELECT id::text, numero, classe FROM comptes WHERE id = ANY($1::uuid[])`,
          [idsComptes]
        )
      ).rows
    : [];
  const parCompte = new Map(numerosComptes.map((c) => [c.id, c]));
  const salaireOrganisation = pieceSalaireOrganisation({
    axeProjetId: piece.axeProjetId,
    lignes: piece.lignes.map((l) => {
      const c = parCompte.get(l.compteId);
      return {
        numero: l.compteNumero || c?.numero,
        classe: c?.classe,
      };
    }),
  });
  if (!piece.axeProjetId && !salaireOrganisation) {
    throw new Error("Axe projet obligatoire sur chaque écriture.");
  }
  if (
    (opts.origine === "modele" || opts.origine === "abonnement" || opts.origine === "lot") &&
    !String(piece.budgetLigneId || "").trim()
  ) {
    throw new Error("Ligne budgétaire obligatoire sur chaque écriture.");
  }
  if (!salaireOrganisation) {
    await assertProjetEcritureAutorise(opts.utilisateurId, [
      piece.axeProjetId,
      ...piece.lignes.map((l) => l.axeProjetId),
    ]);
  } else if (!canPayerPersonnelOrganisation(auteur.rows[0].role)) {
    throw new Error(REFUS_POSE_PAIEMENT_ORGANISATION);
  } else if (
    String(piece.axeProjetId || "").trim() ||
    piece.lignes.some((l) => String(l.axeProjetId || "").trim())
  ) {
    throw new Error(
      "Le paiement du personnel de l’organisation n’est pas imputé à un projet."
    );
  }
  await assertSaisieProjetBailleur({
    axeProjetId: piece.axeProjetId,
    axeBailleurId: piece.axeBailleurId,
    exigerBailleur: true,
  });
  await assertEcriturePeriodeProjet({
    axeProjetId: piece.axeProjetId,
    dateEcriture: piece.dateEcriture,
    budgetLigneId: piece.budgetLigneId,
    lignes: piece.lignes.map((l) => ({
      compteId: l.compteId,
      debit: Number(l.debit || 0),
      credit: Number(l.credit || 0),
      axeProjetId: l.axeProjetId,
    })),
  });
  if (piece.achatCredit) {
    const ids = [...new Set(piece.lignes.map((l) => l.compteId).filter(Boolean))];
    const comptesAchat = ids.length
      ? await query<{ id: string; numero: string; classe: number }>(
          `SELECT id::text, numero, classe FROM comptes WHERE id = ANY($1::uuid[])`,
          [ids]
        )
      : { rows: [] };
    const refusAchat = refusAchatCredit(piece.lignes, comptesAchat.rows);
    if (refusAchat) throw new Error(refusAchat);
    const aTiers = piece.lignes.some((l) => Boolean(l.tiersId));
    const nomDansLibelle =
      /—\s*\S/.test(piece.libelle) ||
      piece.lignes.some((l) => /—\s*\S/.test(String(l.libelle || "")));
    if (!aTiers && !nomDansLibelle) {
      throw new Error("Choisir un fournisseur dans la liste, ou saisir le nom occasionnel.");
    }
    const refusDate = refusDateEcheanceAchat(piece.dateEcheance);
    if (refusDate) throw new Error(refusDate);
  }
  const ligneBudget = await assertLigneBudgetSaisie({
    axeProjetId: piece.axeProjetId,
    budgetLigneId: piece.budgetLigneId,
    lignes: piece.lignes,
    ligneFacultative: Boolean(piece.ligneBudgetFacultative),
    porteSaisie: piece.porteSaisie,
  });
  const porteEnregistree =
    piece.porteSaisie ||
    (piece.achatCredit
      ? "ACHAT"
      : piece.ecritureChange
        ? "CHANGE"
        : porteARejouer({ typeLigne: ligneBudget ? typeLigneEnregistre(ligneBudget) : null }));
  const justificatif = motifJustificatifRequis(piece);
  if (justificatif && opts.origine === "manuel") throw new Error(justificatif);
  if (piece.pieceJointeBase64 && piece.pieceJointeBase64.length > 2_800_000) {
    throw new Error("La pièce jointe dépasse la taille acceptée.");
  }
  if (!piece.confirmerDoublon && (opts.origine === "manuel" || opts.origine === "lot" || opts.origine === "modele" || opts.origine === "extourne")) {
    const doublon = await trouverDoublon(piece, journal);
    if (doublon) throw new DoublonPieceError(doublon);
  }
  const nomPiece = String(piece.pieceJointeNom || "").trim();
  const fichier = String(piece.pieceJointeBase64 || "").trim();
  const res = await query<{ id: string }>(
    `INSERT INTO brouillard_ecritures (
       origine, origine_id, journal_code, date_ecriture, piece, libelle, lignes,
       axe_projet_id, axe_fonds_id, axe_bailleur_id, budget_ligne_id, motif_absence, releve_id, cree_par,
       piece_jointe_nom, ecriture_change, ecriture_reglement, reglement, date_echeance, porte_saisie
     ) VALUES ($1,$2,$3,$4::date,$5,$6,$7::jsonb,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18::jsonb,$19::date,$20)
     RETURNING id`,
    [
      opts.origine,
      opts.origineId || null,
      journal,
      piece.dateEcriture,
      piece.piece || null,
      piece.libelle.trim(),
      JSON.stringify(
        piece.lignes.map((l) => ({
          ...l,
          compteNumero: l.compteNumero || parCompte.get(l.compteId)?.numero,
        }))
      ),
      piece.axeProjetId,
      piece.axeFondsId || null,
      piece.axeBailleurId || null,
      piece.budgetLigneId || null,
      nomPiece && fichier ? null : piece.motifAbsence || "Brouillard de saisie",
      opts.releveId || null,
      opts.utilisateurId,
      nomPiece && fichier ? nomPiece : null,
      Boolean(piece.ecritureChange),
      Boolean(piece.ecritureReglement),
      piece.reglement ? JSON.stringify(piece.reglement) : null,
      piece.achatCredit && piece.dateEcheance ? piece.dateEcheance : null,
      porteEnregistree,
    ]
  );
  const id = res.rows[0].id;
  if (piece.achatCredit && piece.dateEcheance) {
    await enregistrerEcheanceAchatCredit({
      dateEcheance: piece.dateEcheance,
      libelle: piece.libelle.trim(),
      lignes: piece.lignes,
      axeProjetId: piece.axeProjetId,
      budgetLigneId: piece.budgetLigneId,
      utilisateurId: opts.utilisateurId,
      brouillardId: id,
      dansLesLivres: false,
    });
  }
  if (nomPiece && fichier) {
    try {
      const chemin = savePieceJointeLocale(id, nomPiece, fichier);
      await query(`UPDATE brouillard_ecritures SET piece_jointe_chemin = $2 WHERE id = $1`, [id, chemin]);
    } catch {
      await query(`UPDATE brouillard_ecritures SET statut = 'abandonne' WHERE id = $1 AND statut = 'brouillon'`, [id]);
      throw new Error("La pièce jointe n’a pas pu être enregistrée.");
    }
  }
  return id;
}

async function trouverDoublon(piece: PieceAssistee, journal: string): Promise<string | null> {
  const libelle = piece.libelle.trim().toLowerCase();
  const famille = familleJournal(journal);
  const brouillon = await query<{ journal_code: string; lignes: unknown }>(
    `SELECT journal_code, lignes
     FROM brouillard_ecritures
     WHERE statut IN ('brouillon', 'en_cours')
       AND date_ecriture = $1::date
       AND lower(libelle) = $2`,
    [piece.dateEcriture, libelle]
  );
  for (const row of brouillon.rows) {
    if (familleJournal(row.journal_code) !== famille) continue;
    if (memeMontantsPiece(piece.lignes, lireLignes(row.lignes))) {
      return "Une pièce identique est déjà au brouillard : même date, même journal, même libellé et même montant. Confirmer pour la placer quand même.";
    }
  }
  const livres = await query<{ id: string; journal_code: string }>(
    `SELECT e.id::text, j.code AS journal_code
     FROM ecritures e
     JOIN journaux j ON j.id = e.journal_id
     WHERE e.date_ecriture = $1::date
       AND lower(e.libelle) = $2`,
    [piece.dateEcriture, libelle]
  );
  for (const row of livres.rows) {
    if (familleJournal(row.journal_code) !== famille) continue;
    const lignes = await query<{ debit: string; credit: string; devise: string | null; compte_id: string }>(
      `SELECT debit::text, credit::text, devise, compte_id::text
       FROM lignes_ecriture WHERE ecriture_id = $1`,
      [row.id]
    );
    const comparees = lignes.rows.map((l) => ({
      compteId: l.compte_id,
      debit: Number(l.debit || 0),
      credit: Number(l.credit || 0),
      devise: deviseNative(l.devise || "CDF"),
    }));
    if (memeMontantsPiece(piece.lignes, comparees)) {
      return "Une pièce identique est déjà dans les livres : même date, même journal, même libellé et même montant. Confirmer pour la placer quand même au brouillard.";
    }
  }
  return null;
}

export async function verifierLotSansDoublon(pieces: PieceAssistee[]): Promise<void> {
  const vus: { dateEcriture: string; journal: string; libelle: string; lignes: LigneAssistee[] }[] = [];
  for (const piece of pieces) {
    const journal = journalInterneDepuisSaisie(piece.journalCode);
    const doublon = await trouverDoublon(piece, journal);
    if (doublon) throw new DoublonPieceError(doublon);
    const libelle = piece.libelle.trim().toLowerCase();
    const famille = familleJournal(journal);
    const dansLeLot = vus.some(
      (deja) =>
        deja.dateEcriture === piece.dateEcriture &&
        familleJournal(deja.journal) === famille &&
        deja.libelle === libelle &&
        memeMontantsPiece(piece.lignes, deja.lignes)
    );
    if (dansLeLot) {
      throw new DoublonPieceError(
        "Le lot contient deux pièces identiques : même date, même journal, même libellé et même montant. Confirmer pour les placer quand même."
      );
    }
    vus.push({ dateEcriture: piece.dateEcriture, journal, libelle, lignes: piece.lignes });
  }
}

export async function abandonnerBrouillons(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await query(
    `UPDATE brouillard_ecritures
     SET statut = 'abandonne'
     WHERE id = ANY($1::uuid[]) AND statut = 'brouillon'`,
    [ids]
  );
}

export async function validerBrouillard(
  id: string,
  utilisateurId: string
): Promise<{ ecritureId: string; numero: number }> {
  await ensureSycebnlSchema();
  const res = await query<{
    id: string;
    journal_code: string;
    date_ecriture: string;
    piece: string | null;
    libelle: string;
    lignes: unknown;
    axe_projet_id: string | null;
    axe_fonds_id: string | null;
    axe_bailleur_id: string | null;
    budget_ligne_id: string | null;
    motif_absence: string | null;
    piece_jointe_nom: string | null;
    piece_jointe_chemin: string | null;
    statut: string;
    ecriture_change: boolean | null;
    ecriture_reglement: boolean | null;
    reglement: PieceAssistee["reglement"] | null;
    date_echeance: string | null;
    porte_saisie: string | null;
    origine: string;
  }>(
    `SELECT id, journal_code, date_ecriture::text, piece, libelle, lignes,
            axe_projet_id, axe_fonds_id, axe_bailleur_id, budget_ligne_id, motif_absence,
            piece_jointe_nom, piece_jointe_chemin, statut,
            ecriture_change, ecriture_reglement, reglement, date_echeance::text,
            porte_saisie, origine
     FROM brouillard_ecritures WHERE id = $1`,
    [id]
  );
  const row = res.rows[0];
  if (!row) throw new Error("Pièce de brouillard introuvable.");
  if (row.statut !== "brouillon") throw new Error("Cette pièce n’est plus au brouillard.");
  const auteur = await query<{ role: Role }>(
    `SELECT role FROM utilisateurs WHERE id = $1`,
    [utilisateurId]
  );
  if (!auteur.rows[0] || !canValiderBrouillard(auteur.rows[0].role)) {
    throw new Error(
      "La validation du brouillard est réservée à l’ordonnateur et au validateur."
    );
  }
  const lignes = lireLignes(row.lignes);
  const idsComptesSalaire = [
    ...new Set(lignes.map((l) => l.compteId).filter(Boolean)),
  ];
  const comptesSalaire = idsComptesSalaire.length
    ? (
        await query<{ id: string; numero: string; classe: number }>(
          `SELECT id::text, numero, classe FROM comptes WHERE id = ANY($1::uuid[])`,
          [idsComptesSalaire]
        )
      ).rows
    : [];
  const comptesSalaireParId = new Map(comptesSalaire.map((c) => [c.id, c]));
  const salaireOrganisation = pieceSalaireOrganisation({
    axeProjetId: row.axe_projet_id,
    lignes: lignes.map((l) => {
      const compte = comptesSalaireParId.get(l.compteId);
      return {
        numero: l.compteNumero || compte?.numero,
        classe: compte?.classe,
      };
    }),
  });
  if (salaireOrganisation) {
    if (!canPayerPersonnelOrganisation(auteur.rows[0].role)) {
      throw new Error(REFUS_POSE_PAIEMENT_ORGANISATION);
    }
    if (
      String(row.axe_projet_id || "").trim() ||
      lignes.some((l) => String(l.axeProjetId || "").trim())
    ) {
      throw new Error(
        "Le paiement du personnel de l’organisation n’est pas imputé à un projet."
      );
    }
  } else {
    await assertProjetEcritureAutorise(utilisateurId, [row.axe_projet_id]);
  }
  const prise = await query<{ id: string }>(
    `UPDATE brouillard_ecritures
     SET statut = 'en_cours'
     WHERE id = $1 AND statut = 'brouillon'
     RETURNING id`,
    [id]
  );
  if (!prise.rows[0]) throw new Error("Cette pièce n’est plus au brouillard.");
  try {
    const idsAchat = [...new Set(lignes.map((l) => l.compteId).filter(Boolean))];
    const comptesAchat = idsAchat.length
      ? (
          await query<{ id: string; numero: string; classe: number }>(
            `SELECT id::text, numero, classe FROM comptes WHERE id = ANY($1::uuid[])`,
            [idsAchat]
          )
        ).rows
      : [];
    if (pieceEstAchatCredit(lignes, comptesAchat)) {
      const refusAchat = refusAchatCredit(lignes, comptesAchat);
      if (refusAchat) throw new Error(refusAchat);
      if (!row.date_echeance) {
        throw new Error(refusDateEcheanceAchat("") || "La date d’échéance est obligatoire pour un achat à crédit.");
      }
    }
    await assertEcriturePeriodeProjet({
      axeProjetId: row.axe_projet_id,
      dateEcriture: row.date_ecriture,
      budgetLigneId: row.budget_ligne_id,
      lignes: lignes.map((l) => ({
        compteId: l.compteId,
        debit: Number(l.debit || 0),
        credit: Number(l.credit || 0),
        axeProjetId: l.axeProjetId,
      })),
    });
    const achat = pieceEstAchatCredit(lignes, comptesAchat);
    const horsBudgetExtourne = row.origine === "extourne" && !row.budget_ligne_id;
    let typeLigne: string | null = null;
    if (row.budget_ligne_id) {
      const ligne = await query<{
        type_ligne: string | null;
        compte_prefixe: string | null;
      }>(
        `SELECT type_ligne, compte_prefixe FROM budget_lignes WHERE id = $1`,
        [row.budget_ligne_id]
      );
      typeLigne = ligne.rows[0] ? typeLigneEnregistre(ligne.rows[0]) : null;
    }
    const porte = porteARejouer({
      porteSaisie: row.porte_saisie,
      achatCredit: achat,
      ecritureReglement: Boolean(row.ecriture_reglement),
      sensReglement: row.reglement?.sens,
      ecritureChange: Boolean(row.ecriture_change),
      typeLigne,
    });
    if (!porte && !horsBudgetExtourne) {
      throw new Error(
        "Porte de saisie absente. Replacez la pièce au brouillard pour rejouer le contrôle Ressource / Dépense."
      );
    }
    await assertLigneBudgetSaisie({
      axeProjetId: row.axe_projet_id || undefined,
      budgetLigneId: row.budget_ligne_id || undefined,
      lignes,
      ligneFacultative: horsBudgetExtourne,
      porteSaisie: !porte || porte === "CHANGE" ? undefined : porte,
    });
    const journalCode = await journalLivres(row.journal_code, lignes);
    const created = await createEcritureEquilibree({
      canal: CANAL_JOURNAL,
      journalCode,
      dateEcriture: row.date_ecriture,
      piece: row.piece || undefined,
      libelle: row.libelle,
      lignes: lignes.map((l) => ({
        compteId: l.compteId,
        libelle: l.libelle,
        debit: l.debit,
        credit: l.credit,
        devise: l.devise,
        tiersId: l.tiersId,
        axeProjetId: l.axeProjetId,
        budgetLigneId: l.budgetLigneId || row.budget_ligne_id || undefined,
        taux_cdf: l.taux_cdf,
        montant_saisi: l.montant_saisi,
        devise_saisie: l.devise_saisie,
      })),
      utilisateurId,
      ecritureChange: Boolean(row.ecriture_change),
      ecritureReglement: Boolean(row.ecriture_reglement),
      reglement: row.reglement || undefined,
      axeProjetId: row.axe_projet_id || undefined,
      axeFondsId: row.axe_fonds_id || undefined,
      axeBailleurId: row.axe_bailleur_id || undefined,
      budgetLigneId: row.budget_ligne_id || undefined,
      porteSaisie: !porte || porte === "CHANGE" ? undefined : porte,
      requireBudgetLigne: !horsBudgetExtourne,
      horsBudget: horsBudgetExtourne,
      conserverComptesHistoriques: row.origine === "extourne",
      pieceJustifieeAbsence: !row.piece_jointe_nom,
      motifAbsencePiece: row.piece_jointe_nom ? undefined : row.motif_absence || "Brouillard de saisie",
      pieceJointeNom: row.piece_jointe_nom || undefined,
      pieceJointeChemin: row.piece_jointe_chemin || undefined,
    });
    await query(
      `UPDATE brouillard_ecritures
       SET statut = 'valide', ecriture_id = $2
       WHERE id = $1 AND statut = 'en_cours'`,
      [id, created.id]
    );
    if (row.date_echeance) {
      await enregistrerEcheanceAchatCredit({
        dateEcheance: row.date_echeance,
        libelle: row.libelle,
        lignes,
        axeProjetId: row.axe_projet_id || undefined,
        budgetLigneId: row.budget_ligne_id || undefined,
        utilisateurId,
        brouillardId: id,
        ecritureId: created.id,
        dansLesLivres: true,
      });
      await lierEcheanceAchatValide(id, created.id);
    }
    await reglerEcheancesApresPaiement({
      lignes,
      libelle: row.libelle,
    });
    return { ecritureId: created.id, numero: created.numero };
  } catch (e) {
    await query(
      `UPDATE brouillard_ecritures
       SET statut = 'brouillon'
       WHERE id = $1 AND statut = 'en_cours' AND ecriture_id IS NULL`,
      [id]
    );
    throw e;
  }
}

/** TR n’existe pas en base : OI s’enregistre en BQ, CA ou MM selon le compte. */
async function journalLivres(journalCode: string, lignes: LigneAssistee[]): Promise<string> {
  const interne = journalInterneDepuisSaisie(journalCode);
  if (interne && interne !== "TR" && interne !== "SORTIE" && interne !== "ENTREE") {
    return interne;
  }
  const ids = [...new Set(lignes.map((l) => l.compteId).filter(Boolean))];
  if (ids.length === 0) {
    throw new Error("Choisir la caisse, la banque ou le mobile money.");
  }
  const comptes = await query<{ numero: string; libelle: string }>(
    `SELECT numero, libelle FROM comptes WHERE id = ANY($1::uuid[])`,
    [ids]
  );
  for (const compte of comptes.rows) {
    const journal = journalEnregistrementTreso(compte.numero, compte.libelle);
    if (journal) return journal;
  }
  throw new Error("Choisir la caisse, la banque ou le mobile money.");
}

export async function genererAbonnementsDus(
  utilisateurId: string,
  aujourdhui: string
): Promise<number> {
  await ensureSycebnlSchema();
  const res = await query<{
    id: string;
    libelle: string;
    journal_code: string;
    periodicite: PeriodiciteAbonnement;
    date_prochaine: string;
    date_fin: string | null;
    lignes: unknown;
    axe_projet_id: string | null;
    axe_fonds_id: string | null;
    axe_bailleur_id: string | null;
    budget_ligne_id: string | null;
    motif_absence: string | null;
  }>(
    `SELECT id, libelle, journal_code, periodicite, date_prochaine::text,
            date_fin::text, lignes, axe_projet_id, axe_fonds_id, axe_bailleur_id, budget_ligne_id, motif_absence
     FROM abonnements_ecriture
     WHERE actif = TRUE AND date_prochaine <= $1::date`,
    [aujourdhui]
  );
  let crees = 0;
  const auteur = await query<{ role: Role }>(
    `SELECT role FROM utilisateurs WHERE id = $1`,
    [utilisateurId]
  );
  if (!auteur.rows[0]) throw new Error("UTILISATEUR_INCONNU");
  for (const abo of res.rows) {
    try {
      await assertJournalAutorise(utilisateurId, auteur.rows[0].role, abo.journal_code);
    } catch {
      continue;
    }
    const dates = datesAbonnementDues({
      dateProchaine: abo.date_prochaine,
      dateFin: abo.date_fin,
      periodicite: abo.periodicite,
      aujourdhui,
    });
    if (!abo.budget_ligne_id) continue;
    for (const date of dates) {
      const deja = await query<{ id: string }>(
        `SELECT id FROM brouillard_ecritures
         WHERE origine = 'abonnement' AND origine_id = $1 AND date_ecriture = $2::date
           AND statut <> 'abandonne'`,
        [abo.id, date]
      );
      if (deja.rows[0]) continue;
      await insererBrouillard(
        {
          journalCode: abo.journal_code,
          dateEcriture: date,
          libelle: abo.libelle,
          lignes: lireLignes(abo.lignes),
          axeProjetId: abo.axe_projet_id || undefined,
          axeFondsId: abo.axe_fonds_id || undefined,
          axeBailleurId: abo.axe_bailleur_id || undefined,
          budgetLigneId: abo.budget_ligne_id,
          motifAbsence: abo.motif_absence || "Abonnement comptable",
        },
        { origine: "abonnement", origineId: abo.id, utilisateurId }
      );
      crees += 1;
    }
    if (dates.length > 0) {
      const suivante = prochaineDateAbonnement(
        dates[dates.length - 1],
        abo.periodicite
      );
      await query(
        `UPDATE abonnements_ecriture SET date_prochaine = $2::date WHERE id = $1`,
        [abo.id, suivante]
      );
    }
  }
  return crees;
}

export async function proposerReleve(opts: {
  releveId: string;
  compteContrepartieId: string;
  devise: DeviseNative;
  axeProjetId: string;
  budgetLigneId: string;
  utilisateurId: string;
}): Promise<string> {
  await ensureSycebnlSchema();
  const res = await query<{
    id: string;
    date_operation: string;
    libelle: string;
    montant: string;
    devise: string | null;
    compte_id: string | null;
  }>(
    `SELECT r.id, r.date_operation::text, r.libelle, r.montant::text, r.devise, b.compte_id
     FROM releves_bancaires r
     JOIN comptes_bancaires b ON b.id = r.compte_bancaire_id
     WHERE r.id = $1`,
    [opts.releveId]
  );
  const row = res.rows[0];
  if (!row) throw new Error("Ligne de relevé introuvable.");
  if (!row.compte_id) throw new Error("Ce compte bancaire n’est pas relié au plan.");
  if (!opts.compteContrepartieId) throw new Error("Choisir le compte de contrepartie.");
  if (!opts.axeProjetId) throw new Error("Axe projet obligatoire sur chaque écriture.");
  const montant = Number(row.montant || 0);
  const devise = devisePropositionReleve(row.devise, opts.devise);
  const lignes = lignesDepuisReleve({
    montant,
    devise,
    compteBanqueId: row.compte_id,
    compteContrepartieId: opts.compteContrepartieId,
    libelle: row.libelle,
  });
  return insererBrouillard(
    {
      journalCode: journalDepuisReleve(montant),
      dateEcriture: row.date_operation,
      libelle: row.libelle,
      lignes,
      axeProjetId: opts.axeProjetId,
      budgetLigneId: opts.budgetLigneId,
      motifAbsence: "Proposition depuis le relevé bancaire",
    },
    {
      origine: "releve",
      releveId: row.id,
      utilisateurId: opts.utilisateurId,
    }
  );
}

/** Prépare l’inverse d’une pièce déjà dans les livres. Rien n’est écrit tant que le brouillard n’est pas validé. */
export async function preparerExtourne(
  ecritureId: string,
  dateEcriture: string,
  utilisateurId: string
): Promise<string> {
  await ensureSycebnlSchema();
  if (!dateIsoValide(dateEcriture)) throw new Error("La date de l’extourne est obligatoire.");
  const piece = await query<{
    id: string;
    numero: number;
    journal_code: string;
    libelle: string;
    piece: string | null;
  }>(
    `SELECT e.id::text, e.numero, j.code AS journal_code, e.libelle, e.piece
     FROM ecritures e
     JOIN journaux j ON j.id = e.journal_id
     WHERE e.id = $1`,
    [ecritureId]
  );
  const row = piece.rows[0];
  if (!row) throw new Error("Pièce introuvable.");
  const deja = await query<{ id: string }>(
    `SELECT id FROM brouillard_ecritures
     WHERE origine = 'extourne' AND origine_id = $1 AND statut IN ('brouillon', 'en_cours', 'valide')`,
    [row.id]
  );
  if (deja.rows[0]) throw new Error("Cette pièce a déjà une extourne.");
  const lignes = await query<{
    compte_id: string;
    libelle: string | null;
    debit: string;
    credit: string;
    devise: string | null;
    tiers_id: string | null;
    axe_projet_id: string | null;
    axe_fonds_id: string | null;
    axe_bailleur_id: string | null;
    budget_ligne_id: string | null;
  }>(
    `SELECT compte_id::text, libelle, debit::text, credit::text, devise, tiers_id::text,
            axe_projet_id::text, axe_fonds_id::text, axe_bailleur_id::text,
            budget_ligne_id::text
     FROM lignes_ecriture WHERE ecriture_id = $1 ORDER BY id`,
    [row.id]
  );
  if (lignes.rows.length < 2) throw new Error("Cette pièce n’a pas assez de lignes pour une extourne.");
  const projet = lignes.rows.find((l) => l.axe_projet_id)?.axe_projet_id;
  if (!projet) throw new Error("Axe projet obligatoire sur chaque écriture.");
  const budgetLigneId =
    lignes.rows.find((l) => l.budget_ligne_id)?.budget_ligne_id || undefined;
  return insererBrouillard(
    {
      journalCode: row.journal_code,
      dateEcriture,
      piece: row.piece || undefined,
      libelle: `Extourne de la pièce n° ${row.numero}`,
      lignes: lignesExtourne(
        lignes.rows.map((l) => ({
          compteId: l.compte_id,
          libelle: l.libelle || undefined,
          debit: Number(l.debit || 0),
          credit: Number(l.credit || 0),
          devise: deviseNative(l.devise || "CDF"),
          tiersId: l.tiers_id || undefined,
        }))
      ),
      axeProjetId: projet,
      axeFondsId: lignes.rows.find((l) => l.axe_fonds_id)?.axe_fonds_id || undefined,
      axeBailleurId: lignes.rows.find((l) => l.axe_bailleur_id)?.axe_bailleur_id || undefined,
      budgetLigneId,
      ligneBudgetFacultative: !budgetLigneId,
      motifAbsence: "Extourne préparée au brouillard",
    },
    { origine: "extourne", origineId: row.id, utilisateurId }
  );
}
