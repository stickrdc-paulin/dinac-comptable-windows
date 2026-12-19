import { query } from "./db";
import { listBudgetLignes } from "./budget";
import {
  aujourdhuiKinshasa,
  compteDansPlan,
  isTypeEcheance,
  libelleSuivi,
  lignesConstatation,
  messageEcheance,
  penaliteDue,
  prefixesBudgetSuivi,
  roundMoney,
  suiviEcheance,
  type ComptePlanRef,
  type EcheanceMontants,
  type TypeEcheance,
} from "./echeances";

export type EcheanceRow = {
  id: string;
  type_echeance: TypeEcheance;
  libelle: string;
  devise: "CDF" | "USD";
  montant_principal: string;
  avec_interet: boolean;
  montant_interet: string;
  montant_penalite: string;
  compte_principal_id: string | null;
  compte_charge_id: string | null;
  compte_dette_id: string | null;
  compte_charge_interet_id: string | null;
  compte_charge_penalite_id: string | null;
  compte_dette_accessoire_id: string | null;
  date_echeance: string;
  date_rappel: string | null;
  budget_ligne_id: string | null;
  rh_paiement_id: string | null;
  axe_projet_id: string | null;
  ecriture_constatation_id: string | null;
  regle: boolean;
  notes: string | null;
};

async function comptesPlan(): Promise<ComptePlanRef[]> {
  const res = await query<ComptePlanRef>(
    `SELECT id, numero, libelle, classe,
            COALESCE(autorise_saisie, TRUE) AS autorise_saisie,
            actif
     FROM comptes
     WHERE actif = TRUE
     ORDER BY numero`
  );
  return res.rows;
}

async function compteParId(id: string | null | undefined) {
  if (!id) return null;
  const res = await query<ComptePlanRef>(
    `SELECT id, numero, libelle, classe,
            COALESCE(autorise_saisie, TRUE) AS autorise_saisie,
            actif
     FROM comptes WHERE id = $1`,
    [id]
  );
  return res.rows[0] || null;
}

export async function compteIdParNumero(numero: string) {
  const res = await query<{ id: string }>(
    `SELECT id FROM comptes
     WHERE numero = $1 AND actif = TRUE
       AND COALESCE(autorise_saisie, TRUE) = TRUE
     LIMIT 1`,
    [numero]
  );
  return res.rows[0]?.id || null;
}

function montantsDepuisRow(r: EcheanceRow): EcheanceMontants {
  return {
    type: r.type_echeance,
    devise: r.devise === "USD" ? "USD" : "CDF",
    montantPrincipal: Number(r.montant_principal || 0),
    avecInteret: !!r.avec_interet,
    montantInteret: Number(r.montant_interet || 0),
    montantPenalite: Number(r.montant_penalite || 0),
    comptePrincipalId: r.compte_principal_id || "",
    compteChargeId: r.compte_charge_id || "",
    compteDetteId: r.compte_dette_id || "",
    compteChargeInteretId: r.compte_charge_interet_id || "",
    compteChargePenaliteId: r.compte_charge_penalite_id || "",
    compteDetteAccessoireId: r.compte_dette_accessoire_id || "",
  };
}

export async function listEcheancesSuivi(exerciceId: string | null) {
  const jour = aujourdhuiKinshasa();
  const rows = await query<EcheanceRow>(
    `SELECT id, type_echeance, libelle, devise,
            montant_principal::text, avec_interet, montant_interet::text,
            montant_penalite::text, compte_principal_id, compte_charge_id,
            compte_dette_id, compte_charge_interet_id, compte_charge_penalite_id,
            compte_dette_accessoire_id, date_echeance::text, date_rappel::text,
            budget_ligne_id, rh_paiement_id, axe_projet_id,
            ecriture_constatation_id, regle, notes
     FROM echeances
     ORDER BY date_echeance, cree_le`
  );

  const echeances = rows.rows.map((r) => {
    const suivi = suiviEcheance({
      dateEcheance: r.date_echeance,
      dateRappel: r.date_rappel,
      aujourdhui: jour,
      regle: r.regle,
    });
    return {
      ...r,
      suivi,
      suiviLibelle: libelleSuivi(suivi),
      penaliteDue: penaliteDue({
        suivi,
        montantPenalite: Number(r.montant_penalite || 0),
      }),
      porteAuBilan: !!r.ecriture_constatation_id,
    };
  });

  const rh = await query<{
    id: string;
    libelle: string;
    montant: string;
    statut: string;
    date_prevue: string | null;
    agent_nom: string;
    ecriture_id: string | null;
  }>(
    `SELECT p.id, p.libelle, p.montant::text, p.statut, p.date_prevue::text,
            a.nom AS agent_nom, p.ecriture_id
     FROM rh_paiements p
     JOIN rh_agents a ON a.id = p.agent_id
     WHERE p.statut NOT IN ('paye', 'annule')
     ORDER BY p.date_prevue NULLS LAST, a.nom`
  );

  const salaires = rh.rows.map((p) => {
    const suivi = p.date_prevue
      ? suiviEcheance({
          dateEcheance: p.date_prevue,
          dateRappel: p.date_prevue,
          aujourdhui: jour,
        })
      : "programme";
    return {
      id: p.id,
      type: "salaire" as const,
      libelle: `${p.agent_nom} — ${p.libelle}`,
      montant: Number(p.montant || 0),
      devise: "CDF" as const,
      dateEcheance: p.date_prevue,
      suivi,
      suiviLibelle: libelleSuivi(suivi),
      statutRh: p.statut,
      porteAuBilan: !!p.ecriture_id,
    };
  });

  const budget = exerciceId ? await listBudgetLignes(exerciceId) : [];
  const budgetSuivi = budget
    .filter((l) => l.actif && prefixesBudgetSuivi(l.compte_prefixe))
    .map((l) => ({
      id: l.id,
      type: prefixesBudgetSuivi(l.compte_prefixe),
      code: l.code,
      libelle: l.libelle,
      prefixe: l.compte_prefixe,
      montant: Number(l.montant_previsionnel || 0),
      axe: l.axe_libelle || l.axe_code || "",
    }));

  const comptes = (await comptesPlan()).filter((c) => compteDansPlan(c));

  return { jour, echeances, salaires, budgetSuivi, comptes };
}

