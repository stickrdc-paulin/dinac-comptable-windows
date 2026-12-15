import { AppFrame } from "@/components/AppFrame";
import { getBalance, getEtatParClasses } from "@/lib/accounting";
import { getBilanSycebnl } from "@/lib/bilan";
import { getExerciceCourant } from "@/lib/exercice";
import { query } from "@/lib/db";
import { EtatsClient } from "./EtatsClient";

type LigneEtat = {
  classe: number;
  numero: string;
  libelle: string;
  total_debit: string;
  total_credit: string;
  solde: string;
};

async function loadCdrN1(exerciceId?: string) {
  const prev = await query<{
    id: string;
    date_debut: string;
    date_fin: string;
  }>(
    `SELECT id, date_debut::text, date_fin::text FROM exercices
     WHERE date_debut < COALESCE(
       (SELECT date_debut FROM exercices WHERE id = $1),
       CURRENT_DATE
     )
     ORDER BY date_debut DESC LIMIT 1`,
    [exerciceId || null]
  );
  const p = prev.rows[0];
  if (!p) return {};
  const prevEtat = await getEtatParClasses({
    classes: [6, 7],
    dateDebut: p.date_debut,
    dateFin: p.date_fin,
    exerciceId: p.id,
  });
  const totalChargesN1 = prevEtat.rows
    .filter((l) => l.classe === 6)
    .reduce((s, l) => s + Number(l.total_debit) - Number(l.total_credit), 0);
  const totalProduitsN1 = prevEtat.rows
    .filter((l) => l.classe === 7)
    .reduce((s, l) => s + Number(l.total_credit) - Number(l.total_debit), 0);
  return {
    totalChargesN1,
    totalProduitsN1,
    resultatN1: totalProduitsN1 - totalChargesN1,
  };
}

async function loadBalanceLignes(
  dateDebut: string,
  dateFin: string,
  exerciceId?: string
): Promise<LigneEtat[]> {
  const [bal, classesMap] = await Promise.all([
    getBalance({
      dateDebut: dateDebut || undefined,
      dateFin: dateFin || undefined,
      exerciceId,
    }),
    query<{ numero: string; classe: number }>(
      `SELECT numero, classe FROM comptes WHERE actif = TRUE`
    ),
  ]);
  const byNum = new Map(classesMap.rows.map((c) => [c.numero, c.classe]));
  return bal.rows.map((r) => ({
    classe: byNum.get(r.numero) || 0,
    numero: r.numero,
    libelle: r.libelle,
    total_debit: r.total_debit,
    total_credit: r.total_credit,
    solde: r.solde,
  }));
}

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
  const period = {
    dateDebut: dateDebut || undefined,
    dateFin: dateFin || undefined,
    exerciceId: exercice?.id,
  };

  let lignes: LigneEtat[] = [];
  let lignesBalance: LigneEtat[] = [];
  let bilan = null as Awaited<ReturnType<typeof getBilanSycebnl>> | null;
  let totalChargesN1: number | undefined;
  let totalProduitsN1: number | undefined;
  let resultatN1: number | undefined;

  if (type === "tout") {
    const [bilanRes, cdrRes, balRes, n1] = await Promise.all([
      getBilanSycebnl(period),
      getEtatParClasses({ classes: [6, 7], ...period }),
      loadBalanceLignes(dateDebut, dateFin, exercice?.id),
      loadCdrN1(exercice?.id),
    ]);
    bilan = bilanRes;
    lignes = cdrRes.rows;
    lignesBalance = balRes;
    totalChargesN1 = n1.totalChargesN1;
    totalProduitsN1 = n1.totalProduitsN1;
    resultatN1 = n1.resultatN1;
  } else if (type === "bilan" || type === "annexes") {
    bilan = await getBilanSycebnl(period);
  } else if (type === "cdr" || type === "emplois-ressources") {
    const res = await getEtatParClasses({ classes: [6, 7], ...period });
    lignes = res.rows;
    const n1 = await loadCdrN1(exercice?.id);
    totalChargesN1 = n1.totalChargesN1;
    totalProduitsN1 = n1.totalProduitsN1;
    resultatN1 = n1.resultatN1;
  } else if (type === "situation") {
    const res = await getEtatParClasses({
      classes: [1, 2, 3, 4, 5],
      ...period,
    });
    lignes = res.rows;
  } else {
    lignes = await loadBalanceLignes(dateDebut, dateFin, exercice?.id);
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
        Bilan PDF formel · CDR · Emplois–ressources · Annexes · Tout voir
        {exercice ? ` · exercice ${exercice.code}` : ""}
      </p>
      <EtatsClient
        type={type}
        dateDebut={dateDebut}
        dateFin={dateFin}
        lignes={lignes}
        lignesBalance={lignesBalance}
        totalCharges={totalCharges}
        totalProduits={totalProduits}
        resultat={totalProduits - totalCharges}
        bilan={bilan}
        totalChargesN1={totalChargesN1}
        totalProduitsN1={totalProduitsN1}
        resultatN1={resultatN1}
      />
    </AppFrame>
  );
}
