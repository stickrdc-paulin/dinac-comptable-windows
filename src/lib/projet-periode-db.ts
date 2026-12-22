import { query } from "./db";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";
import {
  dateJourLubumbashi,
  messageErreurPeriode,
  refusEcriturePeriodeProjet,
  type DatesProjet,
} from "./projet-periode";

type ProjetRow = {
  id: string;
  code: string;
  date_ouverture: string | null;
  date_debut_preparation: string | null;
  date_debut_execution: string | null;
  date_fin: string | null;
  clos: boolean;
};

function datesDepuisRow(row: ProjetRow): DatesProjet {
  return {
    code: row.code,
    dateOuverture: row.date_ouverture,
    dateDebutPreparation: row.date_debut_preparation,
    dateDebutExecution: row.date_debut_execution,
    dateFin: row.date_fin,
    clos: row.clos,
  };
}

export async function lireProjetPeriode(axeProjetId: string): Promise<ProjetRow | null> {
  await ensureSycebnlSchema();
  const res = await query<ProjetRow>(
    `SELECT id, code,
            date_ouverture::text, date_debut_preparation::text,
            date_debut_execution::text, date_fin::text,
            COALESCE(clos, FALSE) AS clos
     FROM axes_analytiques
     WHERE id = $1 AND type_axe = 'projet'`,
    [axeProjetId]
  );
  return res.rows[0] || null;
}

async function naturePiece(opts: {
  budgetLigneId?: string | null;
  lignes: Array<{ compteId: string; debit: number; credit: number }>;
}): Promise<{ nature: "ressource" | "depense" | "autre"; phaseLigne: string | null }> {
  const budgetLigneId = String(opts.budgetLigneId || "").trim();
  if (budgetLigneId) {
    const ligne = await query<{ type_ligne: string | null; phase_projet: string | null }>(
      `SELECT type_ligne, phase_projet FROM budget_lignes WHERE id = $1`,
      [budgetLigneId]
    );
    const row = ligne.rows[0];
    if (row?.type_ligne === "ressource") {
      return { nature: "ressource", phaseLigne: null };
    }
    if (row?.type_ligne === "depense") {
      return { nature: "depense", phaseLigne: row.phase_projet };
    }
  }

  const ids = [...new Set(opts.lignes.map((l) => l.compteId).filter(Boolean))];
  if (ids.length === 0) return { nature: "autre", phaseLigne: null };
  const comptes = await query<{ id: string; classe: number }>(
    `SELECT id, classe FROM comptes WHERE id = ANY($1::uuid[])`,
    [ids]
  );
  const classes = new Map(comptes.rows.map((c) => [c.id, Number(c.classe)]));
  const depense = opts.lignes.some((l) => {
    const classe = classes.get(l.compteId) || 0;
    return (classe === 2 || classe === 6) && Number(l.debit || 0) > Number(l.credit || 0);
  });
  if (depense) return { nature: "depense", phaseLigne: null };
  const ressource = opts.lignes.some((l) => {
    const classe = classes.get(l.compteId) || 0;
    return classe === 1 || classe === 7 || classe === 4;
  });
  if (ressource) return { nature: "ressource", phaseLigne: null };
  return { nature: "autre", phaseLigne: null };
}

export async function assertEcriturePeriodeProjet(opts: {
  axeProjetId?: string | null;
  dateEcriture: string;
  budgetLigneId?: string | null;
  lignes: Array<{
    compteId: string;
    debit: number;
    credit: number;
    axeProjetId?: string | null;
  }>;
  reportsOuReevaluation?: boolean;
  clotureProjet?: boolean;
}): Promise<void> {
  if (opts.reportsOuReevaluation) return;
  const ids = new Set<string>();
  const principal = String(opts.axeProjetId || "").trim();
  if (principal) ids.add(principal);
  for (const l of opts.lignes) {
    const id = String(l.axeProjetId || "").trim();
    if (id) ids.add(id);
  }
  if (ids.size === 0) return;

  const nature = await naturePiece({
    budgetLigneId: opts.budgetLigneId,
    lignes: opts.lignes,
  });

  for (const id of ids) {
    const projet = await lireProjetPeriode(id);
    if (!projet) throw new Error("AXE_PROJET_REQUIS");
    const refus = refusEcriturePeriodeProjet({
      projet: datesDepuisRow(projet),
      dateEcriture: opts.dateEcriture,
      nature: nature.nature,
      phaseLigne: nature.phaseLigne,
      aujourdhui: dateJourLubumbashi(),
      clotureProjet: Boolean(opts.clotureProjet) && id === principal,
    });
    if (refus) throw new Error(refus);
  }
}

export function messageErreurPeriodeSafe(msg: string): string {
  return messageErreurPeriode(msg);
}