export async function creerEcheance(input: {
  type: string;
  libelle: string;
  devise: string;
  montantPrincipal: number;
  avecInteret: boolean;
  montantInteret: number;
  montantPenalite: number;
  comptePrincipalId?: string;
  compteChargeId?: string;
  compteDetteId?: string;
  compteChargeInteretId?: string;
  compteChargePenaliteId?: string;
  compteDetteAccessoireId?: string;
  dateEcheance: string;
  dateRappel?: string;
  budgetLigneId?: string;
  rhPaiementId?: string;
  axeProjetId?: string;
  notes?: string;
  utilisateurId: string;
}) {
  if (!isTypeEcheance(input.type)) {
    throw new Error("TYPE_ECHEANCE_INVALIDE");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dateEcheance)) {
    throw new Error("DATE_INVALIDE");
  }
  const devise = input.devise === "USD" ? "USD" : "CDF";
  const ids = [
    input.comptePrincipalId,
    input.compteChargeId,
    input.compteDetteId,
    input.compteChargeInteretId,
    input.compteChargePenaliteId,
    input.compteDetteAccessoireId,
  ].filter(Boolean) as string[];
  for (const id of ids) {
    const c = await compteParId(id);
    if (!compteDansPlan(c)) throw new Error("COMPTE_HORS_PLAN");
  }
  if (roundMoney(input.montantPenalite) > 0 && !input.compteChargePenaliteId) {
    throw new Error("PENALITE_HORS_PLAN");
  }
  if (input.avecInteret && roundMoney(input.montantInteret) > 0) {
    if (!input.compteChargeInteretId || !input.compteDetteAccessoireId) {
      throw new Error("COMPTE_PLAN_REQUIS");
    }
  }

  const res = await query<{ id: string }>(
    `INSERT INTO echeances (
       type_echeance, libelle, devise, montant_principal, avec_interet,
       montant_interet, montant_penalite, compte_principal_id, compte_charge_id,
       compte_dette_id, compte_charge_interet_id, compte_charge_penalite_id,
       compte_dette_accessoire_id, date_echeance, date_rappel, budget_ligne_id,
       rh_paiement_id, axe_projet_id, notes, cree_par
     ) VALUES (
       $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20
     ) RETURNING id`,
    [
      input.type,
      input.libelle.trim(),
      devise,
      roundMoney(input.montantPrincipal),
      !!input.avecInteret,
      input.avecInteret ? roundMoney(input.montantInteret) : 0,
      roundMoney(input.montantPenalite),
      input.comptePrincipalId || null,
      input.compteChargeId || null,
      input.compteDetteId || null,
      input.compteChargeInteretId || null,
      input.compteChargePenaliteId || null,
      input.compteDetteAccessoireId || null,
      input.dateEcheance,
      input.dateRappel || null,
      input.budgetLigneId || null,
      input.rhPaiementId || null,
      input.axeProjetId || null,
      input.notes || null,
      input.utilisateurId,
    ]
  );
  return res.rows[0];
}

export async function preparerConstatation(id: string) {
  const res = await query<EcheanceRow>(
    `SELECT id, type_echeance, libelle, devise,
            montant_principal::text, avec_interet, montant_interet::text,
            montant_penalite::text, compte_principal_id, compte_charge_id,
            compte_dette_id, compte_charge_interet_id, compte_charge_penalite_id,
            compte_dette_accessoire_id, date_echeance::text, date_rappel::text,
            budget_ligne_id, rh_paiement_id, axe_projet_id,
            ecriture_constatation_id, regle, notes
     FROM echeances WHERE id = $1`,
    [id]
  );
  const row = res.rows[0];
  if (!row) throw new Error("ECHEANCE_INTROUVABLE");
  if (row.ecriture_constatation_id) throw new Error("DEJA_PORTE");
  const suivi = suiviEcheance({
    dateEcheance: row.date_echeance,
    dateRappel: row.date_rappel,
    aujourdhui: aujourdhuiKinshasa(),
    regle: row.regle,
  });
  const built = lignesConstatation(montantsDepuisRow(row), suivi);
  if (!built.ok) throw new Error(built.code);
  for (const l of built.lignes) {
    const c = await compteParId(l.compteId);
    if (!compteDansPlan(c)) throw new Error("COMPTE_HORS_PLAN");
  }
  return { row, suivi, lignes: built.lignes };
}

export async function marquerPorte(id: string, ecritureId: string) {
  await query(
    `UPDATE echeances
     SET ecriture_constatation_id = $2, modifie_le = NOW()
     WHERE id = $1`,
    [id, ecritureId]
  );
}

export { messageEcheance };
