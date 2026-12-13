import { AppFrame } from "@/components/AppFrame";
import { getBalance, getEtatParClasses } from "@/lib/accounting";
import { getBilanSycebnl } from "@/lib/bilan";
import { getExerciceCourant } from "@/lib/exercice";
import { query } from "@/lib/db";
import { EtatsClient } from "./EtatsClient";

export default async function EtatsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; debut?: string; fin?: string }>;
}) {
  const sp = await searchParams;
  const type = sp.type || "bilan";
  const exercice = await getExerciceCourant();
  const dateDebut = sp.debut || exercice?.dateDebut || "";
  const dateFin = sp.fin || exercice?.dateFin || "";

  let lignes: Array<{
    classe: number;
    numero: string;
    libelle: string;
    total_debit: string;
    total_credit: string;
    solde: string;
  }> = [];
  let bilan = null as Awaited<ReturnType<typeof getBilanSycebnl>> | null;

  if (type === "bilan") {
    bilan = await getBilanSycebnl({
      dateDebut: dateDebut || undefined,
      dateFin: dateFin || undefined,
      exerciceId: exercice?.id,
    });
  } else if (type === "cdr" || type === "emplois-ressources") {
    const res = await getEtatParClasses({
      classes: [6, 7],
      dateDebut: dateDebut || undefined,
      dateFin: dateFin || undefined,
      exerciceId: exercice?.id,
    });
    lignes = res.rows;
  } else if (type === "situation") {
    const res = await getEtatParClasses({
      classes: [1, 2, 3, 4, 5],
      dateDebut: dateDebut || undefined,
      dateFin: dateFin || undefined,
      exerciceId: exercice?.id,
    });
    lignes = res.rows;
  } else {
    const [bal, classesMap] = await Promise.all([
      getBalance({
        dateDebut: dateDebut || undefined,
        dateFin: dateFin || undefined,
        exerciceId: exercice?.id,
      }),
      query<{ numero: string; classe: number }>(
        `SELECT numero, classe FROM comptes WHERE actif = TRUE`
      ),
    ]);
    const byNum = new Map(classesMap.rows.map((c) => [c.numero, c.classe]));
    lignes = bal.rows.map((r) => ({
      classe: byNum.get(r.numero) || 0,
      numero: r.numero,
      libelle: r.libelle,
      total_debit: r.total_debit,
      total_credit: r.total_credit,
      solde: r.solde,
    }));
  }

  const totalCharges = lignes
    .filter((l) => l.classe === 6)
    .reduce((s, l) => s + Number(l.total_debit) - Number(l.total_credit), 0);
  const totalProduits = lignes
    .filter((l) => l.classe === 7)
    .reduce((s, l) => s + Number(l.total_credit) - Number(l.total_debit), 0);

  return (
    <AppFrame>
      <h1>États financiers · OHADA SYCEBNL</h1>
      <p className="page-sub">
        Bilan professionnel, Emplois–ressources, compte de résultat et balance
        {exercice ? ` · exercice ${exercice.code}` : ""}
      </p>
      <EtatsClient
        type={type}
        dateDebut={dateDebut}
        dateFin={dateFin}
        lignes={lignes}
        totalCharges={totalCharges}
        totalProduits={totalProduits}
        resultat={totalProduits - totalCharges}
        bilan={bilan}
      />
    </AppFrame>
  );
}
