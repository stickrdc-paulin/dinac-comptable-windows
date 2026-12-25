import Link from "next/link";
import { notFound } from "next/navigation";
import { AppFrame } from "@/components/AppFrame";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import { getCurrentUser } from "@/lib/auth";
import { canSaisirEcritures } from "@/lib/roles";
import { getEcritureDetail } from "@/lib/accounting";
import { DupliquerPiece } from "./DupliquerPiece";
import { normalizeDevise, type DeviseCode } from "@/lib/currency";
import {
  contrevaleurPieceDepuisLignes,
  montantPieceAffiche,
  pieceEquilibreePourEcran,
  totauxPieceDepuisLignes,
} from "@/lib/piece-devises";
import {
  journalLibelleAvecCode,
  journalSaisieDepuisCode,
} from "@/lib/saisie-journal";
import { EcritureLignesTable } from "./EcritureLignesTable";
import { referencePieceJournal } from "@/lib/piece-journal";

export default async function EcritureDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [detail, user] = await Promise.all([
    getEcritureDetail(id),
    getCurrentUser(),
  ]);
  if (!detail) notFound();
  const peutDupliquer = Boolean(user && canSaisirEcritures(user.role));
  const premiere = detail.lignes[0];

  const { entete, lignes } = detail;
  const nomJournal = journalLibelleAvecCode(entete.journal, entete.journal_libelle);
  const codeJournalListe = journalSaisieDepuisCode(entete.journal);
  const totauxPiece = totauxPieceDepuisLignes(lignes);
  const contrevaleur = contrevaleurPieceDepuisLignes(lignes);
  const equilibre = pieceEquilibreePourEcran(totauxPiece, {
    ecritureChange: Boolean(entete.ecriture_change),
    piece: entete.piece,
    contrevaleurDebit: contrevaleur.debit,
    contrevaleurCredit: contrevaleur.credit,
  });
  const devises = [
    ...new Set(lignes.map((l) => normalizeDevise(l.devise))),
  ] as DeviseCode[];
  const devisePiece = devises.length === 1 ? devises[0] : "USD";
  const montant = montantPieceAffiche(totauxPiece);

  return (
    <AppFrame>
      <h1>
        Écriture n° {entete.numero}
      </h1>
      <p className="page-sub">
        <Link href={`/journaux?code=${codeJournalListe}`}>
          ← Retour aux écritures ({nomJournal})
        </Link>
        {" · "}
        <Link href="/saisie-assistee">Nouvelle saisie</Link>
      </p>
      <p className="no-print">
        <BoutonImprimer label="Imprimer la pièce" />
      </p>
      {peutDupliquer && premiere?.axe_projet_id ? (
        <DupliquerPiece
          journalCode={entete.journal}
          dateEcriture={entete.date_ecriture}
          piece={entete.piece || ""}
          libelle={entete.libelle}
          axeProjetId={premiere.axe_projet_id}
          axeFondsId={premiere.axe_fonds_id || ""}
          axeBailleurId={premiere.axe_bailleur_id || ""}
          budgetLigneId={
            lignes.find((l) => l.budget_ligne_id)?.budget_ligne_id || ""
          }
          ecritureId={entete.id}
          lignes={lignes.map((l) => ({
            compteId: l.compte_id,
            libelle: l.libelle || undefined,
            debit: Number(l.debit),
            credit: Number(l.credit),
            devise: l.devise,
            tiersId: l.tiers_id || undefined,
            axeProjetId: l.axe_projet_id || undefined,
          }))}
        />
      ) : null}

      <div className="panel detail-drawer">
        <div className="grid-form">
          <div>
            <span className="muted">Exercice</span>
            <div>{entete.exercice_code}</div>
          </div>
          <div>
            <span className="muted">Journal</span>
            <div>
              {nomJournal}
            </div>
          </div>
          <div>
            <span className="muted">Date</span>
            <div>{entete.date_ecriture}</div>
          </div>
          <div>
            <span className="muted">N° pièce</span>
            <div>
              {referencePieceJournal({
                piece: entete.piece,
                pieceJointeNom: entete.piece_jointe_nom,
                journal: entete.journal,
                numero: entete.numero,
              }) || "—"}
            </div>
          </div>
          <div>
            <span className="muted">Montant de la pièce</span>
            <div>
              {montant}
              {" · "}
              {equilibre ? (
                <span className="badge ok">Équilibrée</span>
              ) : (
                <span className="badge warn">Non équilibrée</span>
              )}
            </div>
          </div>
          <div>
            <span className="muted">Saisi par</span>
            <div>{entete.saisi_par}</div>
          </div>
        </div>
        <p style={{ margin: "0.35rem 0 0" }}>
          <strong>{entete.libelle}</strong>
        </p>
      </div>

      <div className="panel">
        <h2>Comptes mouvementés</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Débit et crédit par compte (lecture comptable précise), devise native
          de chaque ligne.
        </p>
        <EcritureLignesTable
          lignes={lignes}
          libelleEntete={entete.libelle}
          totaux={totauxPiece}
          devisePiece={devisePiece}
        />
      </div>
    </AppFrame>
  );
}
