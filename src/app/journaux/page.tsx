import { AppFrame } from "@/components/AppFrame";
import { getExerciceCourant } from "@/lib/exercice";
import { query } from "@/lib/db";
import { listEcrituresJournal, getTotauxJournal } from "@/lib/accounting";
import {
  journalConsultationDepuisCode,
  journauxVisiblesConsultation,
} from "@/lib/saisie-journal";
import { JournauxClient } from "./JournauxClient";

export default async function JournauxPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; debut?: string; fin?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const exercice = await getExerciceCourant();
  const codeBrut = sp.code || "";
  const code = codeBrut ? journalConsultationDepuisCode(codeBrut) : "";
  const dateDebut = sp.debut || exercice?.dateDebut || "";
  const dateFin = sp.fin || exercice?.dateFin || "";

  const [journaux, ecritures, totaux] = await Promise.all([
    query<{ code: string; libelle: string; type_journal: string }>(
      `SELECT code, libelle, type_journal FROM journaux ORDER BY code`
    ),
    listEcrituresJournal({
      journalCode: code || undefined,
      dateDebut: dateDebut || undefined,
      dateFin: dateFin || undefined,
      exerciceId: exercice?.id,
      limit: 5000,
    }),
    getTotauxJournal({
      journalCode: code || undefined,
      dateDebut: dateDebut || undefined,
      dateFin: dateFin || undefined,
      exerciceId: exercice?.id,
    }),
  ]);

  return (
    <AppFrame>
      <h1>Journaux</h1>
      <p className="page-sub">
        Consultation des écritures par journal et période — montant de chaque
        pièce en résumé ; détail des comptes au clic
      </p>
      <JournauxClient
        journaux={journauxVisiblesConsultation(journaux.rows)}
        ecritures={ecritures.rows}
        totaux={totaux}
        code={code}
        dateDebut={dateDebut}
        dateFin={dateFin}
        recherche={sp.q || ""}
      />
    </AppFrame>
  );
}
