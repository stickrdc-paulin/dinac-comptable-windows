import { query, withTransaction } from "./db";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";
import { phaseBudgetDemandee } from "./projet-periode";
import {
  harmoniserPrefixeBudget,
  prefixeBudgetAutomatique,
  typeLigneDepuisCompte,
  typeLigneEnregistre,
} from "./budget-saisie-regles";
import {
  modificationExigeAvenant,
  REFUS_AVENANT_DEPENSE,
  valideParAvenant,
  type EtatLigneBudget,
} from "./budget-avenant-regles";

export type AvenantBudget = {
  id: string;
  budget_ligne_id: string;
  statut: "propose" | "valide" | "refuse";
  motif: string;
  code: string;
  libelle: string;
  ancien_montant_previsionnel: number;
  ancien_montant_previsionnel_usd: number;
  ancien_phase_projet: string | null;
  ancien_compte_prefixe: string;
  ancien_axe_code: string | null;
  montant_previsionnel: number;
  montant_previsionnel_usd: number;
  phase_projet: string | null;
  compte_prefixe: string;
  axe_code: string | null;
  montant_engagement: number;
  montant_engagement_usd: number;
  valide_par: string | null;
  cree_le: string;
};

type LigneCourante = {
  id: string;
  exercice_id: string;
  code: string;
  libelle: string;
  compte_prefixe: string;
  montant_previsionnel: string;
  montant_previsionnel_usd: string;
  type_ligne: string | null;
  phase_projet: string | null;
  axe_projet_id: string | null;
  axe_fonds_id: string | null;
  axe_bailleur_id: string | null;
};

function etatDepuisLigne(ligne: LigneCourante): EtatLigneBudget {
  return {
    typeLigne: typeLigneEnregistre(ligne),
    comptePrefixe: ligne.compte_prefixe,
    montantPrevisionnel: Number(ligne.montant_previsionnel || 0),
    montantPrevisionnelUsd: Number(ligne.montant_previsionnel_usd || 0),
    phaseProjet: ligne.phase_projet,
    axeProjetId: ligne.axe_projet_id,
    axeFondsId: ligne.axe_fonds_id,
    axeBailleurId: ligne.axe_bailleur_id,
  };
}

async function lireLigne(id: string) {
  const res = await query<LigneCourante>(
    `SELECT id, exercice_id, code, libelle, compte_prefixe,
            montant_previsionnel::text,
            COALESCE(montant_previsionnel_usd, 0)::text AS montant_previsionnel_usd,
            type_ligne, phase_projet, axe_projet_id, axe_fonds_id, axe_bailleur_id
     FROM budget_lignes WHERE id = $1`,
    [id]
  );
  return res.rows[0] || null;
}

async function resoudreAxe(axeId: string | null) {
  if (!axeId) return { projet: null, fonds: null, bailleur: null };
  const tip = await query<{ type_axe: string; actif: boolean; clos: boolean }>(
    `SELECT type_axe, actif, COALESCE(clos, FALSE) AS clos
     FROM axes_analytiques WHERE id = $1`,
    [axeId]
  );
  const row = tip.rows[0];
  if (!row) throw new Error("AXE_INTROUVABLE");
  if (!row.actif) throw new Error("AXE_INACTIF");
  if (row.type_axe === "projet") {
    if (row.clos) throw new Error("PROJET_CLOS");
    return { projet: axeId, fonds: null, bailleur: null };
  }
  if (row.type_axe === "fonds") {
    return { projet: null, fonds: axeId, bailleur: null };
  }
  if (row.type_axe === "bailleur") {
    return { projet: null, fonds: null, bailleur: axeId };
  }
  throw new Error("AXE_TYPE_INVALIDE");
}

