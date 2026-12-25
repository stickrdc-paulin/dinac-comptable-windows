import { query } from "./db";
import { AXE_PROJET_SEED_CODE } from "./axes-constants";
import { rattacherEcrituresSansLigneBudget } from "./budget-rattachement";
import { idsProjetsRestriction, projetAutorise } from "./droits-projets";
import { phaseBudgetDemandee } from "./projet-periode";
import {
  codeBudgetDepuisLibelle,
  harmoniserPrefixeBudget,
  prefixeBudgetAutomatique,
  typeLigneDemande,
  typeLigneDepuisCompte,
  typeLigneEnregistre,
  type CompteOhadaBudget,
  type TypeLigneBudget,
} from "./budget-saisie-regles";
import {
  assertModificationDepenseAutorisee,
  assertSuppressionDepenseAutorisee,
} from "./budget-avenant-db";

export type BudgetLigne = {
  id: string;
  exercice_id: string;
  code: string;
  libelle: string;
  compte_prefixe: string;
  montant_previsionnel: number;
  montant_previsionnel_usd: number;
  type_ligne: TypeLigneBudget | null;
  phase_projet?: "preparation" | "execution" | null;
  /** App. 22 (d) engagement complémentaire (commandes), CDF. */
  montant_engagement: number;
  /** App. 22 (d) engagement complémentaire (commandes), USD. */
  montant_engagement_usd: number;
  axe_projet_id: string | null;
  axe_fonds_id: string | null;
  axe_bailleur_id: string | null;
  actif: boolean;
  /** Libellé résolu pour l’UI (projet ou financement). */
  axe_libelle?: string | null;
  axe_code?: string | null;
  axe_type?: "projet" | "fonds" | "bailleur" | null;
};

const SEED_LIGNES = [
  {
    code: "ACH",
    libelle: "Achats et fournitures",
    compte_prefixe: "601",
    montant: 0,
  },
  {
    code: "SRV",
    libelle: "Services extérieurs",
    compte_prefixe: "611",
    montant: 0,
  },
  {
    code: "RH",
    libelle: "Rémunérations du personnel",
    compte_prefixe: "641",
    montant: 0,
  },
  {
    code: "AUT",
    libelle: "Autres charges / emplois du projet",
    compte_prefixe: "651",
    montant: 0,
  },
  {
    code: "FINV",
    libelle: "Fonds affectés aux investissements (162)",
    compte_prefixe: "162",
    montant: 0,
  },
  {
    code: "FADM",
    libelle: "Fonds d’administration (462)",
    compte_prefixe: "462",
    montant: 0,
  },
  {
    code: "QPAD",
    libelle: "Quote-part fonds admin transférés (702)",
    compte_prefixe: "702",
    montant: 0,
  },
  {
    code: "ARES",
    libelle: "Produits accessoires (707)",
    compte_prefixe: "707",
    montant: 0,
  },
] as const;

function resolveAxeIds(input: {
  axeProjetId?: string | null;
  axeFondsId?: string | null;
  axeBailleurId?: string | null;
  /** Sélecteur unique UI : id d’un axe projet | fonds | bailleur */
  axeFinancementId?: string | null;
  axeType?: string | null;
}) {
  let projet = input.axeProjetId ? String(input.axeProjetId) : null;
  let fonds = input.axeFondsId ? String(input.axeFondsId) : null;
  let bailleur = input.axeBailleurId ? String(input.axeBailleurId) : null;

  const unique = input.axeFinancementId
    ? String(input.axeFinancementId)
    : null;
  const type = String(input.axeType || "").toLowerCase();
  if (unique) {
    if (type === "fonds") {
      projet = null;
      fonds = unique;
      bailleur = null;
    } else if (type === "bailleur") {
      projet = null;
      fonds = null;
      bailleur = unique;
    } else if (type === "projet") {
      projet = unique;
      fonds = null;
      bailleur = null;
    }
  }
  return { projet, fonds, bailleur };
}

