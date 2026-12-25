import { query, withAdvisoryLock, withTransaction } from "./db";
import { getCurrentUser } from "./auth";
import { assertJournalAutorise } from "./droits-journaux";
import {
  assertProjetEcritureAutorise,
  ecritureVisiblePourProjets,
  idsProjetsRestriction,
  sqlLigneProjetAutorise,
  sqlPieceProjetAutorise,
} from "./droits-projets";
import { canPayerPersonnelOrganisation, type Role } from "./roles";
import { assertCanalJournal, type CanalEcriture } from "./canal-journal";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";
import { assertEcritureLivreAutorisee } from "./livres-contexte";
import { assertLigneBudgetSaisie } from "./budget-saisie";
import { assertSaisieProjetBailleur } from "./projet-bailleurs";
import { assertEcriturePeriodeProjet } from "./projet-periode-db";
import {
  isBalanced as sycebnlIsBalanced,
  roundMoney as sycebnlRoundMoney,
  validateEcritureSycebnl,
} from "./sycebnl-rules.js";
import { savePieceJointeLocale } from "./pieces";
import { refusAchatCredit, refusOperationDiverse } from "./saisie-journal";
import { pieceEstAchatCredit } from "./achat-credit-echeance";
import {
  pieceSalaireOrganisation,
  REFUS_POSE_PAIEMENT_ORGANISATION,
} from "./rh-personnel";
import {
  getTauxAchatUsd,
  getTauxDirectionUsd,
  getTauxVenteUsd,
} from "./taux-change";
import {
  buildLignesReglement,
  estContrepartieSalaire,
  isBalancedNatifParDevise,
  normalizeDevise,
  usdPourCouvrirCdf,
  type DeviseCode,
  type SensReglement,
} from "./currency";
import {
  controlerFondsPrealables,
  messageFondsInsuffisants,
} from "./fonds-prealables";
import {
  deviseLigneEffective,
  isCompteParent,
  isCompteTresoMultiDevise,
} from "./compte-hierarchie";
import { resolveComptePourDevise } from "./compte-hierarchie-db";
import {
  COMPTE_POSITION_CDF,
  COMPTE_POSITION_CDF_LEGACY,
  COMPTE_POSITION_USD,
  COMPTE_POSITION_USD_LEGACY,
  compteDansArbreOfficiel,
  correspondanceCompteEcarte,
  estPositionChangeOfficielleOuLegacy,
} from "./sycebnl-plan-lock";
import {
  assurerComptesOfficielsRemplacement,
  resoudreCompteNouvelleSaisie,
} from "./sycebnl-plan-ensure";
import { pieceReevaluation } from "./cloture-exercice";
import {
  COMPTE_FONDS_ADMIN,
  COMPTE_QUOTE_PART_ADMIN,
} from "./sycebnl-projet";
import {
  controlerFondsProjetApresPiece,
  getSoldesFondsParProjets,
  impactPieceFondsProjet,
  messageFondsProjetInsuffisants,
} from "./projet-fonds";
import { assertEngagementAvantFonds } from "./engagement-avant-fonds-db";
import {
  montantsReglementAuto,
  ouvrirChangeSurPiece,
} from "./change-auto";

function isChargeAmortNumero(numero: string) {
  return /^68/.test(String(numero || "")) || /^69/.test(String(numero || ""));
}

export type LigneSaisie = {
  compteId: string;
  libelle?: string;
  debit: number;
  credit: number;
  tiersId?: string;
  devise?: string;
  taux_cdf?: number;
  montant_saisi?: number;
  devise_saisie?: string;
  /** Projet d’origine de la ligne. Sinon, le projet de la pièce. */
  axeProjetId?: string;
  budgetLigneId?: string;
};

export function roundMoney(n: number) {
  return sycebnlRoundMoney(n) as number;
}

export function isBalanced(lignes: LigneSaisie[]) {
  return Boolean(sycebnlIsBalanced(lignes));
}

