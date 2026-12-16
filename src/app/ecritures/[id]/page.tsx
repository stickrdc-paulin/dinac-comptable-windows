import Link from "next/link";
import { notFound } from "next/navigation";
import { AppFrame } from "@/components/AppFrame";
import { getEcritureDetail } from "@/lib/accounting";

export default async function EcritureDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const detail = await getEcritureDetail(id);
  if (!detail) notFound();

  const { entete, lignes } = detail;
  const totalDebit = lignes.reduce((s, l) => s + Number(l.debit), 0);
  const totalCredit = lignes.reduce((s, l) => s + Number(l.credit), 0);
  const equilibre = Math.abs(totalDebit - totalCredit) < 0.005;
  const montant = totalDebit.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return (
    <AppFrame>
      <h1>
        Écriture {entete.journal}-{entete.numero}
      </h1>
      <p className="page-sub">
        <Link href={`/journaux?code=${entete.journal}`}>
          ← Retour aux écritures ({entete.journal_libelle})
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
              {entete.journal_libelle} ({entete.journal})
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
          Débit et crédit par compte (lecture comptable précise).
        </p>
        <table className="table">
          <thead>
            <tr>
              <th>Compte</th>
              <th>Libellé</th>
              <th className="num">Débit</th>
              <th className="num">Crédit</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((l) => (
              <tr key={l.id}>
                <td>
                  {l.numero} — {l.compte_libelle}
                </td>
                <td>{l.libelle || entete.libelle}</td>
                <td className="num">
                  {Number(l.debit) > 0 ? Number(l.debit).toFixed(2) : ""}
                </td>
                <td className="num">
                  {Number(l.credit) > 0 ? Number(l.credit).toFixed(2) : ""}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={2}>Totaux</th>
              <th className="num">{totalDebit.toFixed(2)}</th>
              <th className="num">{totalCredit.toFixed(2)}</th>
            </tr>
          </tfoot>
        </table>
      </div>
    </AppFrame>
  );
}
