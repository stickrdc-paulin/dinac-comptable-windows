import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { canSaisirEcritures } from "@/lib/roles";
import { lirePortesAutorisees } from "@/lib/droits-journaux";
import { journalLibelleAvecCode } from "@/lib/saisie-journal";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { getExerciceCourant } from "@/lib/exercice";
import { dateDuJourLubumbashi, type LigneAssistee } from "@/lib/saisie-assistee";
import { SaisieAssisteeClient } from "./SaisieAssisteeClient";

export const dynamic = "force-dynamic";

export default async function SaisieAssisteePage() {
  const user = await getCurrentUser();
  await ensureSycebnlSchema();
  const exercice = await getExerciceCourant();
  const journauxClotures = Boolean(exercice?.journauxClotures);
  const journauxAutorises = user ? await lirePortesAutorisees(user.id) : null;
  const journauxVisibles =
    journauxAutorises && journauxAutorises.length > 0
      ? journauxAutorises
      : ["VE", "AC", "TR", "OD"];

  const [comptes, axes, modeles, abonnements, brouillard, releves, recentes] = await Promise.all([
    query<{ id: string; numero: string; libelle: string }>(
      `SELECT id, numero, libelle FROM comptes
       WHERE actif = TRUE AND COALESCE(autorise_saisie, TRUE) = TRUE
       ORDER BY numero`
    ),
    query<{ id: string; code: string; libelle: string; type_axe: string }>(
      `SELECT id, code, libelle, type_axe FROM axes_analytiques
       WHERE actif = TRUE AND type_axe = 'projet' ORDER BY code`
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
       ORDER BY e.date_ecriture DESC, e.numero DESC
       LIMIT 20`
    ),
  ]);

  return (
    <AppFrame>
      <h1>Saisie assistée</h1>
      <p className="page-sub">
        Modèles, abonnements, lot, brouillard et propositions depuis le relevé.
        Une pièce reste au brouillard tant qu’elle n’est pas validée. Chaque
        devise CDF ou USD s’équilibre seule, sans conversion. Les journaux
        s’affichent ET, ST, OI et OD. Au brouillard, une pièce jointe ou un
        motif d’absence accompagne la pièce. Une pièce déjà présente est
        signalée. Une extourne se prépare ici et n’entre dans les livres
        qu’après validation.
      </p>
      <p className="page-sub">
        Journaux ouverts à votre compte :{" "}
        {journauxVisibles.map((j) => journalLibelleAvecCode(j)).join(" · ")}.
        {journauxAutorises && journauxAutorises.length > 0
          ? " Les autres journaux sont fermés par l’ordonnateur."
          : " Aucune restriction de journal n’est posée."}
      </p>
      <SaisieAssisteeClient
        canWrite={Boolean(user && canSaisirEcritures(user.role) && !journauxClotures)}
        journauxAutorises={journauxVisibles}
        aujourdhui={dateDuJourLubumbashi()}
        comptes={comptes.rows}
        projets={axes.rows}
        modeles={modeles.rows}
        abonnements={abonnements.rows}
        brouillard={brouillard.rows}
        releves={releves.rows}
        recentes={recentes.rows}
      />
    </AppFrame>
  );
}
