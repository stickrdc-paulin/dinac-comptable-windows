import { AppFrame } from "@/components/AppFrame";
import { query } from "@/lib/db";
import {
  getGrandLivre,
  getSoldesOuvertureGrandLivre,
} from "@/lib/accounting";
import { getExerciceCourant } from "@/lib/exercice";
import { GrandLivreClient } from "./GrandLivreClient";

export default async function GrandLivrePage({
  searchParams,
}: {
  searchParams: Promise<{
    compteId?: string;
    debut?: string;
    fin?: string;
  }>;
}) {
  const sp = await searchParams;
  const exercice = await getExerciceCourant();
  const compteId = sp.compteId || "";
  const dateDebut = sp.debut || exercice?.dateDebut || "";
  const dateFin = sp.fin || exercice?.dateFin || "";

  const [comptes, mouvements, soldesRes] = await Promise.all([
    query<{ id: string; numero: string; libelle: string }>(
      `SELECT id, numero, libelle FROM comptes WHERE actif = TRUE ORDER BY numero`
    ),
    getGrandLivre({
      compteId: compteId || undefined,
      dateDebut: dateDebut || undefined,
      dateFin: dateFin || undefined,
      exerciceId: exercice?.id,
    }),
    getSoldesOuvertureGrandLivre({
      compteId: compteId || undefined,
      dateDebut: dateDebut || undefined,
      exerciceId: exercice?.id,
    }),
  ]);

  const soldesOuverture: Record<string, number> = {};
  for (const row of soldesRes.rows) {
    soldesOuverture[row.compte_id] = Number(row.solde) || 0;
  }

  return (
    <AppFrame>
      <h1>Grand livre</h1>
      <p className="page-sub">
        Mouvements d&apos;un compte, avec le solde qui évolue
        {exercice ? ` — exercice ${exercice.code}` : ""}
      </p>
      <p className="muted gl-aide">
        Chaque compte est présenté à part : solde d&apos;ouverture, mouvements
        en débit ou crédit, puis solde de clôture. « Solde après mouvement » =
        solde du compte juste après la ligne.
      </p>
      <GrandLivreClient
        comptes={comptes.rows}
        compteId={compteId}
        dateDebut={dateDebut}
        dateFin={dateFin}
        mouvements={mouvements.rows}
        soldesOuverture={soldesOuverture}
      />
    </AppFrame>
  );
}
