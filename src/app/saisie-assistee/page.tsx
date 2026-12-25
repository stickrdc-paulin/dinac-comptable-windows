import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { canEcrireDirectement, canSaisirEcritures } from "@/lib/roles";
import { journalAutorise, lirePortesAutorisees } from "@/lib/droits-journaux";
import {
  journauxVisiblesSaisie,
  libellePorteSaisie,
  porteSaisieDepuisCode,
  portesSaisieVisibles,
} from "@/lib/saisie-journal";
import { query } from "@/lib/db";
import { nouvelleSaisieAutoriseeSurCompte } from "@/lib/sycebnl-plan-lock";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { getExerciceCourant } from "@/lib/exercice";
import { getTauxPairJour } from "@/lib/taux-change";
import { dateDuJourLubumbashi, type LigneAssistee } from "@/lib/saisie-assistee";
import { ensureBudgetSeed, listBudgetLignes } from "@/lib/budget";
import {
  filtrerAxesProjet,
  filtrerBrouillardPourProjets,
  idsProjetsRestriction,
  sqlPieceProjetAutorise,
} from "@/lib/droits-projets";
import { listProjetBailleurs } from "@/lib/projet-bailleurs";
import { completerComptesBrouillard } from "@/lib/saisie-assistee-db";
import { lirePrefillSaisie } from "@/lib/relances-suivi";
import { SaisieAssisteeClient } from "./SaisieAssisteeClient";

export const dynamic = "force-dynamic";

