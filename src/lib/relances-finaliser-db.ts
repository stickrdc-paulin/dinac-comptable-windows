import { query } from "./db";
import { normalizeDevise, roundMoney } from "./currency";
import { refusMontantAuDelaSolde } from "./relances-suivi";
import { soldeOuvertTiers } from "./relances-db";

export type RelanceFinalisee = {
  id: string;
  origine: string;
  origineId: string;
  tiersId: string | null;
  devise: "CDF" | "USD";
  montant: number;
  dateRelance: string;
  joursRetard: number;
  texte: string;
};

export async function listRelancesFinalisees(): Promise<RelanceFinalisee[]> {
  const res = await query<{
    id: string;
    origine: string;
    origine_id: string;
    tiers_id: string | null;
    devise: string;
    montant: string;
    date_relance: string;
    jours_retard: number;
    texte: string;
  }>(
    `SELECT id::text, origine, origine_id, tiers_id::text, devise,
            montant::text, date_relance::text, jours_retard, texte
     FROM relances_finalisees
     ORDER BY date_relance DESC, cree_le DESC`
  );
  return res.rows.map((r) => ({
    id: r.id,
    origine: r.origine,
    origineId: r.origine_id,
    tiersId: r.tiers_id,
    devise: r.devise === "USD" ? "USD" : "CDF",
    montant: Number(r.montant || 0),
    dateRelance: r.date_relance,
    joursRetard: Number(r.jours_retard || 0),
    texte: r.texte,
  }));
}

export function cleRelance(origine: string, origineId: string, devise: string): string {
  return `${origine}|${origineId}|${normalizeDevise(devise)}`;
}

export async function finaliserRelance(input: {
  origine: string;
  origineId: string;
  tiersId?: string | null;
  devise: string;
  montant: number;
  dateRelance: string;
  joursRetard: number;
  texte: string;
  projetId?: string | null;
  budgetLigneId?: string | null;
  utilisateurId: string;
}): Promise<RelanceFinalisee> {
  const origine = String(input.origine || "").trim();
  const origineId = String(input.origineId || "").trim();
  if (!origine || !origineId) {
    throw new Error("La ligne à relancer est obligatoire.");
  }
  const devise = normalizeDevise(input.devise);
  const montant = roundMoney(Math.abs(Number(input.montant || 0)));
  if (!(montant > 0)) throw new Error("Saisir une somme supérieure à zéro.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(input.dateRelance || ""))) {
    throw new Error("La date de relance est obligatoire.");
  }
  const texte = String(input.texte || "").trim();
  if (!texte) throw new Error("Le texte de relance est obligatoire.");
  if (input.tiersId) {
    const ouvert = await soldeOuvertTiers(input.tiersId, devise);
    if (ouvert > 0.009) {
      const refus = refusMontantAuDelaSolde(montant, ouvert, devise);
      if (refus) throw new Error(refus);
    }
  }
  const res = await query<{ id: string }>(
    `INSERT INTO relances_finalisees (
       origine, origine_id, tiers_id, devise, montant, date_relance,
       jours_retard, texte, axe_projet_id, budget_ligne_id, cree_par
     ) VALUES ($1, $2, $3, $4, $5, $6::date, $7, $8, $9, $10, $11)
     RETURNING id::text`,
    [
      origine,
      origineId,
      input.tiersId || null,
      devise,
      montant,
      input.dateRelance,
      Math.max(0, Math.round(Number(input.joursRetard || 0))),
      texte,
      input.projetId || null,
      input.budgetLigneId || null,
      input.utilisateurId,
    ]
  );
  return {
    id: res.rows[0].id,
    origine,
    origineId,
    tiersId: input.tiersId || null,
    devise,
    montant,
    dateRelance: input.dateRelance,
    joursRetard: Math.max(0, Math.round(Number(input.joursRetard || 0))),
    texte,
  };
}
