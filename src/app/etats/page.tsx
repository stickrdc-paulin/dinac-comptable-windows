import { AppFrame } from "@/components/AppFrame";
import { getBalance, getEtatParClasses } from "@/lib/accounting";
import { getBilanSycebnl } from "@/lib/bilan";
import { ensureBudgetSeed } from "@/lib/budget";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { getControlesEtats } from "@/lib/etats-controles";
import {
  getCompteExploitation,
  getEmploisRessources,
  getExecutionBudgetaire,
  getRecoTresorerie,
  listAxesProjet,
} from "@/lib/etats-sycebnl";
import { getExerciceCourant } from "@/lib/exercice";
import { listAxes } from "@/lib/axes";
import { query } from "@/lib/db";
import { EtatsClient } from "./EtatsClient";

export const dynamic = "force-dynamic";

type LigneEtat = {
  classe: number;
  numero: string;
  libelle: string;
  devise?: string;
  total_debit: string;
  total_credit: string;
  solde: string;
};

async function loadCdrN1(
  exerciceId?: string,
  axeProjetId?: string,
  axeFondsId?: string,
  axeBailleurId?: string
) {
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
    axeProjetId: axeProjetId || undefined,
    axeFondsId: axeFondsId || undefined,
    axeBailleurId: axeBailleurId || undefined,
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
  exerciceId?: string,
  axeProjetId?: string,
  axeFondsId?: string,
  axeBailleurId?: string
): Promise<LigneEtat[]> {
  const [bal, classesMap] = await Promise.all([
    getBalance({
      dateDebut: dateDebut || undefined,
      dateFin: dateFin || undefined,
      exerciceId,
      axeProjetId: axeProjetId || undefined,
      axeFondsId: axeFondsId || undefined,
      axeBailleurId: axeBailleurId || undefined,
      strictDates: true,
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
    devise: r.devise || "CDF",
    total_debit: r.total_debit,
    total_credit: r.total_credit,
    solde: r.solde,
  }));
}

const TYPES_5 = new Set([
  "emplois-ressources",
  "execution-budgetaire",
  "reco-tresorerie",
  "bilan",
  "compte-exploitation",
  "tout",
]);

export default async function EtatsPage({
  searchParams,
}: {
  searchParams: Promise<{
    type?: string;
    debut?: string;
    fin?: string;
    projet?: string;
    fonds?: string;
    bailleur?: string;
  }>;
}) {
  await ensureSycebnlSchema();
  const sp = await searchParams;
  const type = sp.type || "bilan";
  const exercice = await getExerciceCourant();
  if (exercice?.id) {
    await ensureBudgetSeed(exercice.id);
  }
  const dateDebut = sp.debut || exercice?.dateDebut || "";
  const dateFin = sp.fin || exercice?.dateFin || "";
  const axeProjetId = sp.projet || "";
  const axeFondsId = sp.fonds || "";
  const axeBailleurId = sp.bailleur || "";
  const period = {
    dateDebut: dateDebut || undefined,
    dateFin: dateFin || undefined,
    exerciceId: exercice?.id,
    axeProjetId: axeProjetId || undefined,
    axeFondsId: axeFondsId || undefined,
    axeBailleurId: axeBailleurId || undefined,
    strictDates: true as const,
  };

  let lignes: LigneEtat[] = [];
  let lignesBalance: LigneEtat[] = [];
  let bilan = null as Awaited<ReturnType<typeof getBilanSycebnl>> | null;
  let emploisRessources = null as Awaited<
    ReturnType<typeof getEmploisRessources>
  > | null;
  let compteExploitation = null as Awaited<
    ReturnType<typeof getCompteExploitation>
  > | null;
  let recoTresorerie = null as Awaited<
    ReturnType<typeof getRecoTresorerie>
  > | null;
  let executionBudgetaire = null as Awaited<
    ReturnType<typeof getExecutionBudgetaire>
  > | null;
  let controles = null as Awaited<ReturnType<typeof getControlesEtats>> | null;
  let totalChargesN1: number | undefined;
  let totalProduitsN1: number | undefined;
  let resultatN1: number | undefined;

  const [axes, axesFonds, axesBailleur] = await Promise.all([
    listAxesProjet(),
    listAxes({ typeAxe: "fonds", actifsSeuls: true }),
    listAxes({ typeAxe: "bailleur", actifsSeuls: true }),
  ]);
  controles = await getControlesEtats(period);

  if (type === "tout") {
    const [bilanRes, er, expl, reco, exec, balRes, n1] = await Promise.all([
      getBilanSycebnl(period),
      getEmploisRessources(period),
      getCompteExploitation(period),
      getRecoTresorerie(period),
      getExecutionBudgetaire(period),
      loadBalanceLignes(
        dateDebut,
        dateFin,
        exercice?.id,
        axeProjetId,
        axeFondsId,
        axeBailleurId
      ),
      loadCdrN1(exercice?.id, axeProjetId, axeFondsId, axeBailleurId),
    ]);
    bilan = bilanRes;
    emploisRessources = er;
    compteExploitation = expl;
    recoTresorerie = reco;
    executionBudgetaire = exec;
    lignesBalance = balRes;
    totalChargesN1 = n1.totalChargesN1;
    totalProduitsN1 = n1.totalProduitsN1;
    resultatN1 = n1.resultatN1;
  } else if (type === "bilan" || type === "annexes") {
    bilan = await getBilanSycebnl(period);
  } else if (type === "emplois-ressources") {
    emploisRessources = await getEmploisRessources(period);
  } else if (type === "compte-exploitation") {
    compteExploitation = await getCompteExploitation(period);
  } else if (type === "reco-tresorerie") {
    recoTresorerie = await getRecoTresorerie(period);
  } else if (type === "execution-budgetaire") {
    executionBudgetaire = await getExecutionBudgetaire(period);
  } else if (type === "cdr") {
    const res = await getEtatParClasses({ classes: [6, 7], ...period });
    lignes = res.rows;
    const n1 = await loadCdrN1(
      exercice?.id,
      axeProjetId,
      axeFondsId,
      axeBailleurId
    );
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
    lignes = await loadBalanceLignes(
      dateDebut,
      dateFin,
      exercice?.id,
      axeProjetId,
      axeFondsId,
      axeBailleurId
    );
  }

  const totalCharges = lignes
    .filter((l) => l.classe === 6)
    .reduce((s, l) => s + Number(l.total_debit) - Number(l.total_credit), 0);
  const totalProduits = lignes
    .filter((l) => l.classe === 7)
    .reduce((s, l) => s + Number(l.total_credit) - Number(l.total_debit), 0);

  const sousTitre = TYPES_5.has(type)
    ? "Cinq états financiers SYCEBNL projet / ONG"
    : "Consultation complémentaire";

  return (
    <AppFrame>
      <h1>États financiers · OHADA SYCEBNL</h1>
      <p className="page-sub">
        {sousTitre}
        {exercice ? ` · exercice ${exercice.code}` : ""}
        {" · soldes natifs CDF | USD · même source que Balance, bilan et projets"}
      </p>
      <EtatsClient
        type={type}
        dateDebut={dateDebut}
        dateFin={dateFin}
        axeProjetId={axeProjetId}
        axeFondsId={axeFondsId}
        axeBailleurId={axeBailleurId}
        axesProjet={axes.rows}
        axesFonds={axesFonds}
        axesBailleur={axesBailleur}
        lignes={lignes}
        lignesBalance={lignesBalance}
        totalCharges={totalCharges}
        totalProduits={totalProduits}
        resultat={totalProduits - totalCharges}
        bilan={bilan}
        emploisRessources={emploisRessources}
        compteExploitation={compteExploitation}
        recoTresorerie={recoTresorerie}
        executionBudgetaire={executionBudgetaire}
        controles={controles}
        totalChargesN1={totalChargesN1}
        totalProduitsN1={totalProduitsN1}
        resultatN1={resultatN1}
      />
    </AppFrame>
  );
}