export async function listAvenantsBudget(
  exerciceId: string
): Promise<AvenantBudget[]> {
  await ensureSycebnlSchema();
  const res = await query<{
    id: string;
    budget_ligne_id: string;
    statut: AvenantBudget["statut"];
    motif: string;
    code: string;
    libelle: string;
    ancien_montant_previsionnel: string;
    ancien_montant_previsionnel_usd: string;
    ancien_phase_projet: string | null;
    ancien_compte_prefixe: string;
    ancien_axe_code: string | null;
    montant_previsionnel: string;
    montant_previsionnel_usd: string;
    phase_projet: string | null;
    compte_prefixe: string;
    axe_code: string | null;
    montant_engagement: string;
    montant_engagement_usd: string;
    valide_par: string | null;
    cree_le: string;
  }>(
    `SELECT a.id, a.budget_ligne_id, a.statut, a.motif,
            b.code, b.libelle,
            COALESCE(b.montant_engagement, 0)::text AS montant_engagement,
            COALESCE(b.montant_engagement_usd, 0)::text AS montant_engagement_usd,
            a.ancien_montant_previsionnel::text,
            a.ancien_montant_previsionnel_usd::text,
            a.ancien_phase_projet, a.ancien_compte_prefixe,
            COALESCE(ap0.code, af0.code, ab0.code) AS ancien_axe_code,
            a.montant_previsionnel::text,
            a.montant_previsionnel_usd::text,
            a.phase_projet, a.compte_prefixe,
            COALESCE(ap.code, af.code, ab.code) AS axe_code,
            a.valide_par, a.cree_le::text
     FROM budget_avenants a
     JOIN budget_lignes b ON b.id = a.budget_ligne_id
     LEFT JOIN axes_analytiques ap0 ON ap0.id = a.ancien_axe_projet_id
     LEFT JOIN axes_analytiques af0 ON af0.id = a.ancien_axe_fonds_id
     LEFT JOIN axes_analytiques ab0 ON ab0.id = a.ancien_axe_bailleur_id
     LEFT JOIN axes_analytiques ap ON ap.id = a.axe_projet_id
     LEFT JOIN axes_analytiques af ON af.id = a.axe_fonds_id
     LEFT JOIN axes_analytiques ab ON ab.id = a.axe_bailleur_id
     WHERE b.exercice_id = $1
     ORDER BY a.cree_le DESC`,
    [exerciceId]
  );
  return res.rows.map((r) => ({
    ...r,
    ancien_montant_previsionnel: Number(r.ancien_montant_previsionnel || 0),
    ancien_montant_previsionnel_usd: Number(
      r.ancien_montant_previsionnel_usd || 0
    ),
    montant_previsionnel: Number(r.montant_previsionnel || 0),
    montant_previsionnel_usd: Number(r.montant_previsionnel_usd || 0),
    montant_engagement: Number(r.montant_engagement || 0),
    montant_engagement_usd: Number(r.montant_engagement_usd || 0),
  }));
}

export async function proposerAvenantDepense(input: {
  ligneId: string;
  motif: string;
  typeLigne?: string | null;
  phaseProjet?: string | null;
  comptePrefixe?: string | null;
  montantPrevisionnel: number;
  montantPrevisionnelUsd?: number;
  axeFinancementId?: string | null;
  utilisateurId: string;
}) {
  await ensureSycebnlSchema();
  const motif = String(input.motif || "").trim();
  if (!motif) throw new Error("MOTIF_AVENANT_REQUIS");
  const ligne = await lireLigne(input.ligneId);
  if (!ligne) throw new Error("LIGNE_INTROUVABLE");
  const avant = etatDepuisLigne(ligne);
  const typeChoisi = String(input.typeLigne || avant.typeLigne || "").trim();
  if (typeChoisi !== "ressource" && typeChoisi !== "depense") {
    throw new Error("TYPE_LIGNE_REQUIS");
  }
  const montant = Number(input.montantPrevisionnel);
  const montantUsd = Number(input.montantPrevisionnelUsd ?? 0);
  if (!(montant >= 0) || Number.isNaN(montant)) throw new Error("MONTANT_INVALIDE");
  if (!(montantUsd >= 0) || Number.isNaN(montantUsd)) {
    throw new Error("MONTANT_INVALIDE");
  }
  const phase =
    typeChoisi === "depense" ? phaseBudgetDemandee(input.phaseProjet) : null;
  if (typeChoisi === "depense" && !phase) throw new Error("PHASE_PROJET_REQUISE");
  const axes = await resoudreAxe(
    String(input.axeFinancementId || "").trim() ||
      ligne.axe_projet_id ||
      ligne.axe_fonds_id ||
      ligne.axe_bailleur_id
  );
  const prefixeSaisi = harmoniserPrefixeBudget(input.comptePrefixe);
  const comptes = await query<{
    numero: string;
    libelle: string;
    classe: number;
    type_compte: string;
  }>(`SELECT numero, libelle, classe, type_compte FROM comptes WHERE actif = TRUE`);
  let prefixe = prefixeSaisi || String(ligne.compte_prefixe || "").trim();
  if (!prefixe || typeLigneDepuisCompte(prefixe, comptes.rows) !== typeChoisi) {
    prefixe =
      prefixeBudgetAutomatique(ligne.libelle, typeChoisi, comptes.rows) ||
      "";
  }
  if (!prefixe || typeLigneDepuisCompte(prefixe, comptes.rows) !== typeChoisi) {
    throw new Error("COMPTE_BUDGET_SANS_TYPE");
  }
  const apres: EtatLigneBudget = {
    typeLigne: typeChoisi,
    comptePrefixe: prefixe,
    montantPrevisionnel: montant,
    montantPrevisionnelUsd: montantUsd,
    phaseProjet: phase,
    axeProjetId: axes.projet,
    axeFondsId: axes.fonds,
    axeBailleurId: axes.bailleur,
  };
  if (!modificationExigeAvenant(avant, apres)) {
    throw new Error("AVENANT_SANS_CHANGEMENT");
  }
  const ouvert = await query<{ id: string }>(
    `SELECT id FROM budget_avenants
     WHERE budget_ligne_id = $1 AND statut = 'propose' LIMIT 1`,
    [ligne.id]
  );
  if (ouvert.rows[0]) throw new Error("AVENANT_DEJA_PROPOSE");
  const res = await query<{ id: string }>(
    `INSERT INTO budget_avenants (
       budget_ligne_id, statut, motif,
       ancien_montant_previsionnel, ancien_montant_previsionnel_usd,
       ancien_phase_projet, ancien_compte_prefixe, ancien_type_ligne,
       ancien_axe_projet_id, ancien_axe_fonds_id, ancien_axe_bailleur_id,
       montant_previsionnel, montant_previsionnel_usd, phase_projet,
       compte_prefixe, type_ligne, axe_projet_id, axe_fonds_id, axe_bailleur_id,
       propose_par
     ) VALUES (
       $1, 'propose', $2,
       $3, $4, $5, $6, $7, $8, $9, $10,
       $11, $12, $13, $14, $15, $16, $17, $18, $19
     ) RETURNING id`,
    [
      ligne.id,
      motif,
      avant.montantPrevisionnel,
      avant.montantPrevisionnelUsd,
      avant.phaseProjet,
      avant.comptePrefixe,
      avant.typeLigne,
      avant.axeProjetId,
      avant.axeFondsId,
      avant.axeBailleurId,
      montant,
      montantUsd,
      phase,
      prefixe,
      typeChoisi,
      axes.projet,
      axes.fonds,
      axes.bailleur,
      input.utilisateurId,
    ]
  );
  return res.rows[0].id;
}

