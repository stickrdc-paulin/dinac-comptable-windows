import { query } from "@/lib/db";

function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

export type SoldesFondsProjet = {
  axeId: string;
  /** Ressources mises à disposition (écritures cl.7, sinon budget 7xx / envelope). */
  fondsDecaisses: number;
  /** Emplois / dépenses (écritures cl.6 + immobilisations cl.2). */
  fondsUtilises: number;
  /** Décaissés − utilisés. */
  fondsDisponible: number;
  sourceDecaisses: "ecritures" | "budget" | "aucun";
};

/**
 * Soldes fonds par axe projet pour un exercice.
 * Décaissés : ressources cl.7 des écritures rattachées au projet ;
 * à défaut budget prévisionnel 7xx (puis envelope totale) rattaché au projet.
 * Utilisés : emplois cl.6 + acquisitions cl.2 des écritures du projet.
 */
export async function getSoldesFondsParProjets(
  exerciceId: string | null
): Promise<Record<string, SoldesFondsProjet>> {
  const mvt = await query<{
    axe_projet_id: string;
    classe: number;
    total_debit: string;
    total_credit: string;
  }>(
    `SELECT l.axe_projet_id, c.classe,
            COALESCE(SUM(ROUND(l.debit * COALESCE(NULLIF(l.taux_cdf, 0), 1), 2)), 0)::text AS total_debit,
            COALESCE(SUM(ROUND(l.credit * COALESCE(NULLIF(l.taux_cdf, 0), 1), 2)), 0)::text AS total_credit
     FROM lignes_ecriture l
     JOIN comptes c ON c.id = l.compte_id
     JOIN ecritures e ON e.id = l.ecriture_id
     WHERE l.axe_projet_id IS NOT NULL
       AND c.actif = TRUE
       AND c.classe IN (2, 6, 7)
       AND ($1::uuid IS NULL OR e.exercice_id = $1)
     GROUP BY l.axe_projet_id, c.classe`,
    [exerciceId]
  );

  const budget = await query<{
    axe_projet_id: string;
    compte_prefixe: string;
    montant: string;
  }>(
    `SELECT axe_projet_id, compte_prefixe, SUM(montant_previsionnel)::text AS montant
     FROM budget_lignes
     WHERE actif = TRUE
       AND axe_projet_id IS NOT NULL
       AND ($1::uuid IS NULL OR exercice_id = $1)
     GROUP BY axe_projet_id, compte_prefixe`,
    [exerciceId]
  );

  const byId: Record<string, SoldesFondsProjet> = {};

  function ensure(id: string): SoldesFondsProjet {
    if (!byId[id]) {
      byId[id] = {
        axeId: id,
        fondsDecaisses: 0,
        fondsUtilises: 0,
        fondsDisponible: 0,
        sourceDecaisses: "aucun",
      };
    }
    return byId[id];
  }

  for (const r of mvt.rows) {
    const s = ensure(r.axe_projet_id);
    const d = Number(r.total_debit);
    const c = Number(r.total_credit);
    if (r.classe === 7) {
      s.fondsDecaisses = roundMoney(s.fondsDecaisses + (c - d));
      if (s.fondsDecaisses !== 0) s.sourceDecaisses = "ecritures";
    } else {
      s.fondsUtilises = roundMoney(s.fondsUtilises + (d - c));
    }
  }

  const budgetByProjet: Record<
    string,
    { ressources: number; total: number }
  > = {};
  for (const b of budget.rows) {
    const id = b.axe_projet_id;
    if (!budgetByProjet[id]) budgetByProjet[id] = { ressources: 0, total: 0 };
    const m = Number(b.montant);
    budgetByProjet[id].total = roundMoney(budgetByProjet[id].total + m);
    if (String(b.compte_prefixe || "").startsWith("7")) {
      budgetByProjet[id].ressources = roundMoney(
        budgetByProjet[id].ressources + m
      );
    }
    ensure(id);
  }

  for (const [id, bud] of Object.entries(budgetByProjet)) {
    const s = ensure(id);
    if (s.sourceDecaisses !== "ecritures" || s.fondsDecaisses <= 0) {
      const fromBudget =
        bud.ressources > 0 ? bud.ressources : bud.total > 0 ? bud.total : 0;
      if (fromBudget > 0) {
        s.fondsDecaisses = fromBudget;
        s.sourceDecaisses = "budget";
      }
    }
    s.fondsDisponible = roundMoney(s.fondsDecaisses - s.fondsUtilises);
  }

  for (const s of Object.values(byId)) {
    s.fondsDecaisses = roundMoney(s.fondsDecaisses);
    s.fondsUtilises = roundMoney(s.fondsUtilises);
    s.fondsDisponible = roundMoney(s.fondsDecaisses - s.fondsUtilises);
  }

  return byId;
}