export async function listBudgetLignes(exerciceId: string) {
  const res = await query<{
    id: string;
    exercice_id: string;
    code: string;
    libelle: string;
    compte_prefixe: string;
    montant_previsionnel: string;
    montant_previsionnel_usd: string;
    type_ligne: string | null;
    phase_projet: string | null;
    montant_engagement: string;
    montant_engagement_usd: string;
    axe_projet_id: string | null;
    axe_fonds_id: string | null;
    axe_bailleur_id: string | null;
    actif: boolean;
    axe_code: string | null;
    axe_libelle: string | null;
    axe_type: string | null;
  }>(
    `SELECT b.id, b.exercice_id, b.code, b.libelle, b.compte_prefixe,
            b.montant_previsionnel::text,
            COALESCE(b.montant_previsionnel_usd, 0)::text AS montant_previsionnel_usd,
            b.type_ligne,
            b.phase_projet,
            COALESCE(b.montant_engagement, 0)::text AS montant_engagement,
            COALESCE(b.montant_engagement_usd, 0)::text AS montant_engagement_usd,
            b.axe_projet_id, b.axe_fonds_id,
            b.axe_bailleur_id, b.actif,
            COALESCE(ap.code, af.code, ab.code) AS axe_code,
            COALESCE(ap.libelle, af.libelle, ab.libelle) AS axe_libelle,
            COALESCE(ap.type_axe, af.type_axe, ab.type_axe) AS axe_type
     FROM budget_lignes b
     LEFT JOIN axes_analytiques ap ON ap.id = b.axe_projet_id
     LEFT JOIN axes_analytiques af ON af.id = b.axe_fonds_id
     LEFT JOIN axes_analytiques ab ON ab.id = b.axe_bailleur_id
     WHERE b.exercice_id = $1
     ORDER BY COALESCE(ap.code, af.code, ab.code), b.code`,
    [exerciceId]
  );
  const ids = await idsProjetsRestriction();
  const visibles =
    ids == null
      ? res.rows
      : res.rows.filter(
          (r) => !r.axe_projet_id || projetAutorise(ids, r.axe_projet_id)
        );
  const comptes = await comptesOhadaBudget();
  return visibles.map(
    (r): BudgetLigne => ({
      id: r.id,
      exercice_id: r.exercice_id,
      code: r.code,
      libelle: r.libelle,
      compte_prefixe: r.compte_prefixe,
      montant_previsionnel: Number(r.montant_previsionnel),
      montant_previsionnel_usd: Number(r.montant_previsionnel_usd || 0),
      phase_projet:
        r.phase_projet === "preparation" || r.phase_projet === "execution"
          ? r.phase_projet
          : null,
      type_ligne: typeLigneEnregistre(
        {
          type_ligne: r.type_ligne,
          compte_prefixe: r.compte_prefixe,
        },
        comptes
      ),
      montant_engagement: Number(r.montant_engagement || 0),
      montant_engagement_usd: Number(r.montant_engagement_usd || 0),
      axe_projet_id: r.axe_projet_id,
      axe_fonds_id: r.axe_fonds_id,
      axe_bailleur_id: r.axe_bailleur_id,
      actif: r.actif,
      axe_code: r.axe_code,
      axe_libelle: r.axe_libelle,
      axe_type: (r.axe_type as BudgetLigne["axe_type"]) || null,
    })
  );
}

async function projetSeedId() {
  const res = await query<{ id: string }>(
    `SELECT id FROM axes_analytiques
     WHERE code = $1 AND type_axe = 'projet' LIMIT 1`,
    [AXE_PROJET_SEED_CODE]
  );
  return res.rows[0]?.id || null;
}