export async function createEcritureEquilibree(input: {
  journalCode: string;
  dateEcriture: string;
  piece?: string;
  libelle: string;
  lignes: LigneSaisie[];
  utilisateurId: string;
  pieceJustifieeAbsence?: boolean;
  motifAbsencePiece?: string;
  axeProjetId?: string;
  axeFondsId?: string;
  axeBailleurId?: string;
  budgetLigneId?: string;
  porteSaisie?: string;
  /** Saisie utilisateur : la ligne budgétaire est obligatoire. */
  requireBudgetLigne?: boolean;
  pieceJointeNom?: string;
  pieceJointeBase64?: string;
  pieceJointeChemin?: string;
  /** Évite la récursion sur l’OD de neutralisation 462→702. */
  skipAutoNeutralisation?: boolean;
  /** Écriture de change USD↔CDF (taux admin) — pièce mixte de conversion interne. */
  ecritureChange?: boolean;
  /**
   * Règlement salaire / fournisseur / autre paiement ou encaissement
   * dans l’autre devise ou mixte, au taux direction, sans 776.
   */
  ecritureReglement?: boolean;
  reglement?: {
    sens: SensReglement;
    compteContrepartieId: string;
    compteTresoId: string;
    montantObligation: number;
    deviseObligation: DeviseCode;
    montantCdf: number;
    montantUsd: number;
  };
  /** Seul le canal journal (saisie / sync de la même saisie) est accepté. */
  canal: CanalEcriture;
  /**
   * Reports à-nouveaux : reprend les soldes de bilan tels quels,
   * sans garde de fonds ni neutralisation 462→702.
   */
  reportsAnouveau?: boolean;
  /**
   * Réévaluation des devises : contrevaleur CDF seulement.
   * Le solde USD reste en USD. Journaux encore ouverts.
   */
  reevaluationDevises?: boolean;
  /** Pièces de clôture de projet : période encore contrôlée, projet pas encore marqué clos. */
  clotureProjet?: boolean;
  /**
   * Extourne, reports et réévaluation : conserver les comptes historiques
   * déjà postés, sans les reporter vers le compte officiel.
   */
  conserverComptesHistoriques?: boolean;
  /**
   * Pièce système hors exécution budgétaire : reports, réévaluation,
   * clôture, quote-part, écart de lettrage sans ligne unique.
   * Elle n’entre pas dans le réalisé d’une ligne.
   */
  horsBudget?: boolean;
  /**
   * Exercice cible des reports à-nouveaux, encore fermé tant que
   * les reports ne sont pas tous écrits.
   */
  exerciceId?: string;
}) {
  assertCanalJournal(input.canal);
  assertEcritureLivreAutorisee();
  await ensureSycebnlSchema();
  const auteur = await query<{ role: Role }>(
    `SELECT role FROM utilisateurs WHERE id = $1`,
    [input.utilisateurId]
  );
  if (!auteur.rows[0]) throw new Error("UTILISATEUR_INCONNU");
  if (!input.reportsAnouveau && !input.reevaluationDevises) {
    await assertJournalAutorise(
      input.utilisateurId,
      auteur.rows[0].role,
      input.journalCode
    );
  }
  if (!input.reportsAnouveau && !input.reevaluationDevises && !input.clotureProjet) {
    const idsComptesPose = [
      ...new Set(
        (input.lignes || []).map((l) => String(l.compteId || "")).filter(Boolean)
      ),
    ];
    const comptesPose = idsComptesPose.length
      ? (
          await query<{ id: string; numero: string; classe: number }>(
            `SELECT id::text, numero, classe FROM comptes WHERE id = ANY($1::uuid[])`,
            [idsComptesPose]
          )
        ).rows
      : [];
    const comptesPoseParId = new Map(comptesPose.map((c) => [c.id, c]));
    const salaireOrganisationPose = pieceSalaireOrganisation({
      axeProjetId: input.axeProjetId,
      lignes: (input.lignes || []).map((l) => {
        const compte = comptesPoseParId.get(String(l.compteId || ""));
        return { numero: compte?.numero, classe: compte?.classe };
      }),
    });
    const ligneAvecProjet = (input.lignes || []).some((l) =>
      String(l.axeProjetId || "").trim()
    );
    if (salaireOrganisationPose) {
      if (String(input.axeProjetId || "").trim() || ligneAvecProjet) {
        throw new Error(
          "Le paiement du personnel de l’organisation n’est pas imputé à un projet."
        );
      }
      if (!canPayerPersonnelOrganisation(auteur.rows[0].role)) {
        throw new Error(REFUS_POSE_PAIEMENT_ORGANISATION);
      }
    } else {
      await assertProjetEcritureAutorise(input.utilisateurId, [
        input.axeProjetId,
        ...(input.lignes || []).map((l) => l.axeProjetId),
      ]);
    }
  }
  const poster = () => withTransaction(async (q) => {
    const exercice =
      (input.reportsAnouveau || input.reevaluationDevises) && input.exerciceId
      ? await q<{
          id: string;
          date_debut: string;
          date_fin: string;
          code: string;
          journaux_clotures: boolean;
        }>(
          `SELECT id, date_debut::text, date_fin::text, code,
                  COALESCE(journaux_clotures, FALSE) AS journaux_clotures
           FROM exercices_livre WHERE id = $1`,
          [input.exerciceId]
        )
      : await q<{
          id: string;
          date_debut: string;
          date_fin: string;
          code: string;
          journaux_clotures: boolean;
        }>(
          `SELECT id, date_debut::text, date_fin::text, code,
                  COALESCE(journaux_clotures, FALSE) AS journaux_clotures
           FROM exercices_livre WHERE cloture = FALSE ORDER BY date_debut DESC LIMIT 1`
        );
    if (!exercice.rows[0]) throw new Error("AUCUN_EXERCICE");
    if (exercice.rows[0].journaux_clotures && !input.reportsAnouveau) {
      throw new Error("JOURNAUX_CLOTURES");
    }

    let tauxUsdReglementJour = 0;
    const dateEcriture = String(input.dateEcriture || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateEcriture)) {
      throw new Error("DATE_INVALIDE");
    }
    const ex = exercice.rows[0];
    if (dateEcriture < ex.date_debut || dateEcriture > ex.date_fin) {
      throw new Error(
        `DATE_HORS_EXERCICE:${ex.code}:${ex.date_debut}:${ex.date_fin}`
      );
    }

    if (!input.reportsAnouveau && !input.reevaluationDevises) {
      await assertSaisieProjetBailleur({
        axeProjetId: input.axeProjetId,
        axeBailleurId: input.axeBailleurId,
        exigerBailleur: Boolean(input.requireBudgetLigne),
      });
      await assertEcriturePeriodeProjet({
        axeProjetId: input.axeProjetId,
        dateEcriture,
        budgetLigneId: input.budgetLigneId,
        lignes: (input.lignes || []).map((l) => ({
          compteId: l.compteId,
          debit: Number(l.debit || 0),
          credit: Number(l.credit || 0),
          axeProjetId: l.axeProjetId,
        })),
        clotureProjet: Boolean(input.clotureProjet),
      });
    }

    let lignesSource = input.lignes;
    await assurerComptesOfficielsRemplacement(q);
    const ids478Auto = await q<{ id: string; numero: string }>(
      `SELECT id, numero FROM comptes
       WHERE numero IN ('478600', '479700', '478100', '478200') AND actif = TRUE`
    );
    const id478100Auto =
      ids478Auto.rows.find((c) => c.numero === COMPTE_POSITION_USD)?.id ||
      ids478Auto.rows.find((c) => c.numero === COMPTE_POSITION_USD_LEGACY)?.id;
    const id478200Auto =
      ids478Auto.rows.find((c) => c.numero === COMPTE_POSITION_CDF)?.id ||
      ids478Auto.rows.find((c) => c.numero === COMPTE_POSITION_CDF_LEGACY)?.id;

    async function soldesTresoCompte(compteId: string) {
      const soldes = await q<{ devise: string; solde: string }>(
        `SELECT COALESCE(NULLIF(l.devise, ''), 'CDF') AS devise,
                (
                  COALESCE(SUM(CASE WHEN e.id IS NULL THEN 0 ELSE l.debit END), 0)
                  - COALESCE(SUM(CASE WHEN e.id IS NULL THEN 0 ELSE l.credit END), 0)
                )::text AS solde
         FROM comptes c
         LEFT JOIN lignes_ecriture l ON l.compte_id = c.id
         LEFT JOIN ecritures e ON e.id = l.ecriture_id AND e.exercice_id = $1
         WHERE c.id = $2
         GROUP BY COALESCE(NULLIF(l.devise, ''), 'CDF')`,
        [ex.id, compteId]
      );
      let cdf = 0;
      let usd = 0;
      for (const row of soldes.rows) {
        if (normalizeDevise(row.devise) === "USD") usd = Number(row.solde || 0);
        else cdf = Number(row.solde || 0);
      }
      return { cdf, usd };
    }

    async function disponiblesProjetPiece() {
      if (!input.axeProjetId) {
        return { cdf: 0, usd: 0, controler: false };
      }
      const soldes = await getSoldesFondsParProjets(ex.id);
      const natif = soldes[input.axeProjetId]?.natif;
      return {
        cdf: Number(natif?.disponibleCdf || 0),
        usd: Number(natif?.disponibleUsd || 0),
        controler: true,
      };
    }

    if (input.ecritureReglement) {
      if (!input.reglement) throw new Error("REGLEMENT_INCOMPLET");
      const idsDemandes = [
        String(input.reglement.compteContrepartieId || "").trim(),
        String(input.reglement.compteTresoId || "").trim(),
      ];
      if (idsDemandes.some((id) => !id) || idsDemandes[0] === idsDemandes[1]) {
        throw new Error("REGLEMENT_INCOMPLET");
      }
      let planDemandes: { rows: { id: string; actif: boolean }[] };
      try {
        planDemandes = await q<{ id: string; actif: boolean }>(
          `SELECT id, actif FROM comptes WHERE id = ANY($1::uuid[])`,
          [idsDemandes]
        );
      } catch {
        throw new Error("COMPTE_HORS_PLAN");
      }
      if (
        planDemandes.rows.length !== 2 ||
        planDemandes.rows.some((c) => c.actif === false)
      ) {
        throw new Error("COMPTE_HORS_PLAN");
      }
      if (!id478100Auto || !id478200Auto) throw new Error("COMPTES_CHANGE_MANQUANTS");
      const contreSalaire = await q<{ numero: string; classe: number }>(
        `SELECT numero, classe FROM comptes WHERE id = $1`,
        [input.reglement.compteContrepartieId]
      );
      const paiementSalaire =
        input.reglement.sens === "PAIEMENT" &&
        estContrepartieSalaire(contreSalaire.rows[0]?.numero);
      let tauxReglement = 0;
      if (paiementSalaire) {
        const tv = await getTauxVenteUsd(dateEcriture);
        if (!(tv && tv > 0)) throw new Error("TAUX_MANQUANT");
        tauxReglement = tv;
      } else {
        const tauxDir = await getTauxDirectionUsd(dateEcriture);
        if (!(tauxDir && tauxDir > 0)) throw new Error("TAUX_MANQUANT");
        tauxReglement = tauxDir;
      }
      tauxUsdReglementJour = tauxReglement;
      let montantCdf = Number(input.reglement.montantCdf || 0);
      let montantUsd = Number(input.reglement.montantUsd || 0);
      if (
        paiementSalaire &&
        input.reglement.deviseObligation === "CDF"
      ) {
        const couverture = usdPourCouvrirCdf(
          input.reglement.montantObligation,
          tauxReglement
        );
        montantUsd = couverture.montantUsd;
        montantCdf = couverture.residuCdf;
      } else {
        const memeDeviseReglement =
          (input.reglement.deviseObligation === "CDF" && !(montantUsd > 0.009)) ||
          (input.reglement.deviseObligation === "USD" && !(montantCdf > 0.009));
        if (input.reglement.sens === "PAIEMENT" && memeDeviseReglement) {
          const soldesTreso = await soldesTresoCompte(input.reglement.compteTresoId);
          const projet = await disponiblesProjetPiece();
          const classeContre = Number(contreSalaire.rows[0]?.classe || 0);
          const choisi = montantsReglementAuto({
            sens: "PAIEMENT",
            deviseObligation: input.reglement.deviseObligation,
            montantObligation: input.reglement.montantObligation,
            tauxDirectionUsd: tauxReglement,
            soldeTresoCdf: soldesTreso.cdf,
            soldeTresoUsd: soldesTreso.usd,
            disponibleProjetCdf: projet.cdf,
            disponibleProjetUsd: projet.usd,
            controlerFondsProjet:
              projet.controler && (classeContre === 2 || classeContre === 6),
          });
          montantCdf = choisi.montantCdf;
          montantUsd = choisi.montantUsd;
        }
      }
      const built = buildLignesReglement({
        compteContrepartieId: input.reglement.compteContrepartieId,
        compteTresoId: input.reglement.compteTresoId,
        compteChangeUsdId: id478100Auto,
        compteChangeCdfId: id478200Auto,
        sens: input.reglement.sens,
        montantObligation: input.reglement.montantObligation,
        deviseObligation: input.reglement.deviseObligation,
        montantCdf,
        montantUsd,
        tauxDirectionUsd: tauxReglement,
        libelle: input.libelle,
      });
      lignesSource = built.lignes.map((l) => {
        const saisie = input.lignes.find((x) => x.compteId === l.compteId);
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
        };
      });
    }

    const journal = await q<{ id: string; code: string; type_journal: string }>(
      `SELECT id, code, type_journal FROM journaux WHERE code = $1`,
      [input.journalCode]
    );
    if (!journal.rows[0]) throw new Error("JOURNAL_INCONNU");

    // Parent structurel (sans saisie) → sous-compte ; trésorerie MULTI = même compte.
    const lignesResolues: LigneSaisie[] = [];
    for (const l of lignesSource) {
      const peek = await q<{
        id: string;
        numero: string;
        devise: string | null;
        autorise_saisie: boolean;
        parent_id: string | null;
        classe: number;
      }>(
        `SELECT id, numero, devise,
                COALESCE(autorise_saisie, TRUE) AS autorise_saisie,
                parent_id, classe
         FROM comptes WHERE id = $1`,
        [l.compteId]
      );
      const raw = peek.rows[0];
      if (raw && isCompteParent(raw)) {
        const deviseLigne = normalizeDevise(
          l.devise || l.devise_saisie || "CDF"
        );
        const feuille = await resolveComptePourDevise(l.compteId, deviseLigne);
        lignesResolues.push({
          ...l,
          compteId: feuille.id,
          devise: deviseLigne,
        });
      } else {
        lignesResolues.push(l);
      }
    }

    const conserverHistorique =
      Boolean(input.conserverComptesHistoriques) ||
      Boolean(input.reportsAnouveau) ||
      Boolean(input.reevaluationDevises);
    if (!conserverHistorique) {
      for (let i = 0; i < lignesResolues.length; i += 1) {
        const peek = await q<{
          id: string;
          numero: string;
          libelle: string;
        }>(`SELECT id, numero, libelle FROM comptes WHERE id = $1`, [
          lignesResolues[i].compteId,
        ]);
        const raw = peek.rows[0];
        if (!raw) throw new Error("COMPTE_HORS_PLAN");
        const officiel = await resoudreCompteNouvelleSaisie(raw, q);
        if (!officiel) {
          const ecart = correspondanceCompteEcarte(raw);
          if (ecart && !ecart.officiel && ecart.motif) {
            throw new Error(`COMPTE_SANS_CORRESPONDANT:${ecart.motif}`);
          }
          throw new Error("COMPTE_OFFICIEL_MANQUANT");
        }
        if (officiel.id !== raw.id) {
          lignesResolues[i] = { ...lignesResolues[i], compteId: officiel.id };
        }
      }
    }

    let compteIds = [...new Set(lignesResolues.map((l) => l.compteId))];
    let comptesRes = await q<{
      id: string;
      numero: string;
      libelle: string;
      actif: boolean;
      autorise_saisie: boolean;
      type_compte: string;
      classe: number;
      devise: string | null;
      sens_solde: string;
    }>(
      `SELECT id, numero, libelle, actif, autorise_saisie, type_compte, classe,
              devise,
              COALESCE(sens_solde, 'debiteur') AS sens_solde
       FROM comptes WHERE id = ANY($1::uuid[])`,
      [compteIds]
    );
    let comptesById = new Map(comptesRes.rows.map((c) => [c.id, c]));
    if (
      !compteIds.length ||
      compteIds.some((id) => !id) ||
      comptesRes.rows.length !== compteIds.length
    ) {
      throw new Error("COMPTE_HORS_PLAN");
    }
    for (const l of lignesResolues) {
      if (!comptesById.get(l.compteId)) throw new Error("COMPTE_HORS_PLAN");
    }
    for (const c of comptesRes.rows) {
      if (!c.actif) throw new Error(`COMPTE_INACTIF:${c.numero}`);
      if (
        c.type_compte === "hors_bilan" ||
        Number(c.classe) < 1 ||
        Number(c.classe) > 7
      ) {
        throw new Error(`COMPTE_HORS_BILAN:${c.numero}`);
      }
      if (!conserverHistorique) {
        const ecart = correspondanceCompteEcarte(c);
        if (ecart && !ecart.officiel && ecart.motif) {
          throw new Error(`COMPTE_SANS_CORRESPONDANT:${ecart.motif}`);
        }
        if (ecart || !compteDansArbreOfficiel(c.numero)) {
          throw new Error("COMPTE_HORS_ARBRE");
        }
      }
    }
    // Taux admin uniquement : jamais le taux libre saisi côté client.
    const needsUsdTaux = lignesResolues.some((l) => {
      const c = comptesById.get(l.compteId);
      if (!c) return false;
      const d = deviseLigneEffective(l.devise || l.devise_saisie, c);
      return d === "USD";
    });
    let tauxAchatUsdJour = 0;
    let tauxDirectionUsdJour = 0;
    if (
      needsUsdTaux ||
      input.ecritureChange ||
      input.ecritureReglement ||
      !input.reportsAnouveau
    ) {
      const t = await getTauxAchatUsd(dateEcriture);
      if (t && t > 0) tauxAchatUsdJour = t;
      else if (needsUsdTaux || input.ecritureChange || input.ecritureReglement) {
        throw new Error("TAUX_MANQUANT");
      }
    }
    if (input.ecritureChange) {
      const tv = await getTauxVenteUsd(dateEcriture);
      if (!(tv && tv > 0)) throw new Error("TAUX_MANQUANT");
    }
    if (input.ecritureReglement || !input.reportsAnouveau) {
      const td = await getTauxDirectionUsd(dateEcriture);
      if (td && td > 0) tauxDirectionUsdJour = td;
      else if (input.ecritureReglement) throw new Error("TAUX_MANQUANT");
    }

    // Enrichir devise / taux_cdf. La devise de la ligne / de la pièce décide.
    // Un numéro de compte porte CDF et USD ; pas de conversion automatique.
    let lignesEnrichies: LigneSaisie[] = lignesResolues.map((l) => {
      const c = comptesById.get(l.compteId);
      const devise = c
        ? deviseLigneEffective(l.devise || l.devise_saisie, c)
        : normalizeDevise(l.devise || "CDF");
      let taux = 1;
      if (devise === "USD") {
        taux = input.ecritureReglement
          ? tauxUsdReglementJour || tauxDirectionUsdJour
          : tauxAchatUsdJour;
      }
      return {
        ...l,
        devise,
        taux_cdf: taux,
        montant_saisi:
          l.montant_saisi != null
            ? Number(l.montant_saisi)
            : roundMoney(l.debit || l.credit || 0),
        devise_saisie: l.devise_saisie || devise,
      };
    });

    const comptesAchat = comptesRes.rows.map((c) => ({
      id: c.id,
      numero: c.numero,
      classe: Number(c.classe),
    }));
    const achatCredit = pieceEstAchatCredit(lignesEnrichies, comptesAchat);
    if (achatCredit) {
      const refusAchat = refusAchatCredit(lignesEnrichies, comptesAchat);
      if (refusAchat) throw new Error(refusAchat);
    }

    if (
      !achatCredit &&
      !input.ecritureChange &&
      !input.ecritureReglement &&
      !input.reportsAnouveau &&
      !input.reevaluationDevises &&
      id478100Auto &&
      id478200Auto &&
      tauxDirectionUsdJour > 0
    ) {
      const comptesMeta = new Map(
        [...comptesById.entries()].map(([id, c]) => [
          id,
          { id, numero: c.numero, classe: Number(c.classe) },
        ])
      );
      const treso = lignesEnrichies.find((l) => {
        const c = comptesById.get(l.compteId);
        return c && isCompteTresoMultiDevise(c);
      });
      const soldesTreso = treso
        ? await soldesTresoCompte(treso.compteId)
        : { cdf: 0, usd: 0 };
      const projet = await disponiblesProjetPiece();
      const ouvert = ouvrirChangeSurPiece({
        lignes: lignesEnrichies,
        comptesById: comptesMeta,
        compteChangeUsdId: id478100Auto,
        compteChangeCdfId: id478200Auto,
        tauxDirectionUsd: tauxDirectionUsdJour,
        soldeTresoCdf: soldesTreso.cdf,
        soldeTresoUsd: soldesTreso.usd,
        disponibleProjetCdf: projet.cdf,
        disponibleProjetUsd: projet.usd,
        libelle: input.libelle,
      });
      if (ouvert.ouvert) {
        lignesEnrichies = ouvert.lignes.map((l) => ({
          compteId: l.compteId,
          libelle: l.libelle,
          debit: l.debit,
          credit: l.credit,
          devise: l.devise,
          taux_cdf:
            normalizeDevise(l.devise || "CDF") === "USD"
              ? tauxDirectionUsdJour
              : 1,
          montant_saisi: l.montant_saisi,
          devise_saisie: l.devise_saisie,
          tiersId: l.tiersId,
          axeProjetId: l.axeProjetId,
          budgetLigneId: l.budgetLigneId,
        }));
        compteIds = [...new Set(lignesEnrichies.map((l) => l.compteId))];
        comptesRes = await q<{
          id: string;
          numero: string;
          libelle: string;
          actif: boolean;
          autorise_saisie: boolean;
          type_compte: string;
          classe: number;
          devise: string | null;
          sens_solde: string;
        }>(
          `SELECT id, numero, libelle, actif, autorise_saisie, type_compte, classe,
                  devise,
                  COALESCE(sens_solde, 'debiteur') AS sens_solde
           FROM comptes WHERE id = ANY($1::uuid[])`,
          [compteIds]
        );
        comptesById = new Map(comptesRes.rows.map((c) => [c.id, c]));
        if (
          compteIds.some((id) => !id) ||
          comptesRes.rows.length !== compteIds.length
        ) {
          throw new Error("COMPTE_HORS_PLAN");
        }
        if (
          lignesEnrichies.some(
            (l) => normalizeDevise(l.devise || "CDF") === "USD"
          ) &&
          !(tauxAchatUsdJour > 0)
        ) {
          throw new Error("TAUX_MANQUANT");
        }
      }
    }

    if (!input.reevaluationDevises && !input.reportsAnouveau) {
      const dejaReeval = await q<{ id: string }>(
        `SELECT id FROM ecritures
         WHERE exercice_id = $1 AND piece = $2
           AND livre = NULLIF(current_setting('dinac.livre', true), '')
         LIMIT 1`,
        [ex.id, pieceReevaluation(ex.code)]
      );
      if (
        dejaReeval.rows[0] &&
        lignesEnrichies.some((l) => normalizeDevise(l.devise || "CDF") === "USD")
      ) {
        throw new Error("REEVAL_USD_APRES");
      }
    }

    if (input.ecritureChange) {
      const devises = new Set(
        lignesEnrichies.map((l) => normalizeDevise(l.devise || "CDF"))
      );
      if (!(devises.has("CDF") && devises.has("USD"))) {
        throw new Error("CHANGE_DEVISES_REQUISES");
      }
      const numerosOk = new Set([
        "478600",
        "479700",
        "478100",
        "478200",
        "676000",
        "776000",
      ]);
      let lignesTreso = 0;
      for (const l of lignesEnrichies) {
        const c = comptesById.get(l.compteId);
        if (!c) throw new Error("COMPTE_HORS_PLAN");
        if (isCompteTresoMultiDevise(c)) {
          lignesTreso += 1;
          continue;
        }
        if (!numerosOk.has(String(c.numero))) {
          throw new Error("CHANGE_COMPTES_INVALIDES");
        }
      }
      if (lignesTreso < 2) throw new Error("CHANGE_TRESORERIE_REQUISE");
      if (lignesEnrichies.length < 4) throw new Error("CHANGE_QUATRE_LIGNES");
    }
    if (input.ecritureReglement) {
      const numerosInterdits = new Set(["676000", "776000"]);
      let lignesTreso = 0;
      let a478 = 0;
      const devises = new Set(
        lignesEnrichies.map((l) => normalizeDevise(l.devise || "CDF"))
      );
      for (const l of lignesEnrichies) {
        const c = comptesById.get(l.compteId);
        if (!c) throw new Error("COMPTE_HORS_PLAN");
        if (numerosInterdits.has(String(c.numero))) {
          throw new Error("REGLEMENT_SANS_776");
        }
        if (isCompteTresoMultiDevise(c)) lignesTreso += 1;
        if (estPositionChangeOfficielleOuLegacy(c.numero)) a478 += 1;
      }
      if (lignesTreso < 1) throw new Error("REGLEMENT_TRESORERIE_REQUISE");
      if (devises.has("CDF") && devises.has("USD") && a478 < 2) {
        throw new Error("REGLEMENT_POSITIONS_CHANGE");
      }
    }
    if (!isBalancedNatifParDevise(lignesEnrichies)) {
      throw new Error("ECRITURE_NON_EQUILIBREE_NATIF");
    }
    const journauxRes = await q<{
      code: string;
      type_journal: string;
      tresorerie?: boolean;
    }>(`SELECT code, type_journal FROM journaux`);
    const journauxMeta = journauxRes.rows.map((j) => ({
      code: j.code,
      type_journal: j.type_journal,
      tresorerie: ["BANQUE", "CAISSE", "MOBILE_MONEY"].includes(j.type_journal),
    }));

    const salaireOrganisation = pieceSalaireOrganisation({
      axeProjetId: input.axeProjetId,
      lignes: lignesEnrichies.map((l) => {
        const c = comptesById.get(l.compteId);
        return { numero: c?.numero, classe: c?.classe };
      }),
    });
    const syceCheck = validateEcritureSycebnl({
      journalCode: input.journalCode,
      lignes: lignesEnrichies,
      comptes: comptesRes.rows,
      journaux: journauxMeta,
      piece: input.piece,
      acceptPieceTexte: true,
      pieceJustifieeAbsence: input.pieceJustifieeAbsence,
      motifAbsencePiece: input.motifAbsencePiece,
      pieceJointeNom: input.pieceJointeNom,
      axeProjetId: input.axeProjetId,
      requireAxeProjet: !salaireOrganisation,
      ecritureChange: !!input.ecritureChange,
      reportsAnouveau: !!input.reportsAnouveau,
    }) as { ok: boolean; code?: string };
    if (!syceCheck.ok) throw new Error(syceCheck.code || "ECRITURE_INVALIDE");

    await assertSaisieProjetBailleur({
      axeProjetId: input.axeProjetId,
      axeBailleurId: input.axeBailleurId,
      exigerBailleur: Boolean(input.requireBudgetLigne),
    });

    if (input.requireBudgetLigne || input.budgetLigneId) {
      await assertLigneBudgetSaisie({
        axeProjetId: input.axeProjetId,
        budgetLigneId: input.budgetLigneId,
        lignes: lignesEnrichies.map((l) => ({
          compteId: l.compteId,
          compteNumero: comptesById.get(l.compteId)?.numero,
          debit: Number(l.debit || 0),
          credit: Number(l.credit || 0),
          devise: l.devise,
        })),
        ligneFacultative: !input.requireBudgetLigne,
        porteSaisie: input.porteSaisie,
      });
    }

    const refusDiverse = refusOperationDiverse(
      input.journalCode,
      lignesEnrichies.map((l) => {
        const c = comptesById.get(l.compteId);
        return {
          compteId: l.compteId,
          numero: c?.numero,
          classe: c?.classe,
          debit: l.debit,
          credit: l.credit,
        };
      })
    );
    if (refusDiverse) throw new Error("PAS_OPERATION_DIVERSE");

    // Fonds préalables : sortie ≤ solde **dans la même devise** (exercice ouvert).
    const soldesRes = await q<{
      compte_id: string;
      devise: string;
      solde: string;
    }>(
      `SELECT c.id AS compte_id,
              COALESCE(NULLIF(l.devise, ''), COALESCE(c.devise, 'CDF'), 'CDF') AS devise,
              (
                CASE
                  WHEN LOWER(COALESCE(c.sens_solde, 'debiteur')) = 'crediteur'
                  THEN COALESCE(SUM(CASE WHEN e.id IS NULL THEN 0 ELSE l.credit END), 0)
                     - COALESCE(SUM(CASE WHEN e.id IS NULL THEN 0 ELSE l.debit END), 0)
                  ELSE COALESCE(SUM(CASE WHEN e.id IS NULL THEN 0 ELSE l.debit END), 0)
                     - COALESCE(SUM(CASE WHEN e.id IS NULL THEN 0 ELSE l.credit END), 0)
                END
              )::text AS solde
       FROM comptes c
       LEFT JOIN lignes_ecriture l ON l.compte_id = c.id
       LEFT JOIN ecritures e ON e.id = l.ecriture_id AND e.exercice_id = $1
       WHERE c.id = ANY($2::uuid[])
       GROUP BY c.id, c.sens_solde, c.devise,
                COALESCE(NULLIF(l.devise, ''), COALESCE(c.devise, 'CDF'), 'CDF')`,
      [exercice.rows[0].id, compteIds]
    );
    const soldesAvant = new Map<string, number>();
    for (const row of soldesRes.rows) {
      const d = normalizeDevise(row.devise);
      soldesAvant.set(`${row.compte_id}:${d}`, Number(row.solde || 0));
    }
    const fondsCheck = input.reportsAnouveau || input.reevaluationDevises
      ? { ok: true as const, detail: "" }
      : controlerFondsPrealables({
      lignes: lignesEnrichies.map((l) => ({
        compteId: l.compteId,
        debit: Number(l.debit || 0),
        credit: Number(l.credit || 0),
        devise: l.devise,
      })),
      comptes: comptesRes.rows.map((c) => ({
        id: c.id,
        numero: c.numero,
        libelle: c.libelle,
        classe: Number(c.classe),
        type_compte: c.type_compte,
        sens_solde: c.sens_solde,
      })),
      soldesAvant,
    });
    if (!fondsCheck.ok) {
      throw new Error(messageFondsInsuffisants(fondsCheck.detail));
    }

    // Fonds projet : utilisés ≤ décaissés (reçus ; fonds propres = reçus).
    // Disponible projet ne doit jamais devenir négatif.
    const comptesMeta = new Map(
      comptesRes.rows.map((c) => [
        c.id,
        { numero: c.numero, classe: Number(c.classe) },
      ])
    );
    const impactProjet = impactPieceFondsProjet(
      lignesEnrichies.map((l) => ({
        compteId: l.compteId,
        debit: Number(l.debit || 0),
        credit: Number(l.credit || 0),
        devise: l.devise,
        taux_cdf: Number(l.taux_cdf || 1),
        axeProjetId: input.axeProjetId || null,
      })),
      comptesMeta,
      input.axeProjetId || null
    );
    if (
      !input.ecritureChange &&
      !input.reportsAnouveau &&
      !input.reevaluationDevises &&
      Object.keys(impactProjet).length > 0
    ) {
      const soldesProjet = await getSoldesFondsParProjets(exercice.rows[0].id);
      const projetCheck = controlerFondsProjetApresPiece({
        soldesAvant: soldesProjet,
        impact: impactProjet,
      });
      if (!projetCheck.ok) {
        throw new Error(messageFondsProjetInsuffisants(projetCheck.detail));
      }
      await assertEngagementAvantFonds({
        exerciceId: exercice.rows[0].id,
        mouvements: lignesEnrichies.map((l) => {
          const meta = comptesMeta.get(l.compteId);
          return {
            axeProjetId: input.axeProjetId || "",
            numero: meta?.numero || "",
            classe: Number(meta?.classe || 0),
            devise: l.devise || "CDF",
            debit: Number(l.debit || 0),
            credit: Number(l.credit || 0),
          };
        }),
      });
    }

    const num = await q<{ n: number }>(
      `SELECT COALESCE(MAX(numero), 0) + 1 AS n
       FROM ecritures
       WHERE exercice_id = $1 AND journal_id = $2
         AND livre = NULLIF(current_setting('dinac.livre', true), '')`,
      [exercice.rows[0].id, journal.rows[0].id]
    );

    let pieceChemin = input.pieceJointeChemin || null;
    const ecriture = await q<{ id: string; numero: number }>(
      `INSERT INTO ecritures (
         exercice_id, journal_id, numero, date_ecriture, piece, libelle, cree_par,
         piece_justifiee_absence, motif_absence_piece, piece_jointe_nom, piece_jointe_chemin,
         ecriture_change, hors_budget
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING id, numero`,
      [
        exercice.rows[0].id,
        journal.rows[0].id,
        num.rows[0].n,
        dateEcriture,
        input.piece || null,
        input.libelle,
        input.utilisateurId,
        !!input.pieceJustifieeAbsence,
        input.motifAbsencePiece || null,
        input.pieceJointeNom || null,
        pieceChemin,
        !!input.ecritureChange,
        Boolean(
          input.horsBudget ||
            input.reportsAnouveau ||
            input.reevaluationDevises ||
            input.clotureProjet
        ),
      ]
    );
    if (input.pieceJointeBase64 && input.pieceJointeNom) {
      try {
        pieceChemin = savePieceJointeLocale(
          ecriture.rows[0].id,
          input.pieceJointeNom,
          input.pieceJointeBase64
        );
        await q(
          `UPDATE ecritures SET piece_jointe_chemin = $1 WHERE id = $2`,
          [pieceChemin, ecriture.rows[0].id]
        );
      } catch {
        /* fichier local optionnel : l'écriture reste valide avec le nom */
      }
    }

    for (const l of lignesEnrichies) {
      await q(
        `INSERT INTO lignes_ecriture (
           ecriture_id, compte_id, libelle, debit, credit, tiers_id,
           axe_projet_id, axe_fonds_id, axe_bailleur_id, budget_ligne_id,
           devise, taux_cdf, montant_saisi, devise_saisie
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
        [
          ecriture.rows[0].id,
          l.compteId,
          l.libelle || input.libelle,
          roundMoney(l.debit),
          roundMoney(l.credit),
          l.tiersId || null,
          l.axeProjetId || input.axeProjetId || null,
          input.axeFondsId || null,
          input.axeBailleurId || null,
          l.budgetLigneId || input.budgetLigneId || null,
          l.devise || "CDF",
          Number(l.taux_cdf || 1),
          l.montant_saisi != null ? roundMoney(l.montant_saisi) : null,
          l.devise_saisie || null,
        ]
      );
    }

    const equilibre = await q<{ ok: boolean }>(
      `SELECT verifier_equilibre_ecriture($1) AS ok`,
      [ecriture.rows[0].id]
    );
    if (!equilibre.rows[0]?.ok) {
      throw new Error("ECRITURE_NON_EQUILIBREE");
    }

    // Garde-fou bilan : tout compte touché doit rester dans le périmètre
    // classes 1–7 (hors bilan / inactif exclus → écart actif/passif).
    const horsPerimetre = await q<{
      numero: string;
      libelle: string;
      actif: boolean;
      classe: number;
      type_compte: string;
    }>(
      `SELECT c.numero, c.libelle, c.actif, c.classe, c.type_compte
       FROM comptes c
       WHERE c.id = ANY($1::uuid[])
         AND (
           c.actif = FALSE
           OR c.type_compte = 'hors_bilan'
           OR c.classe < 1
           OR c.classe > 7
         )`,
      [compteIds]
    );
    if (horsPerimetre.rows[0]) {
      const c = horsPerimetre.rows[0];
      throw new Error(
        !c.actif
          ? `COMPTE_INACTIF:${c.numero}`
          : `COMPTE_HORS_BILAN:${c.numero}`
      );
    }

    // Identité comptable globale (contrevaleur CDF) après insertion.
    const globalEq = await q<{ ecart: string }>(
      `SELECT ROUND((
          COALESCE(SUM(ROUND(l.debit * COALESCE(NULLIF(l.taux_cdf, 0), 1), 2)), 0)
        - COALESCE(SUM(ROUND(l.credit * COALESCE(NULLIF(l.taux_cdf, 0), 1), 2)), 0)
       )::numeric, 2)::text AS ecart
       FROM lignes_ecriture l
       JOIN ecritures e ON e.id = l.ecriture_id
       WHERE e.exercice_id = $1
         AND e.livre = NULLIF(current_setting('dinac.livre', true), '')
         AND l.livre = NULLIF(current_setting('dinac.livre', true), '')`,
      [exercice.rows[0].id]
    );
    const ecartGlobal = Math.abs(Number(globalEq.rows[0]?.ecart || 0));
    if (ecartGlobal >= 0.005) {
      throw new Error("BILAN_DESEQUILIBRE");
    }

    await q(
      `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
       VALUES ($1, 'creation', 'ecriture', $2, $3::jsonb)`,
      [
        input.utilisateurId,
        ecriture.rows[0].id,
        JSON.stringify({
          numero: ecriture.rows[0].numero,
          libelle: input.libelle,
        }),
      ]
    );

    // App. 8 : charges → D 462 / C 702 ; contrepassation → D 702 / C 462.
    // Chaque devise se neutralise à part : une charge USD pose 462 et 702 en USD.
    if (!input.skipAutoNeutralisation && !input.ecritureChange) {
      const dejaNeutralise = comptesRes.rows.some(
        (c) =>
          c.numero === COMPTE_FONDS_ADMIN ||
          c.numero === COMPTE_QUOTE_PART_ADMIN
      );
      const chargesParDevise: Record<DeviseCode, { net: number; taux: number }> = {
        CDF: { net: 0, taux: 1 },
        USD: { net: 0, taux: tauxAchatUsdJour > 0 ? tauxAchatUsdJour : 1 },
      };
      for (const l of lignesEnrichies) {
        const c = comptesById.get(l.compteId);
        if (!c) continue;
        if (Number(c.classe) !== 6 && c.type_compte !== "charge") continue;
        if (isChargeAmortNumero(c.numero)) continue;
        const devise = normalizeDevise(l.devise || "CDF");
        chargesParDevise[devise].net = roundMoney(
          chargesParDevise[devise].net +
            (Number(l.debit || 0) - Number(l.credit || 0))
        );
        if (devise === "USD") {
          const tauxLigne = Number(l.taux_cdf || 0);
          if (tauxLigne > 0) chargesParDevise.USD.taux = tauxLigne;
        }
      }
      const devisesANeutraliser = (["CDF", "USD"] as DeviseCode[]).filter(
        (devise) => Math.abs(chargesParDevise[devise].net) > 0.009
      );
      if (!dejaNeutralise && devisesANeutraliser.length > 0) {
        const admin = await q<{ id: string; numero: string }>(
          `SELECT id, numero FROM comptes WHERE numero = $1 AND actif = TRUE LIMIT 1`,
          [COMPTE_FONDS_ADMIN]
        );
        const qp = await q<{ id: string; numero: string }>(
          `SELECT id, numero FROM comptes WHERE numero = $1 AND actif = TRUE LIMIT 1`,
          [COMPTE_QUOTE_PART_ADMIN]
        );
        const od = await q<{ id: string }>(
          `SELECT id FROM journaux WHERE code = 'OD' LIMIT 1`
        );
        if (!admin.rows[0] || !qp.rows[0]) {
          throw new Error("COMPTE_HORS_PLAN");
        }
        if (od.rows[0]) {
          for (const devise of devisesANeutraliser) {
            const chargesNet = chargesParDevise[devise].net;
            const taux = chargesParDevise[devise].taux;
            const pieceBase = input.piece
              ? String(input.piece).trim()
              : String(ecriture.rows[0].numero);
            if (chargesNet > 0.009) {
              const solde462 = await q<{ natif: string; contrevaleur: string }>(
                `SELECT
                   COALESCE(SUM(CASE
                     WHEN COALESCE(NULLIF(UPPER(l.devise), ''), 'CDF') = $3
                     THEN l.credit - l.debit ELSE 0 END), 0)::text AS natif,
                   COALESCE(SUM((l.credit - l.debit) * COALESCE(NULLIF(l.taux_cdf, 0), 1)), 0)::text AS contrevaleur
                 FROM lignes_ecriture l
                 JOIN ecritures e ON e.id = l.ecriture_id
                 WHERE l.compte_id = $1 AND e.exercice_id = $2`,
                [admin.rows[0].id, exercice.rows[0].id, devise]
              );
              const dispoNatif = roundMoney(Number(solde462.rows[0]?.natif || 0));
              const dispoContrevaleur = roundMoney(
                Number(solde462.rows[0]?.contrevaleur || 0)
              );
              let aNeutraliser = roundMoney(
                Math.min(chargesNet, Math.max(0, dispoNatif))
              );
              // 462 porte CDF et USD sur le même numéro. Si les fonds sont
              // encore en CDF, la charge USD se neutralise quand même en USD.
              if (
                devise === "USD" &&
                aNeutraliser + 0.009 < chargesNet &&
                dispoContrevaleur + 0.009 >= chargesNet * taux
              ) {
                aNeutraliser = chargesNet;
              }
              if (aNeutraliser > 0.009) {
                await insererOdQuotePart(q, {
                  exerciceId: exercice.rows[0].id,
                  journalOdId: od.rows[0].id,
                  dateEcriture,
                  piece: `N702-${pieceBase}-${devise}`,
                  libelle: `Neutralisation App. 8 — quote-part fonds admin ${devise} (lié écriture n° ${ecriture.rows[0].numero})`,
                  motif: "Neutralisation automatique SYCEBNL 462→702",
                  utilisateurId: input.utilisateurId,
                  compteDebitId: admin.rows[0].id,
                  compteCreditId: qp.rows[0].id,
                  montant: aNeutraliser,
                  devise,
                  tauxCdf: taux,
                  axeProjetId: input.axeProjetId || null,
                  axeFondsId: input.axeFondsId || null,
                  axeBailleurId: input.axeBailleurId || null,
                  lieeA: ecriture.rows[0].id,
                  type: "neutralisation_462_702",
                  ligneLibelle: `Quote-part fonds administration ${devise} (n° ${ecriture.rows[0].numero})`,
                });
              }
            } else {
              const solde702 = await q<{ solde: string }>(
                `SELECT COALESCE(SUM(CASE
                   WHEN COALESCE(NULLIF(UPPER(l.devise), ''), 'CDF') = $3
                   THEN l.credit - l.debit ELSE 0 END), 0)::text AS solde
                 FROM lignes_ecriture l
                 JOIN ecritures e ON e.id = l.ecriture_id
                 WHERE l.compte_id = $1 AND e.exercice_id = $2`,
                [qp.rows[0].id, exercice.rows[0].id, devise]
              );
              const aExtourner = roundMoney(
                Math.min(
                  Math.abs(chargesNet),
                  Math.max(0, Number(solde702.rows[0]?.solde || 0))
                )
              );
              if (aExtourner > 0.009) {
                await insererOdQuotePart(q, {
                  exerciceId: exercice.rows[0].id,
                  journalOdId: od.rows[0].id,
                  dateEcriture,
                  piece: `X702-${pieceBase}-${devise}`,
                  libelle: `Extourne App. 8 — quote-part 702 ${devise} (lié écriture n° ${ecriture.rows[0].numero})`,
                  motif: "Extourne automatique SYCEBNL 702→462 après contrepassation de charges",
                  utilisateurId: input.utilisateurId,
                  compteDebitId: qp.rows[0].id,
                  compteCreditId: admin.rows[0].id,
                  montant: aExtourner,
                  devise,
                  tauxCdf: taux,
                  axeProjetId: input.axeProjetId || null,
                  axeFondsId: input.axeFondsId || null,
                  axeBailleurId: input.axeBailleurId || null,
                  lieeA: ecriture.rows[0].id,
                  type: "extourne_702_462",
                  ligneLibelle: `Extourne quote-part fonds administration ${devise} (n° ${ecriture.rows[0].numero})`,
                });
              }
            }
          }
        }
      }
    }

    const horsPlan = await q<{ n: string }>(
      `SELECT COUNT(*)::text AS n
       FROM lignes_ecriture l
       LEFT JOIN comptes c ON c.id = l.compte_id
       WHERE l.ecriture_id = $1 AND c.id IS NULL`,
      [ecriture.rows[0].id]
    );
    if (Number(horsPlan.rows[0]?.n || 0) > 0) {
      throw new Error("COMPTE_HORS_PLAN");
    }

    const qpCtrl = await q<{ charges: string; quote: string }>(
      `SELECT
         ROUND(COALESCE(SUM(CASE
           WHEN c.classe = 6 AND c.numero !~ '^68' AND c.numero !~ '^69'
           THEN (l.debit - l.credit) * COALESCE(NULLIF(l.taux_cdf, 0), 1) ELSE 0 END), 0)::numeric, 2)::text AS charges,
         ROUND(COALESCE(SUM(CASE
           WHEN c.numero LIKE '702%'
           THEN (l.credit - l.debit) * COALESCE(NULLIF(l.taux_cdf, 0), 1) ELSE 0 END), 0)::numeric, 2)::text AS quote
       FROM lignes_ecriture l
       JOIN comptes c ON c.id = l.compte_id
       JOIN ecritures e ON e.id = l.ecriture_id
       WHERE e.exercice_id = $1`,
      [exercice.rows[0].id]
    );
    const chargesEx = roundMoney(Number(qpCtrl.rows[0]?.charges || 0));
    const quoteEx = roundMoney(Number(qpCtrl.rows[0]?.quote || 0));
    if (
      !input.reportsAnouveau &&
      !input.reevaluationDevises &&
      quoteEx - Math.max(0, chargesEx) > 0.009
    ) {
      throw new Error("QUOTE_PART_SANS_EMPLOI");
    }

    return ecriture.rows[0];
  });
  // Réévaluation et reports tiennent déjà le verrou de clôture.
  if (input.reevaluationDevises || input.reportsAnouveau) {
    return poster();
  }
  const ouvert = await query<{ id: string }>(
    `SELECT id FROM exercices_livre WHERE cloture = FALSE ORDER BY date_debut DESC LIMIT 1`
  );
  if (!ouvert.rows[0]) throw new Error("AUCUN_EXERCICE");
  const premierId = ouvert.rows[0].id;
  return withAdvisoryLock(`dinac-cloture:${premierId}`, async () => {
    const actuel = await query<{ id: string }>(
      `SELECT id FROM exercices_livre WHERE cloture = FALSE ORDER BY date_debut DESC LIMIT 1`
    );
    if (!actuel.rows[0]) throw new Error("AUCUN_EXERCICE");
    if (actuel.rows[0].id !== premierId) {
      await query("SELECT pg_advisory_xact_lock(hashtext($1))", [
        `dinac-cloture:${actuel.rows[0].id}`,
      ]);
    }
    return poster();
  });
}

async function insererOdQuotePart(
  q: typeof query,
  opts: {
    exerciceId: string;
    journalOdId: string;
    dateEcriture: string;
    piece: string;
    libelle: string;
    motif: string;
    utilisateurId: string;
    compteDebitId: string;
    compteCreditId: string;
    montant: number;
    devise?: DeviseCode;
    tauxCdf?: number;
    axeProjetId: string | null;
    axeFondsId: string | null;
    axeBailleurId: string | null;
    lieeA: string;
    type: string;
    ligneLibelle: string;
  }
) {
  const deviseOd = normalizeDevise(opts.devise || "CDF");
  const tauxOd =
    deviseOd === "USD" ? Number(opts.tauxCdf || 0) || 1 : 1;
  const plan = await q<{
    id: string;
    numero: string;
    actif: boolean;
    classe: number;
    type_compte: string;
  }>(
    `SELECT id, numero, actif, classe, type_compte
     FROM comptes WHERE id = ANY($1::uuid[])`,
    [[opts.compteDebitId, opts.compteCreditId]]
  );
  if ((plan.rows || []).length !== 2) {
    throw new Error("COMPTE_HORS_PLAN");
  }
  for (const c of plan.rows) {
    if (!c.actif) throw new Error(`COMPTE_INACTIF:${c.numero}`);
    if (
      c.type_compte === "hors_bilan" ||
      Number(c.classe) < 1 ||
      Number(c.classe) > 7
    ) {
      throw new Error(`COMPTE_HORS_BILAN:${c.numero}`);
    }
  }
  if (!opts.axeProjetId) {
    throw new Error("AXE_PROJET_REQUIS");
  }
  await assertEcriturePeriodeProjet({
    axeProjetId: opts.axeProjetId,
    dateEcriture: opts.dateEcriture,
    lignes: [
      {
        compteId: opts.compteDebitId,
        debit: opts.montant,
        credit: 0,
        axeProjetId: opts.axeProjetId,
      },
      {
        compteId: opts.compteCreditId,
        debit: 0,
        credit: opts.montant,
        axeProjetId: opts.axeProjetId,
      },
    ],
  });
  const numOd = await q<{ n: number }>(
    `SELECT COALESCE(MAX(numero), 0) + 1 AS n
     FROM ecritures
     WHERE exercice_id = $1 AND journal_id = $2
       AND livre = NULLIF(current_setting('dinac.livre', true), '')`,
    [opts.exerciceId, opts.journalOdId]
  );
  const neu = await q<{ id: string; numero: number }>(
    `INSERT INTO ecritures (
       exercice_id, journal_id, numero, date_ecriture, piece, libelle, cree_par,
       piece_justifiee_absence, motif_absence_piece, hors_budget
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, $8, TRUE)
     RETURNING id, numero`,
    [
      opts.exerciceId,
      opts.journalOdId,
      numOd.rows[0].n,
      opts.dateEcriture,
      opts.piece,
      opts.libelle,
      opts.utilisateurId,
      opts.motif,
    ]
  );
  const neuId = neu.rows[0].id;
  const neuNum = neu.rows[0].numero;
  await q(
    `INSERT INTO lignes_ecriture (
       ecriture_id, compte_id, libelle, debit, credit,
       axe_projet_id, axe_fonds_id, axe_bailleur_id,
       devise, taux_cdf
     ) VALUES
       ($1, $2, $3, $4, 0, $5, $6, $7, $8, $9),
       ($1, $10, $3, 0, $4, $5, $6, $7, $8, $9)`,
    [
      neuId,
      opts.compteDebitId,
      opts.ligneLibelle,
      opts.montant,
      opts.axeProjetId,
      opts.axeFondsId,
      opts.axeBailleurId,
      deviseOd,
      tauxOd,
      opts.compteCreditId,
    ]
  );
  await q(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
     VALUES ($1, 'creation', 'ecriture', $2, $3::jsonb)`,
    [
      opts.utilisateurId,
      neuId,
      JSON.stringify({
        numero: neuNum,
        liee_a: opts.lieeA,
        type: opts.type,
        montant: opts.montant,
      }),
    ]
  );
}

export async function getGrandLivre(opts?: {
  compteId?: string;
  dateDebut?: string;
  dateFin?: string;
  exerciceId?: string;
  axeProjetId?: string;
  axeFondsId?: string;
  axeBailleurId?: string;
}) {
  const compteId = opts?.compteId || null;
  const dateDebut = opts?.dateDebut || null;
  const dateFin = opts?.dateFin || null;
  const exerciceId = opts?.exerciceId || null;
  const axeProjetId = opts?.axeProjetId || null;
  const axeFondsId = opts?.axeFondsId || null;
  const axeBailleurId = opts?.axeBailleurId || null;
  const projetsAutorises = await idsProjetsRestriction();
  return query<{
    compte_id: string;
    numero: string;
    compte_libelle: string;
    date_ecriture: string;
    piece: string | null;
    ecriture_libelle: string;
    ligne_libelle: string | null;
    debit: string;
    credit: string;
    devise: string;
    lettrage: string | null;
    journal_code: string;
    numero_ecriture: number;
    ecriture_id: string;
    contrepartie: string | null;
  }>(
    `SELECT
       c.id AS compte_id,
       c.numero,
       c.libelle AS compte_libelle,
       e.date_ecriture::text,
       e.piece,
       e.libelle AS ecriture_libelle,
       l.libelle AS ligne_libelle,
       l.debit::text,
       l.credit::text,
       COALESCE(NULLIF(l.devise, ''), COALESCE(c.devise, 'CDF'), 'CDF') AS devise,
       l.lettrage,
       j.code AS journal_code,
       e.numero AS numero_ecriture,
       e.id AS ecriture_id,
       (
         SELECT CASE
           WHEN COUNT(DISTINCT c2.numero) = 1 THEN MIN(c2.numero)
           WHEN COUNT(DISTINCT c2.numero) > 1 THEN 'Multiples'
           ELSE NULL
         END
         FROM lignes_ecriture l2
         JOIN comptes c2 ON c2.id = l2.compte_id
         WHERE l2.ecriture_id = e.id
           AND l2.compte_id <> c.id
       ) AS contrepartie
     FROM lignes_ecriture l
     JOIN ecritures e ON e.id = l.ecriture_id
     JOIN comptes c ON c.id = l.compte_id
     JOIN journaux j ON j.id = e.journal_id
     WHERE ($1::uuid IS NULL OR c.id = $1)
       AND ($2::date IS NULL OR e.date_ecriture >= $2::date)
       AND ($3::date IS NULL OR e.date_ecriture <= $3::date)
       AND ($4::uuid IS NULL OR e.exercice_id = $4)
       AND ($5::uuid IS NULL OR l.axe_projet_id = $5)
       AND ($6::uuid IS NULL OR l.axe_fonds_id = $6)
       AND ($7::uuid IS NULL OR l.axe_bailleur_id = $7)
       AND ${sqlLigneProjetAutorise("l", 8)}
     ORDER BY c.numero, e.date_ecriture, e.numero, l.id`,
    [
      compteId,
      dateDebut,
      dateFin,
      exerciceId,
      axeProjetId,
      axeFondsId,
      axeBailleurId,
      projetsAutorises,
    ]
  );
}

/** Soldes d’ouverture du grand livre : mouvements avant la date de début. */
export async function getGrandLivreOuverture(opts?: {
  compteId?: string;
  dateDebut?: string;
  exerciceId?: string;
  axeProjetId?: string;
  axeFondsId?: string;
  axeBailleurId?: string;
}) {
  const compteId = opts?.compteId || null;
  const dateDebut = opts?.dateDebut || null;
  const exerciceId = opts?.exerciceId || null;
  const axeProjetId = opts?.axeProjetId || null;
  const axeFondsId = opts?.axeFondsId || null;
  const axeBailleurId = opts?.axeBailleurId || null;
  const projetsAutorises = await idsProjetsRestriction();
  if (!dateDebut) return { rows: [] as { compte_id: string; numero: string; compte_libelle: string; devise: string; debit: string; credit: string }[] };
  return query<{
    compte_id: string;
    numero: string;
    compte_libelle: string;
    devise: string;
    debit: string;
    credit: string;
  }>(
    `SELECT
       c.id AS compte_id,
       c.numero,
       c.libelle AS compte_libelle,
       COALESCE(NULLIF(l.devise, ''), COALESCE(c.devise, 'CDF'), 'CDF') AS devise,
       COALESCE(SUM(l.debit), 0)::text AS debit,
       COALESCE(SUM(l.credit), 0)::text AS credit
     FROM lignes_ecriture l
     JOIN ecritures e ON e.id = l.ecriture_id
     JOIN comptes c ON c.id = l.compte_id
     WHERE ($1::uuid IS NULL OR c.id = $1)
       AND e.date_ecriture < $2::date
       AND ($3::uuid IS NULL OR e.exercice_id = $3)
       AND ($4::uuid IS NULL OR l.axe_projet_id = $4)
       AND ($5::uuid IS NULL OR l.axe_fonds_id = $5)
       AND ($6::uuid IS NULL OR l.axe_bailleur_id = $6)
       AND ${sqlLigneProjetAutorise("l", 7)}
     GROUP BY c.id, c.numero, c.libelle,
              COALESCE(NULLIF(l.devise, ''), COALESCE(c.devise, 'CDF'), 'CDF')
     ORDER BY c.numero`,
    [
      compteId,
      dateDebut,
      exerciceId,
      axeProjetId,
      axeFondsId,
      axeBailleurId,
      projetsAutorises,
    ]
  );
}

export async function getBalance(opts?: {
  dateDebut?: string;
  dateFin?: string;
  exerciceId?: string;
  axeProjetId?: string;
  axeFondsId?: string;
  axeBailleurId?: string;
  /**
   * Si true avec exerciceId : restreint aussi aux dates.
   * Défaut false — la balance d’un exercice inclut toutes ses écritures
   * (y compris dates hors calendrier, ex. OD au 1er janv. N+1).
   */
  strictDates?: boolean;
}) {
  const dateDebut = opts?.dateDebut || null;
  const dateFin = opts?.dateFin || null;
  const exerciceId = opts?.exerciceId || null;
  const axeProjetId = opts?.axeProjetId || null;
  const axeFondsId = opts?.axeFondsId || null;
  const axeBailleurId = opts?.axeBailleurId || null;
  const projetsAutorises = await idsProjetsRestriction();
  // Exercice ouvert : ne pas exclure les écritures datées hors bornes calendaires.
  const applyDates = !exerciceId || opts?.strictDates === true;
  // Soldes par compte × devise de ligne (trésorerie MULTI = 2 soldes, même numéro).
  return query<{
    compte_id: string;
    numero: string;
    libelle: string;
    devise: string;
    parent_id: string | null;
    total_debit: string;
    total_credit: string;
    solde: string;
  }>(
    `SELECT
       c.id AS compte_id,
       c.numero,
       c.libelle,
       COALESCE(NULLIF(m.devise, ''), COALESCE(c.devise, 'CDF'), 'CDF') AS devise,
       c.parent_id,
       COALESCE(SUM(m.debit), 0)::text AS total_debit,
       COALESCE(SUM(m.credit), 0)::text AS total_credit,
       (COALESCE(SUM(m.debit), 0) - COALESCE(SUM(m.credit), 0))::text AS solde
     FROM comptes c
     LEFT JOIN (
       SELECT l.compte_id, l.debit, l.credit, l.devise
       FROM lignes_ecriture l
       JOIN ecritures e ON e.id = l.ecriture_id
       WHERE ($3::uuid IS NULL OR e.exercice_id = $3)
         AND (
           $4::boolean = FALSE
           OR (
             ($1::date IS NULL OR e.date_ecriture >= $1::date)
             AND ($2::date IS NULL OR e.date_ecriture <= $2::date)
           )
         )
         AND ($5::uuid IS NULL OR l.axe_projet_id = $5)
         AND ($6::uuid IS NULL OR l.axe_fonds_id = $6)
         AND ($7::uuid IS NULL OR l.axe_bailleur_id = $7)
         AND ${sqlLigneProjetAutorise("l", 8)}
     ) m ON m.compte_id = c.id
     WHERE c.actif = TRUE
       AND COALESCE(c.autorise_saisie, TRUE) = TRUE
     GROUP BY c.id, c.numero, c.libelle, c.devise, c.parent_id,
              COALESCE(NULLIF(m.devise, ''), COALESCE(c.devise, 'CDF'), 'CDF')
     ORDER BY c.numero,
              COALESCE(NULLIF(m.devise, ''), COALESCE(c.devise, 'CDF'), 'CDF')`,
    [
      dateDebut,
      dateFin,
      exerciceId,
      applyDates,
      axeProjetId,
      axeFondsId,
      axeBailleurId,
      projetsAutorises,
    ]
  );
}

/** Balance de consultation : ouverture, mouvements, clôture, et solde N−1 s’il existe. */
export async function getBalanceConsultation(opts?: {
  dateDebut?: string;
  dateFin?: string;
  exerciceId?: string;
  axeProjetId?: string;
  axeFondsId?: string;
  axeBailleurId?: string;
}) {
  const dateDebut = opts?.dateDebut || null;
  const dateFin = opts?.dateFin || null;
  const exerciceId = opts?.exerciceId || null;
  const axeProjetId = opts?.axeProjetId || null;
  const axeFondsId = opts?.axeFondsId || null;
  const axeBailleurId = opts?.axeBailleurId || null;
  const projetsAutorises = await idsProjetsRestriction();
  const courant = await query<{
    compte_id: string;
    numero: string;
    libelle: string;
    devise: string;
    ouv_debit: string;
    ouv_credit: string;
    mvt_debit: string;
    mvt_credit: string;
  }>(
    `SELECT
       c.id AS compte_id,
       c.numero,
       c.libelle,
       d.devise,
       COALESCE(o.debit, 0)::text AS ouv_debit,
       COALESCE(o.credit, 0)::text AS ouv_credit,
       COALESCE(m.debit, 0)::text AS mvt_debit,
       COALESCE(m.credit, 0)::text AS mvt_credit
     FROM comptes c
     CROSS JOIN (SELECT 'CDF'::text AS devise UNION ALL SELECT 'USD') d
     LEFT JOIN (
       SELECT l.compte_id,
              COALESCE(NULLIF(l.devise, ''), 'CDF') AS devise,
              SUM(l.debit) AS debit,
              SUM(l.credit) AS credit
       FROM lignes_ecriture l
       JOIN ecritures e ON e.id = l.ecriture_id
       JOIN journaux j ON j.id = e.journal_id
       WHERE ($3::uuid IS NULL OR e.exercice_id = $3)
         AND (
           ($1::date IS NOT NULL AND e.date_ecriture < $1::date)
           OR (
             j.code = 'AN'
             AND ($1::date IS NULL OR e.date_ecriture <= $1::date)
           )
         )
         AND ($4::uuid IS NULL OR l.axe_projet_id = $4)
         AND ($5::uuid IS NULL OR l.axe_fonds_id = $5)
         AND ($6::uuid IS NULL OR l.axe_bailleur_id = $6)
         AND ${sqlLigneProjetAutorise("l", 7)}
       GROUP BY l.compte_id, COALESCE(NULLIF(l.devise, ''), 'CDF')
     ) o ON o.compte_id = c.id AND o.devise = d.devise
     LEFT JOIN (
       SELECT l.compte_id,
              COALESCE(NULLIF(l.devise, ''), 'CDF') AS devise,
              SUM(l.debit) AS debit,
              SUM(l.credit) AS credit
       FROM lignes_ecriture l
       JOIN ecritures e ON e.id = l.ecriture_id
       JOIN journaux j ON j.id = e.journal_id
       WHERE ($3::uuid IS NULL OR e.exercice_id = $3)
         AND ($1::date IS NULL OR e.date_ecriture >= $1::date)
         AND ($2::date IS NULL OR e.date_ecriture <= $2::date)
         AND j.code <> 'AN'
         AND ($4::uuid IS NULL OR l.axe_projet_id = $4)
         AND ($5::uuid IS NULL OR l.axe_fonds_id = $5)
         AND ($6::uuid IS NULL OR l.axe_bailleur_id = $6)
         AND ${sqlLigneProjetAutorise("l", 7)}
       GROUP BY l.compte_id, COALESCE(NULLIF(l.devise, ''), 'CDF')
     ) m ON m.compte_id = c.id AND m.devise = d.devise
     WHERE c.actif = TRUE
       AND COALESCE(c.autorise_saisie, TRUE) = TRUE
     ORDER BY c.numero, d.devise`,
    [
      dateDebut,
      dateFin,
      exerciceId,
      axeProjetId,
      axeFondsId,
      axeBailleurId,
      projetsAutorises,
    ]
  );

  const precedent = exerciceId
    ? await query<{ id: string }>(
        `SELECT id FROM exercices_livre
         WHERE date_debut < (SELECT date_debut FROM exercices_livre WHERE id = $1)
         ORDER BY date_debut DESC LIMIT 1`,
        [exerciceId]
      )
    : { rows: [] as { id: string }[] };
  const n1Id = precedent.rows[0]?.id || null;
  const n1 = n1Id
    ? await query<{ compte_id: string; devise: string; solde: string }>(
        `SELECT l.compte_id,
                COALESCE(NULLIF(l.devise, ''), 'CDF') AS devise,
                (COALESCE(SUM(l.debit), 0) - COALESCE(SUM(l.credit), 0))::text AS solde
         FROM lignes_ecriture l
         JOIN ecritures e ON e.id = l.ecriture_id
         WHERE e.exercice_id = $1
           AND ($2::uuid IS NULL OR l.axe_projet_id = $2)
           AND ($3::uuid IS NULL OR l.axe_fonds_id = $3)
           AND ($4::uuid IS NULL OR l.axe_bailleur_id = $4)
           AND ${sqlLigneProjetAutorise("l", 5)}
         GROUP BY l.compte_id, COALESCE(NULLIF(l.devise, ''), 'CDF')`,
        [n1Id, axeProjetId, axeFondsId, axeBailleurId, projetsAutorises]
      )
    : { rows: [] as { compte_id: string; devise: string; solde: string }[] };
  const n1Map = new Map(n1.rows.map((r) => [`${r.compte_id}|${r.devise}`, r.solde]));

  return {
    n1: Boolean(n1Id),
    rows: courant.rows.map((r) => ({
      ...r,
      solde_n1: n1Map.get(`${r.compte_id}|${r.devise}`) || "0",
    })),
  };
}

export async function getTotauxJournal(opts: {
  journalCode?: string;
  dateDebut?: string;
  dateFin?: string;
  exerciceId?: string;
}) {
  const projetsAutorises = await idsProjetsRestriction();
  const res = await query<{
    devise: string;
    pieces: string;
    debit: string;
    credit: string;
  }>(
    `SELECT
       COALESCE(NULLIF(l.devise, ''), 'CDF') AS devise,
       COUNT(DISTINCT e.id)::text AS pieces,
       COALESCE(SUM(l.debit), 0)::text AS debit,
       COALESCE(SUM(l.credit), 0)::text AS credit
     FROM ecritures e
     JOIN journaux j ON j.id = e.journal_id
     JOIN lignes_ecriture l ON l.ecriture_id = e.id
     WHERE (
         $1::text IS NULL
         OR j.code = $1
         OR (UPPER($1) = 'TR' AND j.code IN ('BQ', 'CA', 'MM', 'TR'))
       )
       AND ($2::date IS NULL OR e.date_ecriture >= $2::date)
       AND ($3::date IS NULL OR e.date_ecriture <= $3::date)
       AND ($4::uuid IS NULL OR e.exercice_id = $4)
       AND ${sqlLigneProjetAutorise("l", 5)}
     GROUP BY COALESCE(NULLIF(l.devise, ''), 'CDF')
     ORDER BY 1`,
    [
      opts.journalCode || null,
      opts.dateDebut || null,
      opts.dateFin || null,
      opts.exerciceId || null,
      projetsAutorises,
    ]
  );
  return res.rows;
}

export async function getEcritureDetail(ecritureId: string) {
  const user = await getCurrentUser().catch(() => null);
  if (!user) return null;
  const entete = await query<{
    id: string;
    numero: number;
    date_ecriture: string;
    piece: string | null;
    libelle: string;
    motif_absence_piece: string | null;
    piece_jointe_nom: string | null;
    journal: string;
    journal_libelle: string;
    saisi_par: string;
    exercice_code: string;
  }>(
    `SELECT e.id, e.numero, e.date_ecriture::text, e.piece, e.libelle,
            e.motif_absence_piece, e.piece_jointe_nom,
            j.code AS journal, j.libelle AS journal_libelle,
            u.login AS saisi_par, x.code AS exercice_code
     FROM ecritures e
     JOIN journaux j ON j.id = e.journal_id
     JOIN utilisateurs u ON u.id = e.cree_par
     JOIN exercices x ON x.id = e.exercice_id
     WHERE e.id = $1`,
    [ecritureId]
  );
  if (!entete.rows[0]) return null;
  const projetsAutorises = await idsProjetsRestriction();
  const lignes = await query<{
    id: string;
    compte_id: string;
    numero: string;
    compte_libelle: string;
    libelle: string | null;
    debit: string;
    credit: string;
    devise: string;
    tiers_id: string | null;
    axe_projet_id: string | null;
    axe_fonds_id: string | null;
    axe_bailleur_id: string | null;
    budget_ligne_id: string | null;
  }>(
    `SELECT l.id, l.compte_id, c.numero, c.libelle AS compte_libelle, l.libelle,
            l.debit::text, l.credit::text, l.tiers_id,
            l.axe_projet_id, l.axe_fonds_id, l.axe_bailleur_id, l.budget_ligne_id,
            COALESCE(NULLIF(l.devise, ''), COALESCE(c.devise, 'CDF'), 'CDF') AS devise
     FROM lignes_ecriture l
     JOIN comptes c ON c.id = l.compte_id
     WHERE l.ecriture_id = $1
     ORDER BY l.id`,
    [ecritureId]
  );
  if (!ecritureVisiblePourProjets(lignes.rows, projetsAutorises)) return null;
  return { entete: entete.rows[0], lignes: lignes.rows };
}

export async function listEcrituresJournal(opts: {
  journalCode?: string;
  dateDebut?: string;
  dateFin?: string;
  exerciceId?: string;
  limit?: number;
}) {
  const projetsAutorises = await idsProjetsRestriction();
  return query<{
    id: string;
    numero: number;
    date_ecriture: string;
    piece: string | null;
    libelle: string;
    journal: string;
    journal_libelle: string;
    saisi_par: string;
    total_debit: string;
    total_credit: string;
    debit_cdf: string;
    credit_cdf: string;
    debit_usd: string;
    credit_usd: string;
    devise: string;
  }>(
    `SELECT e.id, e.numero, e.date_ecriture::text, e.piece, e.libelle,
            j.code AS journal, j.libelle AS journal_libelle, u.login AS saisi_par,
            COALESCE(SUM(l.debit),0)::text AS total_debit,
            COALESCE(SUM(l.credit),0)::text AS total_credit,
            COALESCE(SUM(
              CASE
                WHEN UPPER(COALESCE(NULLIF(l.devise, ''), COALESCE(c.devise, 'CDF'), 'CDF')) = 'USD'
                THEN 0 ELSE l.debit
              END
            ),0)::text AS debit_cdf,
            COALESCE(SUM(
              CASE
                WHEN UPPER(COALESCE(NULLIF(l.devise, ''), COALESCE(c.devise, 'CDF'), 'CDF')) = 'USD'
                THEN 0 ELSE l.credit
              END
            ),0)::text AS credit_cdf,
            COALESCE(SUM(
              CASE
                WHEN UPPER(COALESCE(NULLIF(l.devise, ''), COALESCE(c.devise, 'CDF'), 'CDF')) = 'USD'
                THEN l.debit ELSE 0
              END
            ),0)::text AS debit_usd,
            COALESCE(SUM(
              CASE
                WHEN UPPER(COALESCE(NULLIF(l.devise, ''), COALESCE(c.devise, 'CDF'), 'CDF')) = 'USD'
                THEN l.credit ELSE 0
              END
            ),0)::text AS credit_usd,
            COALESCE(
              NULLIF(
                CASE
                  WHEN COUNT(DISTINCT COALESCE(NULLIF(l.devise, ''), COALESCE(c.devise, 'CDF'), 'CDF')) = 1
                  THEN MIN(COALESCE(NULLIF(l.devise, ''), COALESCE(c.devise, 'CDF'), 'CDF'))
                  ELSE NULL
                END,
                ''
              ),
              'MIXTE'
            ) AS devise
     FROM ecritures e
     JOIN journaux j ON j.id = e.journal_id
     JOIN utilisateurs u ON u.id = e.cree_par
     LEFT JOIN lignes_ecriture l ON l.ecriture_id = e.id
     LEFT JOIN comptes c ON c.id = l.compte_id
     WHERE (
         $1::text IS NULL
         OR j.code = $1
         OR (
           UPPER($1) = 'TR'
           AND j.code IN ('BQ', 'CA', 'MM', 'TR')
         )
       )
       AND ($2::date IS NULL OR e.date_ecriture >= $2::date)
       AND ($3::date IS NULL OR e.date_ecriture <= $3::date)
       AND ($4::uuid IS NULL OR e.exercice_id = $4)
       AND ${sqlPieceProjetAutorise("e", 6)}
     GROUP BY e.id, j.code, j.libelle, u.login
     ORDER BY e.date_ecriture DESC, e.numero DESC
     LIMIT $5`,
    [
      opts.journalCode || null,
      opts.dateDebut || null,
      opts.dateFin || null,
      opts.exerciceId || null,
      opts.limit ?? 100,
      projetsAutorises,
    ]
  );
}

export async function getMouvementsTiers(opts: {
  tiersId: string;
  compteId?: string;
  dateDebut?: string;
  dateFin?: string;
}) {
  const projetsAutorises = await idsProjetsRestriction();
  return query<{
    ligne_id: string;
    ecriture_id: string;
    date_ecriture: string;
    journal_code: string;
    numero_ecriture: number;
    libelle: string;
    libelle_piece: string;
    piece: string | null;
    debit: string;
    credit: string;
    devise: string;
    lettrage: string | null;
    compte_numero: string;
    tiers_id: string | null;
  }>(
    `SELECT l.id AS ligne_id, e.id AS ecriture_id, e.date_ecriture::text,
            j.code AS journal_code, e.numero AS numero_ecriture,
            COALESCE(l.libelle, e.libelle) AS libelle,
            e.libelle AS libelle_piece,
            e.piece,
            l.debit::text, l.credit::text,
            COALESCE(NULLIF(l.devise, ''), COALESCE(c.devise, 'CDF'), 'CDF') AS devise,
            l.lettrage,
            c.numero AS compte_numero,
            l.tiers_id::text AS tiers_id
     FROM lignes_ecriture l
     JOIN ecritures e ON e.id = l.ecriture_id
     JOIN journaux j ON j.id = e.journal_id
     JOIN comptes c ON c.id = l.compte_id
     WHERE (
            l.tiers_id = $1
            OR (
              $2::uuid IS NOT NULL
              AND l.compte_id = $2
              AND l.tiers_id IS NULL
              AND NOT EXISTS (
                SELECT 1 FROM tiers autre
                WHERE autre.actif = TRUE
                  AND autre.compte_id = $2
                  AND autre.id <> $1
              )
            )
          )
       AND ($3::date IS NULL OR e.date_ecriture >= $3::date)
       AND ($4::date IS NULL OR e.date_ecriture <= $4::date)
       AND ${sqlLigneProjetAutorise("l", 5)}
     ORDER BY e.date_ecriture, e.numero, l.id`,
    [
      opts.tiersId,
      opts.compteId || null,
      opts.dateDebut || null,
      opts.dateFin || null,
      projetsAutorises,
    ]
  );
}

export async function getMouvementsCompte(opts: {
  compteId: string;
  dateDebut?: string;
  dateFin?: string;
}) {
  const projetsAutorises = await idsProjetsRestriction();
  return query<{
    ligne_id: string;
    ecriture_id: string;
    date_ecriture: string;
    journal_code: string;
    numero_ecriture: number;
    libelle: string;
    libelle_piece: string;
    piece: string | null;
    debit: string;
    credit: string;
    devise: string;
    lettrage: string | null;
    compte_numero: string;
    tiers_id: string | null;
  }>(
    `SELECT l.id AS ligne_id, e.id AS ecriture_id, e.date_ecriture::text,
            j.code AS journal_code, e.numero AS numero_ecriture,
            COALESCE(l.libelle, e.libelle) AS libelle,
            e.libelle AS libelle_piece,
            e.piece,
            l.debit::text, l.credit::text,
            COALESCE(NULLIF(l.devise, ''), COALESCE(c.devise, 'CDF'), 'CDF') AS devise,
            l.lettrage,
            c.numero AS compte_numero,
            l.tiers_id::text AS tiers_id
     FROM lignes_ecriture l
     JOIN ecritures e ON e.id = l.ecriture_id
     JOIN journaux j ON j.id = e.journal_id
     JOIN comptes c ON c.id = l.compte_id
     WHERE l.compte_id = $1
       AND ($2::date IS NULL OR e.date_ecriture >= $2::date)
       AND ($3::date IS NULL OR e.date_ecriture <= $3::date)
       AND ${sqlLigneProjetAutorise("l", 4)}
     ORDER BY e.date_ecriture, e.numero, l.id`,
    [opts.compteId, opts.dateDebut || null, opts.dateFin || null, projetsAutorises]
  );
}

export async function getEtatParClasses(opts: {
  classes: number[];
  dateDebut?: string;
  dateFin?: string;
  exerciceId?: string;
  axeProjetId?: string;
  axeFondsId?: string;
  axeBailleurId?: string;
  strictDates?: boolean;
}) {
  const applyDates = !opts.exerciceId || opts.strictDates !== false;
  const projetsAutorises = await idsProjetsRestriction();
  return query<{
    classe: number;
    numero: string;
    libelle: string;
    devise: string;
    total_debit: string;
    total_credit: string;
    solde: string;
  }>(
    `SELECT c.classe, c.numero, c.libelle,
            COALESCE(NULLIF(TRIM(m.devise), ''), COALESCE(NULLIF(TRIM(c.devise), ''), 'CDF'), 'CDF') AS devise,
            COALESCE(SUM(m.debit),0)::text AS total_debit,
            COALESCE(SUM(m.credit),0)::text AS total_credit,
            (COALESCE(SUM(m.debit),0) - COALESCE(SUM(m.credit),0))::text AS solde
     FROM comptes c
     LEFT JOIN (
       SELECT l.compte_id, l.debit, l.credit, l.devise
       FROM lignes_ecriture l
       JOIN ecritures e ON e.id = l.ecriture_id
       WHERE ($4::uuid IS NULL OR e.exercice_id = $4)
         AND (
           $5::boolean = FALSE
           OR (
             ($2::date IS NULL OR e.date_ecriture >= $2::date)
             AND ($3::date IS NULL OR e.date_ecriture <= $3::date)
           )
         )
         AND ($6::uuid IS NULL OR l.axe_projet_id = $6)
         AND ($7::uuid IS NULL OR l.axe_fonds_id = $7)
         AND ($8::uuid IS NULL OR l.axe_bailleur_id = $8)
         AND ${sqlLigneProjetAutorise("l", 9)}
     ) m ON m.compte_id = c.id
     WHERE c.actif = TRUE
       AND c.classe = ANY($1::int[])
     GROUP BY c.classe, c.id, c.numero, c.libelle,
              COALESCE(NULLIF(TRIM(m.devise), ''), COALESCE(NULLIF(TRIM(c.devise), ''), 'CDF'), 'CDF')
     ORDER BY c.classe, c.numero`,
    [
      opts.classes,
      opts.dateDebut || null,
      opts.dateFin || null,
      opts.exerciceId || null,
      applyDates,
      opts.axeProjetId || null,
      opts.axeFondsId || null,
      opts.axeBailleurId || null,
      projetsAutorises,
    ]
  );
}

export function toCsv(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
) {
  const esc = (v: string | number | null | undefined) => {
    const s = v == null ? "" : String(v);
    if (/[;"\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  return [headers.map(esc).join(";"), ...rows.map((r) => r.map(esc).join(";"))].join(
    "\r\n"
  );
}
