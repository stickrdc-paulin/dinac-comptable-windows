import { AppFrame } from "@/components/AppFrame";
import { query } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canSaisirEcritures } from "@/lib/roles";
import { lirePortesAutorisees } from "@/lib/droits-journaux";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { getTauxPairJour } from "@/lib/taux-change";
import { getExerciceCourant } from "@/lib/exercice";
import Link from "next/link";
import { EcrituresClient } from "./EcrituresClient";

export default async function EcrituresPage({
  searchParams,
}: {
  searchParams: Promise<{ journal?: string }>;
}) {
  const user = await getCurrentUser();
  const sp = await searchParams;
  const journalInitial = sp.journal || "";

  await ensureSycebnlSchema();
  const exercice = await getExerciceCourant();
  const journauxClotures = Boolean(exercice?.journauxClotures);
  const journauxAutorises = user ? await lirePortesAutorisees(user.id) : null;
  const today = new Date().toISOString().slice(0, 10);
  const tauxPair = await getTauxPairJour(today);

  const [comptes, journaux, axes, ecritures] = await Promise.all([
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
       WHERE actif = TRUE
         AND COALESCE(autorise_saisie, TRUE) = TRUE
       ORDER BY numero`
    ),
    query<{ code: string; libelle: string }>(
      `SELECT code, libelle FROM journaux ORDER BY code`
    ),
    query<{ id: string; code: string; libelle: string; type_axe: string }>(
      `SELECT id, code, libelle, type_axe FROM axes_analytiques
       WHERE actif = TRUE ORDER BY type_axe, code`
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
       GROUP BY e.id, j.code, u.login, e.cree_le
       ORDER BY e.date_ecriture DESC, e.cree_le DESC, e.numero DESC
       LIMIT 50`
    ),
  ]);

  return (
    <AppFrame>
      <h1>Saisie d&apos;écritures</h1>
      <p className="page-sub">
        Modèles, abonnements, lot, brouillard et relevé :{" "}
        <Link href="/saisie-assistee">Saisie assistée</Link>.
      </p>
      <p className="page-sub">
        Quatre portes ouvrent la saisie : Entrées de trésorerie, Sorties de trésorerie,
        Opérations internes, Opérations diverses. Le journal choisi ouvre la pièce.
        Entrées de trésorerie : fonds qui entrent. Sorties de trésorerie : fonds qui sortent.
        Opérations internes : virements internes seulement, compte d’origine et
        compte de destination. Opérations diverses doit contenir au moins un virement interne
        et au moins une entrée ou une sortie de fonds. Choix des comptes suit la
        porte : réception de fonds sur Entrées, sortie de fonds sur Sorties.
        Ajouter une ligne conserve la saisie et ajoute une autre contrepartie
        et un autre compte de trésorerie. Les lignes ajoutées suivent la
        devise de la pièce. Plan comptable centralisé, axes, pièces jointes.
      </p>
      <p className="page-sub">
        Droits par journal : l’ordonnateur peut n’ouvrir que certains journaux
        à un compte. Sans restriction, les quatre portes restent ouvertes.
      </p>
      {journauxClotures ? (
        <p className="error">
          Les journaux de l’exercice {exercice?.code} sont clos. Aucune nouvelle
          pièce n’est acceptée. Voir Clôture d’exercice.
        </p>
      ) : null}
      <EcrituresClient
        comptes={comptes.rows}
        journaux={journaux.rows}
        axes={axes.rows}
        ecritures={ecritures.rows}
        canWrite={
          Boolean(user && canSaisirEcritures(user.role) && !journauxClotures)
        }
        journalInitial={journalInitial}
        journauxAutorises={journauxAutorises}
        tauxAchatUsdInitial={tauxPair.tauxAchatUsd}
        tauxVenteUsdInitial={tauxPair.tauxVenteUsd}
        tauxDirectionUsdInitial={tauxPair.tauxDirectionUsd}
      />
    </AppFrame>
  );
}