async function seedBudgetPourProjet(exerciceId: string, projetId: string) {
  const existing = await query<{ n: string }>(
    `SELECT COUNT(*)::text AS n FROM budget_lignes
     WHERE exercice_id = $1 AND axe_projet_id = $2`,
    [exerciceId, projetId]
  );
  if (Number(existing.rows[0]?.n || 0) > 0) return;
  for (const s of SEED_LIGNES) {
    await query(
      `INSERT INTO budget_lignes
         (exercice_id, code, libelle, compte_prefixe, montant_previsionnel, montant_previsionnel_usd, type_ligne, axe_projet_id, phase_projet)
       SELECT $1, $2, $3, $4, $5, 0, $7, $6, $8
       WHERE NOT EXISTS (
         SELECT 1 FROM budget_lignes
         WHERE exercice_id = $1 AND code = $2 AND axe_projet_id = $6
       )`,
      [
        exerciceId,
        s.code,
        s.libelle,
        s.compte_prefixe,
        s.montant,
        projetId,
        typeLigneDepuisCompte(s.compte_prefixe),
        typeLigneDepuisCompte(s.compte_prefixe) === "depense" ? "execution" : null,
      ]
    );
  }
}

/** Chaque projet actif reçoit son budget s’il n’en a pas encore. */
export async function ensureBudgetSeed(exerciceId: string) {
  const projets = await query<{ id: string }>(
    `SELECT id FROM axes_analytiques
     WHERE type_axe = 'projet' AND actif = TRUE
     ORDER BY code`
  );
  if (projets.rows.length === 0) {
    const seedProjet = await projetSeedId();
    if (seedProjet) await seedBudgetPourProjet(exerciceId, seedProjet);
  } else {
    for (const projet of projets.rows) {
      await seedBudgetPourProjet(exerciceId, projet.id);
    }
  }
  await harmoniserLignesBudgetOhada(exerciceId);
  await query(
    `UPDATE budget_lignes
     SET phase_projet = 'execution'
     WHERE exercice_id = $1
       AND type_ligne = 'depense'
       AND phase_projet IS NULL`,
    [exerciceId]
  );
  await rattacherEcrituresSansLigneBudget(exerciceId);
}

async function comptesOhadaBudget(): Promise<CompteOhadaBudget[]> {
  const res = await query<CompteOhadaBudget>(
    `SELECT numero, libelle, classe, type_compte FROM comptes WHERE actif = TRUE`
  );
  return res.rows;
}

/**
 * Aligne le préfixe et le type sur le plan OHADA.
 * Ne touche ni aux montants, ni aux écritures.
 * 42 / 421 devient 641 seulement si le projet n’a pas déjà une ligne 641.
 */
export async function harmoniserLignesBudgetOhada(exerciceId: string) {
  const comptes = await comptesOhadaBudget();
  const lignes = await query<{
    id: string;
    compte_prefixe: string;
    type_ligne: string | null;
    axe_projet_id: string | null;
    axe_fonds_id: string | null;
    axe_bailleur_id: string | null;
  }>(
    `SELECT id, compte_prefixe, type_ligne, axe_projet_id, axe_fonds_id, axe_bailleur_id
     FROM budget_lignes WHERE exercice_id = $1`,
    [exerciceId]
  );
  for (const ligne of lignes.rows) {
    const prefixeActuel = String(ligne.compte_prefixe || "").trim();
    let prefixe = harmoniserPrefixeBudget(prefixeActuel);
    if (prefixe !== prefixeActuel) {
      const conflit = lignes.rows.some(
        (autre) =>
          autre.id !== ligne.id &&
          String(autre.compte_prefixe || "").trim() === prefixe &&
          String(autre.axe_projet_id || "") === String(ligne.axe_projet_id || "") &&
          String(autre.axe_fonds_id || "") === String(ligne.axe_fonds_id || "") &&
          String(autre.axe_bailleur_id || "") === String(ligne.axe_bailleur_id || "")
      );
      if (conflit) prefixe = prefixeActuel;
    }
    const type = typeLigneDepuisCompte(prefixe, comptes);
    if (prefixe === prefixeActuel && (ligne.type_ligne || null) === type) continue;
    if (
      ligne.type_ligne === "depense" ||
      typeLigneDepuisCompte(prefixeActuel, comptes) === "depense"
    ) {
      continue;
    }
    await query(
      `UPDATE budget_lignes
       SET compte_prefixe = $2, type_ligne = $3, modifie_le = NOW()
       WHERE id = $1`,
      [ligne.id, prefixe, type]
    );
    ligne.compte_prefixe = prefixe;
    ligne.type_ligne = type;
  }
}

