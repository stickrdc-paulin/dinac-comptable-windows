import { AppFrame } from "@/components/AppFrame";
import { query } from "@/lib/db";
import { getGrandLivre } from "@/lib/accounting";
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

  const [comptes, mouvements] = await Promise.all([
    query<{ id: string; numero: string; libelle: string }>(
      `SELECT id, numero, libelle FROM comptes WHERE actif = TRUE ORDER BY numero`
    ),
    getGrandLivre({
      compteId: compteId || undefined,
      dateDebut: dateDebut || undefined,
      dateFin: dateFin || undefined,
      exerciceId: exercice?.id,
    }),
  ]);

  return (
    <AppFrame>
      <h1>Grand livre</h1>
      <p className="page-sub">
        Mouvements par compte avec solde cumulé
        {exercice ? ` — exercice ${exercice.code}` : ""}
      </p>
      <GrandLivreClient
        comptes={comptes.rows}
        compteId={compteId}
        dateDebut={dateDebut}
        dateFin={dateFin}
        mouvements={mouvements.rows}
      />
    </AppFrame>
  );
}
