import Link from "next/link";
import { notFound } from "next/navigation";
import { AppFrame } from "@/components/AppFrame";
import { getEcritureDetail } from "@/lib/accounting";
import {
  formatMontantDevise,
  normalizeDevise,
  type DeviseCode,
} from "@/lib/currency";
import {
  journalLibelleAvecCode,
  journalSaisieDepuisCode,
} from "@/lib/saisie-journal";
import { EcritureLignesTable } from "./EcritureLignesTable";

export default async function EcritureDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const detail = await getEcritureDetail(id);
  if (!detail) notFound();

  const { entete, lignes } = detail;
  const nomJournal = journalLibelleAvecCode(entete.journal, entete.journal_libelle);
  const codeJournalListe = journalSaisieDepuisCode(entete.journal);
  const totalDebit = lignes.reduce((s, l) => s + Number(l.debit), 0);
  const totalCredit = lignes.reduce((s, l) => s + Number(l.credit), 0);
  const equilibre = Math.abs(totalDebit - totalCredit) < 0.005;
  const devises = [
    ...new Set(lignes.map((l) => normalizeDevise(l.devise))),
  ] as DeviseCode[];
  const devisePiece = devises.length === 1 ? devises[0] : "CDF";
  const montant = formatMontantDevise(totalDebit, devisePiece);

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
        <Link href="/ecritures">Nouvelle saisie</Link>
      </p>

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
            <div>{entete.piece || "—"}</div>
          </div>
          <div>
            <span className="muted">Montant de la pièce</span>
            <div>
              {montant}
              {devises.length > 1 ? " (totaux multi-devises — détail ci-dessous)" : ""}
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
          totalDebit={totalDebit}
          totalCredit={totalCredit}
          devisePiece={devisePiece}
        />
      </div>
    </AppFrame>
  );
}