async function assertAxeType(
  id: string,
  expected: "projet" | "fonds" | "bailleur"
) {
  const res = await query<{ type_axe: string; actif: boolean; clos: boolean }>(
    `SELECT type_axe, actif, COALESCE(clos, FALSE) AS clos
     FROM axes_analytiques WHERE id = $1`,
    [id]
  );
  const row = res.rows[0];
  if (!row) throw new Error("AXE_INTROUVABLE");
  if (row.type_axe !== expected) throw new Error("AXE_TYPE_INVALIDE");
  if (!row.actif) throw new Error("AXE_INACTIF");
  if (expected === "projet" && row.clos) throw new Error("PROJET_CLOS");
}

async function codeBudgetLibre(
  exerciceId: string,
  base: string,
  projet: string | null,
  fonds: string | null,
  bailleur: string | null,
  ignorerId?: string
): Promise<string> {
  const racine = (base || "LIGNE").slice(0, 20);
  for (let i = 0; i < 50; i += 1) {
    const suffixe = i === 0 ? "" : String(i + 1);
    const code = `${racine.slice(0, 20 - suffixe.length)}${suffixe}`;
    const res = await query<{ id: string }>(
      `SELECT id FROM budget_lignes
       WHERE exercice_id = $1 AND code = $2
         AND COALESCE(axe_projet_id, '00000000-0000-0000-0000-000000000000'::uuid)
             = COALESCE($3::uuid, '00000000-0000-0000-0000-000000000000'::uuid)
         AND COALESCE(axe_fonds_id, '00000000-0000-0000-0000-000000000000'::uuid)
             = COALESCE($4::uuid, '00000000-0000-0000-0000-000000000000'::uuid)
         AND COALESCE(axe_bailleur_id, '00000000-0000-0000-0000-000000000000'::uuid)
             = COALESCE($5::uuid, '00000000-0000-0000-0000-000000000000'::uuid)
         AND ($6::uuid IS NULL OR id <> $6::uuid)
       LIMIT 1`,
      [exerciceId, code, projet, fonds, bailleur, ignorerId || null]
    );
    if (!res.rows[0]) return code;
  }
  return `${racine.slice(0, 12)}${Date.now()}`.slice(0, 20);
}