export default async function SaisieAssisteePage({
  searchParams,
}: {
  searchParams: Promise<{
    journal?: string;
    porte?: string;
    parcours?: string;
    tiersId?: string;
    nomOccasionnel?: string;
    compteId?: string;
    montant?: string;
    devise?: string;
    libelle?: string;
    date?: string;
    projetId?: string;
    budgetLigneId?: string;
    plafond?: string;
    jours?: string;
    depuis?: string;
  }>;
}) {
  const user = await getCurrentUser();
  const sp = await searchParams;
  const prefillRelance = lirePrefillSaisie(sp);
  const achatCreditDemande = String(sp.parcours || "") === "achat-credit";
  const porteDemandee = achatCreditDemande
    ? ""
    : porteSaisieDepuisCode(
        prefillRelance?.porte || sp.porte || sp.journal || ""
      );
  await ensureSycebnlSchema();
  const exercice = await getExerciceCourant();
  if (exercice?.id) await ensureBudgetSeed(exercice.id);
  const budgetLignes = exercice?.id ? await listBudgetLignes(exercice.id) : [];
  const projetBailleurs = await listProjetBailleurs();
  const projetsAutorises = await idsProjetsRestriction();
  const journauxClotures = Boolean(exercice?.journauxClotures);
  const peutSaisir = Boolean(user && canSaisirEcritures(user.role) && !journauxClotures);
  const peutEcrireDirect = Boolean(
    user && canEcrireDirectement(user.role) && !journauxClotures
  );
  const portes = user ? await lirePortesAutorisees(user.id) : null;
  const today = dateDuJourLubumbashi();
  const tauxPair = await getTauxPairJour(today);

  const [comptes, journaux, axes, modeles, abonnements, brouillard, releves, recentes, ecritures, tiers] =
    await Promise.all([
      query<{
        id: string;
        numero: string;
        libelle: string;
        devise: string;
        classe: number;
        sens_solde: string;
      }>(
        `SELECT id, numero, libelle, devise, classe,
                COALESCE(sens_solde, 'debiteur') AS sens_solde
         FROM comptes
         WHERE actif = TRUE AND COALESCE(autorise_saisie, TRUE) = TRUE
         ORDER BY numero`
      ),
      query<{ code: string; libelle: string }>(
        `SELECT code, libelle FROM journaux ORDER BY code`
      ),
      query<{
        id: string;
        code: string;
        libelle: string;
        type_axe: string;
        date_ouverture: string | null;
        date_debut_preparation: string | null;
        date_debut_execution: string | null;
        date_fin: string | null;
        clos: boolean;
      }>(
        `SELECT id, code, libelle, type_axe,
                date_ouverture::text, date_debut_preparation::text,
                date_debut_execution::text, date_fin::text,
                COALESCE(clos, FALSE) AS clos
         FROM axes_analytiques
         WHERE actif = TRUE ORDER BY type_axe, code`
      ),
      query<{
        id: string;
        code: string;
        libelle: string;
        journal_code: string;
      }>(`SELECT id, code, libelle, journal_code FROM modeles_ecriture ORDER BY code`),
      query<{
        id: string;
        libelle: string;
        journal_code: string;
        periodicite: string;
        date_prochaine: string;
        actif: boolean;
      }>(
        `SELECT id, libelle, journal_code, periodicite, date_prochaine::text, actif
         FROM abonnements_ecriture ORDER BY date_prochaine, libelle`
      ),
      query<{
        id: string;
        origine: string;
        journal_code: string;
        date_ecriture: string;
        libelle: string;
        piece: string | null;
        lignes: LigneAssistee[];
        motif_absence: string | null;
        piece_jointe_nom: string | null;
      }>(
        `SELECT id, origine, journal_code, date_ecriture::text, libelle, piece, lignes,
                motif_absence, piece_jointe_nom
         FROM brouillard_ecritures
         WHERE statut = 'brouillon'
         ORDER BY date_ecriture, cree_le`
      ),
      query<{
        id: string;
        date_operation: string;
        libelle: string;
        montant: string;
        devise: string | null;
        banque: string;
      }>(
        `SELECT r.id, r.date_operation::text, r.libelle, r.montant::text, r.devise, b.code AS banque
         FROM releves_bancaires r
         JOIN comptes_bancaires b ON b.id = r.compte_bancaire_id
         WHERE NOT EXISTS (
           SELECT 1 FROM brouillard_ecritures f
           WHERE f.releve_id = r.id AND f.statut IN ('brouillon', 'en_cours', 'valide')
         )
         ORDER BY r.date_operation DESC
         LIMIT 100`
      ),
      query<{
        id: string;
        numero: number;
        date_ecriture: string;
        libelle: string;
        journal_code: string;
      }>(
        `SELECT e.id::text, e.numero, e.date_ecriture::text, e.libelle, j.code AS journal_code
         FROM ecritures e
         JOIN journaux j ON j.id = e.journal_id
         WHERE ${sqlPieceProjetAutorise("e", 1)}
         ORDER BY e.date_ecriture DESC, e.numero DESC
         LIMIT 20`,
        [projetsAutorises]
      ),
      query<{
        id: string;
        numero: number;
        date_ecriture: string;
        piece: string | null;
        piece_jointe_nom: string | null;
        libelle: string;
        journal: string;
        saisi_par: string;
        cree_le: string;
        total_debit: string;
        total_credit: string;
        debit_cdf: string;
        credit_cdf: string;
        debit_usd: string;
        credit_usd: string;
        axe_projet: string | null;
        devise: string;
      }>(
        `SELECT e.id, e.numero, e.date_ecriture::text, e.piece, e.piece_jointe_nom,
                e.libelle, j.code AS journal, u.login AS saisi_par,
                e.cree_le::text AS cree_le,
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
                (
                  SELECT a.code FROM axes_analytiques a
                  WHERE a.id = (
                    SELECT l2.axe_projet_id FROM lignes_ecriture l2
                    WHERE l2.ecriture_id = e.id AND l2.axe_projet_id IS NOT NULL
                    LIMIT 1
                  )
                ) AS axe_projet,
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
         WHERE ${sqlPieceProjetAutorise("e", 1)}
         GROUP BY e.id, j.code, u.login, e.cree_le
         ORDER BY e.date_ecriture DESC, e.cree_le DESC, e.numero DESC
         LIMIT 50`,
        [projetsAutorises]
      ),
      query<{
        id: string;
        code: string;
        nom: string;
        type_tiers: string;
        actif: boolean;
        compte_id: string | null;
      }>(
        `SELECT id, code, nom, type_tiers, actif, compte_id::text AS compte_id
         FROM tiers
         WHERE actif = TRUE
         ORDER BY nom, code`
      ),
    ]);

  const axesVisibles = filtrerAxesProjet(axes.rows, projetsAutorises);
  const brouillardComplet = await completerComptesBrouillard(brouillard.rows);
  const brouillardVisible = filtrerBrouillardPourProjets(
    brouillardComplet,
    projetsAutorises
  );

  const journauxPorte = journauxVisiblesSaisie(journaux.rows).filter((j) =>
    user ? journalAutorise(user.role, portes, j.code) : false
  );
  const portesOuvertes = portesSaisieVisibles(
    journauxPorte.map((j) => j.code),
    user?.role
  );

  return (
    <AppFrame>
      <h1>Saisie des écritures</h1>
      <p className="page-sub">
        {achatCreditDemande && peutSaisir
          ? "Achat à crédit : charge ou immobilisation contre fournisseur. Ce n’est pas une sortie de trésorerie. Fournisseur, projet, ligne budgétaire de dépense et date d’échéance obligatoires. USD et CDF restent séparés."
          : peutEcrireDirect
          ? "Choisir la porte, saisir la pièce, puis écrire dans les livres ou placer au brouillard. USD et CDF restent séparés."
          : peutSaisir
            ? "Choisir la porte, saisir la pièce, placer au brouillard. USD et CDF restent séparés. Les livres ne changent qu’après validation par l’ordonnateur ou le validateur."
            : "Consultation seule. Le Lecteur ne saisit pas."}
      </p>
      <p className="page-sub">
        Portes ouvertes :{" "}
        {[
          ...(peutSaisir ? ["Achats à crédit"] : []),
          ...portesOuvertes.map((porte) => libellePorteSaisie(porte)),
        ].join(" · ") || "aucune"}
        .
      </p>
      {journauxClotures ? (
        <p className="error">
          Les journaux de l’exercice {exercice?.code} sont clos. Aucune nouvelle
          pièce n’est acceptée. Voir Clôture d’exercice.
        </p>
      ) : null}
      <SaisieAssisteeClient
        canWrite={peutSaisir}
        peutEcrireDirect={peutEcrireDirect}
        journaux={journauxPorte}
        journalInitial={sp.journal || ""}
        porteInitiale={porteDemandee || sp.porte || ""}
        achatCreditInitial={achatCreditDemande}
        prefillRelance={prefillRelance}
        role={user?.role || ""}
        comptesPiece={comptes.rows.filter((c) =>
          nouvelleSaisieAutoriseeSurCompte(c)
        )}
        axes={axesVisibles}
        projetBailleurs={projetBailleurs}
        ecritures={ecritures.rows}
        tiers={tiers.rows}
        tauxAchatUsdInitial={tauxPair.tauxAchatUsd}
        tauxVenteUsdInitial={tauxPair.tauxVenteUsd}
        tauxDirectionUsdInitial={tauxPair.tauxDirectionUsd}
        aujourdhui={today}
        comptes={comptes.rows
          .filter((c) => nouvelleSaisieAutoriseeSurCompte(c))
          .map((c) => ({
            id: c.id,
            numero: c.numero,
            libelle: c.libelle,
          }))}
        projets={axesVisibles.filter(
          (a) => a.type_axe === "projet" && !a.clos
        )}
        budgetLignes={budgetLignes
          .filter((l) => l.actif)
          .map((l) => ({
            id: l.id,
            code: l.code,
            libelle: l.libelle,
            compte_prefixe: l.compte_prefixe,
            axe_projet_id: l.axe_projet_id,
            type_ligne: l.type_ligne,
            phase_projet: l.phase_projet,
          }))}
        modeles={modeles.rows}
        abonnements={abonnements.rows}
        brouillard={brouillardVisible}
        releves={releves.rows}
        recentes={recentes.rows}
      />
    </AppFrame>
  );
}
