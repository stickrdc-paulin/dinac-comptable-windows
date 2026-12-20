import { AppFrame } from "@/components/AppFrame";
import { listEcrituresJournal } from "@/lib/accounting";
import { getExerciceCourant } from "@/lib/exercice";
import { query } from "@/lib/db";
import {
  journalSaisieDepuisCode,
  journauxVisiblesConsultation,
} from "@/lib/saisie-journal";
import { JournauxClient } from "./JournauxClient";

export default async function JournauxPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; debut?: string; fin?: string }>;
}) {
  const sp = await searchParams;
  const exercice = await getExerciceCourant();
  const codeBrut = sp.code || "";
  const code = codeBrut ? journalSaisieDepuisCode(codeBrut) : "";
  const dateDebut = sp.debut || exercice?.dateDebut || "";
  const dateFin = sp.fin || exercice?.dateFin || "";

  const [journaux, ecritures] = await Promise.all([
    query<{ code: string; libelle: string; type_journal: string }>(
      `SELECT code, libelle, type_journal FROM journaux ORDER BY code`
    ),
    listEcrituresJournal({
      journalCode: code || undefined,
      dateDebut: dateDebut || undefined,
      dateFin: dateFin || undefined,
      exerciceId: exercice?.id,
      limit: 150,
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
        code={code}
        dateDebut={dateDebut}
        dateFin={dateFin}
      />
    </AppFrame>
  );
}