export async function validerAvenantDepense(input: {
  avenantId: string;
  validePar: string;
  utilisateurId: string;
}) {
  await ensureSycebnlSchema();
  const source = valideParAvenant(input.validePar);
  if (!source) throw new Error("VALIDEUR_AVENANT_REQUIS");
  await withTransaction(async (q) => {
    const res = await q<{
      id: string;
      budget_ligne_id: string;
      statut: string;
      montant_previsionnel: string;
      montant_previsionnel_usd: string;
      phase_projet: string | null;
      compte_prefixe: string;
      type_ligne: string | null;
      axe_projet_id: string | null;
      axe_fonds_id: string | null;
      axe_bailleur_id: string | null;
    }>(
      `SELECT id, budget_ligne_id, statut,
              montant_previsionnel::text, montant_previsionnel_usd::text,
              phase_projet, compte_prefixe, type_ligne,
              axe_projet_id, axe_fonds_id, axe_bailleur_id
       FROM budget_avenants WHERE id = $1
       FOR UPDATE`,
      [input.avenantId]
    );
    const avenant = res.rows[0];
    if (!avenant) throw new Error("AVENANT_INTROUVABLE");
    if (avenant.statut !== "propose") throw new Error("AVENANT_PLUS_PROPOSE");
    await q(
      `UPDATE budget_lignes SET
         montant_previsionnel = $2,
         montant_previsionnel_usd = $3,
         phase_projet = $4,
         compte_prefixe = $5,
         type_ligne = $6,
         axe_projet_id = $7,
         axe_fonds_id = $8,
         axe_bailleur_id = $9,
         modifie_le = NOW()
       WHERE id = $1`,
      [
        avenant.budget_ligne_id,
        Number(avenant.montant_previsionnel),
        Number(avenant.montant_previsionnel_usd),
        avenant.phase_projet,
        avenant.compte_prefixe,
        avenant.type_ligne,
        avenant.axe_projet_id,
        avenant.axe_fonds_id,
        avenant.axe_bailleur_id,
      ]
    );
    await q(
      `UPDATE budget_avenants
       SET statut = 'valide', valide_par = $2, decide_par = $3, decide_le = NOW()
       WHERE id = $1`,
      [avenant.id, source, input.utilisateurId]
    );
  });
}

export async function refuserAvenantDepense(input: {
  avenantId: string;
  utilisateurId: string;
}) {
  await ensureSycebnlSchema();
  const res = await query<{ id: string }>(
    `UPDATE budget_avenants
     SET statut = 'refuse', decide_par = $2, decide_le = NOW()
     WHERE id = $1 AND statut = 'propose'
     RETURNING id`,
    [input.avenantId, input.utilisateurId]
  );
  if (!res.rows[0]) throw new Error("AVENANT_INTROUVABLE");
}

export async function assertModificationDepenseAutorisee(
  ligneId: string,
  apres: EtatLigneBudget
) {
  const ligne = await lireLigne(ligneId);
  if (!ligne) throw new Error("LIGNE_INTROUVABLE");
  if (modificationExigeAvenant(etatDepuisLigne(ligne), apres)) {
    throw new Error(REFUS_AVENANT_DEPENSE);
  }
}

export async function assertSuppressionDepenseAutorisee(ligneId: string) {
  const ligne = await lireLigne(ligneId);
  if (!ligne) throw new Error("LIGNE_INTROUVABLE");
  if (typeLigneEnregistre(ligne) === "depense") {
    throw new Error(REFUS_AVENANT_DEPENSE);
  }
}