export async function upsertBudgetLigne(input: {
  id?: string;
  exerciceId: string;
  code?: string;
  libelle: string;
  comptePrefixe?: string;
  montantPrevisionnel: number;
  montantPrevisionnelUsd?: number;
  typeLigne?: string | null;
  phaseProjet?: string | null;
  montantEngagement?: number;
  montantEngagementUsd?: number;
  axeProjetId?: string | null;
  axeFondsId?: string | null;
  axeBailleurId?: string | null;
  axeFinancementId?: string | null;
  axeType?: string | null;
  actif?: boolean;
}) {
  const libelle = String(input.libelle || "").trim();
  const typeChoisi = typeLigneDemande(input.typeLigne);
  const montant = Number(input.montantPrevisionnel);
  const montantUsd = Number(input.montantPrevisionnelUsd ?? 0);
  let engagement = Number(input.montantEngagement ?? 0);
  let engagementUsd = Number(input.montantEngagementUsd ?? 0);
  if (
    input.id &&
    (input.montantEngagement == null || input.montantEngagementUsd == null)
  ) {
    const deja = await query<{
      montant_engagement: string;
      montant_engagement_usd: string;
    }>(
      `SELECT COALESCE(montant_engagement, 0)::text AS montant_engagement,
              COALESCE(montant_engagement_usd, 0)::text AS montant_engagement_usd
       FROM budget_lignes WHERE id = $1`,
      [input.id]
    );
    if (input.montantEngagement == null) {
      engagement = Number(deja.rows[0]?.montant_engagement || 0);
    }
    if (input.montantEngagementUsd == null) {
      engagementUsd = Number(deja.rows[0]?.montant_engagement_usd || 0);
    }
  }
  const comptes = await comptesOhadaBudget();
  if (!libelle) {
    throw new Error("LIBELLE_REQUIS");
  }
  if (!typeChoisi) {
    throw new Error("TYPE_LIGNE_REQUIS");
  }
  const phaseProjet =
    typeChoisi === "depense" ? phaseBudgetDemandee(input.phaseProjet) : null;
  if (typeChoisi === "depense" && !phaseProjet) {
    throw new Error("PHASE_PROJET_REQUISE");
  }
  if (!(montant >= 0) || Number.isNaN(montant)) {
    throw new Error("MONTANT_INVALIDE");
  }
  if (!(montantUsd >= 0) || Number.isNaN(montantUsd)) {
    throw new Error("MONTANT_INVALIDE");
  }
  if (!(engagement >= 0) || Number.isNaN(engagement)) {
    throw new Error("ENGAGEMENT_INVALIDE");
  }
  if (!(engagementUsd >= 0) || Number.isNaN(engagementUsd)) {
    throw new Error("ENGAGEMENT_INVALIDE");
  }

  let { projet, fonds, bailleur } = resolveAxeIds(input);

  // Si l’UI envoie seulement l’id sans type, résoudre depuis la table axes.
  const unique =
    input.axeFinancementId ||
    (!input.axeType && (projet || fonds || bailleur)
      ? projet || fonds || bailleur
      : null);
  if (unique && !input.axeType) {
    const tip = await query<{ type_axe: string }>(
      `SELECT type_axe FROM axes_analytiques WHERE id = $1`,
      [unique]
    );
    const t = tip.rows[0]?.type_axe;
    if (t === "projet") {
      projet = unique;
      fonds = null;
      bailleur = null;
    } else if (t === "fonds") {
      projet = null;
      fonds = unique;
      bailleur = null;
    } else if (t === "bailleur") {
      projet = null;
      fonds = null;
      bailleur = unique;
    }
  }

  if (!projet && !fonds && !bailleur) {
    throw new Error("AXE_FINANCEMENT_REQUIS");
  }
  // Un seul rattachement métier à la fois (projet XOR financement).
  const count = [projet, fonds, bailleur].filter(Boolean).length;
  if (count > 1) {
    // Priorité : type explicite déjà résolu ; sinon garder projet.
    if (projet) {
      fonds = null;
      bailleur = null;
    } else if (fonds) {
      bailleur = null;
    }
  }

  if (projet) await assertAxeType(projet, "projet");
  if (fonds) await assertAxeType(fonds, "fonds");
  if (bailleur) await assertAxeType(bailleur, "bailleur");

  const existanteLigne = input.id
    ? (
        await query<{
          code: string;
          compte_prefixe: string;
        }>(
          `SELECT code, compte_prefixe FROM budget_lignes WHERE id = $1`,
          [input.id]
        )
      ).rows[0]
    : null;
  if (input.id && !existanteLigne) throw new Error("LIGNE_INTROUVABLE");

  const prefixeSaisi = harmoniserPrefixeBudget(input.comptePrefixe);
  const typePrefixeSaisi = prefixeSaisi
    ? typeLigneDepuisCompte(prefixeSaisi, comptes)
    : null;
  let prefixe = "";
  if (prefixeSaisi && typePrefixeSaisi === typeChoisi) {
    prefixe = prefixeSaisi;
  } else if (
    existanteLigne &&
    typeLigneDepuisCompte(existanteLigne.compte_prefixe, comptes) === typeChoisi
  ) {
    prefixe = String(existanteLigne.compte_prefixe || "").trim();
  } else {
    prefixe = prefixeBudgetAutomatique(libelle, typeChoisi, comptes) || "";
  }
  const typeLigne = typeChoisi;
  if (!prefixe || typeLigneDepuisCompte(prefixe, comptes) !== typeLigne) {
    throw new Error("COMPTE_BUDGET_SANS_TYPE");
  }
  if (input.id) {
    await assertModificationDepenseAutorisee(input.id, {
      typeLigne,
      comptePrefixe: prefixe,
      montantPrevisionnel: montant,
      montantPrevisionnelUsd: montantUsd,
      phaseProjet,
      axeProjetId: projet,
      axeFondsId: fonds,
      axeBailleurId: bailleur,
    });
  }

  const codeDemande = String(input.code || "").trim().toUpperCase();
  const code = codeDemande
    ? codeDemande
    : existanteLigne
      ? existanteLigne.code
      : await codeBudgetLibre(
          input.exerciceId,
          codeBudgetDepuisLibelle(libelle),
          projet,
          fonds,
          bailleur
        );
  if (!code) {
    throw new Error("LIBELLE_REQUIS");
  }

  if (input.id) {
    const res = await query<{ id: string }>(
      `UPDATE budget_lignes SET
         code = $2,
         libelle = $3,
         compte_prefixe = $4,
         montant_previsionnel = $5,
         montant_previsionnel_usd = $6,
         type_ligne = $7,
         montant_engagement = $8,
         montant_engagement_usd = $9,
         axe_projet_id = $10,
         axe_fonds_id = $11,
         axe_bailleur_id = $12,
         actif = COALESCE($13, actif),
         phase_projet = $14,
         modifie_le = NOW()
       WHERE id = $1
       RETURNING id`,
      [
        input.id,
        code,
        libelle,
        prefixe,
        montant,
        montantUsd,
        typeLigne,
        engagement,
        engagementUsd,
        projet,
        fonds,
        bailleur,
        input.actif ?? null,
        phaseProjet,
      ]
    );
    if (!res.rows[0]) throw new Error("LIGNE_INTROUVABLE");
    return res.rows[0].id;
  }

  const existante = await query<{ id: string }>(
    `SELECT id FROM budget_lignes
     WHERE exercice_id = $1 AND code = $2
       AND COALESCE(axe_projet_id, '00000000-0000-0000-0000-000000000000'::uuid)
           = COALESCE($3::uuid, '00000000-0000-0000-0000-000000000000'::uuid)
       AND COALESCE(axe_fonds_id, '00000000-0000-0000-0000-000000000000'::uuid)
           = COALESCE($4::uuid, '00000000-0000-0000-0000-000000000000'::uuid)
       AND COALESCE(axe_bailleur_id, '00000000-0000-0000-0000-000000000000'::uuid)
           = COALESCE($5::uuid, '00000000-0000-0000-0000-000000000000'::uuid)
     LIMIT 1`,
    [input.exerciceId, code, projet, fonds, bailleur]
  );
  if (existante.rows[0]) {
    return upsertBudgetLigne({ ...input, id: existante.rows[0].id });
  }

  const res = await query<{ id: string }>(
    `INSERT INTO budget_lignes
       (exercice_id, code, libelle, compte_prefixe, montant_previsionnel,
        montant_previsionnel_usd, type_ligne, montant_engagement,
        montant_engagement_usd, axe_projet_id,
        axe_fonds_id, axe_bailleur_id, actif, phase_projet)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, COALESCE($13, TRUE), $14)
     RETURNING id`,
    [
      input.exerciceId,
      code,
      libelle,
      prefixe,
      montant,
      montantUsd,
      typeLigne,
      engagement,
      engagementUsd,
      projet,
      fonds,
      bailleur,
      input.actif ?? true,
      phaseProjet,
    ]
  );
  return res.rows[0].id;
}

export async function deleteBudgetLigne(id: string) {
  await assertSuppressionDepenseAutorisee(id);
  await query(`DELETE FROM budget_lignes WHERE id = $1`, [id]);
}
