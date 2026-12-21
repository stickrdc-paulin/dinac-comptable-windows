import { query } from "./db";
import { AXE_PROJET_SEED_CODE } from "./axes-constants";
import { rattacherEcrituresSansLigneBudget } from "./budget-rattachement";
import { idsProjetsRestriction, projetAutorise } from "./droits-projets";
import {
  typeLigneDepuisCompte,
  typeLigneEnregistre,
  type TypeLigneBudget,
} from "./budget-saisie-regles";

export type BudgetLigne = {
  id: string;
  exercice_id: string;
  code: string;
  libelle: string;
  compte_prefixe: string;
  montant_previsionnel: number;
  montant_previsionnel_usd: number;
  type_ligne: TypeLigneBudget | null;
  /** App. 22 (d) engagement complémentaire (commandes). */
  montant_engagement: number;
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
    libelle: "Autres ressources / produits accessoires (707)",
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
    montant_engagement: string;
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
            COALESCE(b.montant_engagement, 0)::text AS montant_engagement,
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
  return visibles.map(
    (r): BudgetLigne => ({
      id: r.id,
      exercice_id: r.exercice_id,
      code: r.code,
      libelle: r.libelle,
      compte_prefixe: r.compte_prefixe,
      montant_previsionnel: Number(r.montant_previsionnel),
      montant_previsionnel_usd: Number(r.montant_previsionnel_usd || 0),
      type_ligne: typeLigneEnregistre({
        type_ligne: r.type_ligne,
        compte_prefixe: r.compte_prefixe,
      }),
      montant_engagement: Number(r.montant_engagement || 0),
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
         (exercice_id, code, libelle, compte_prefixe, montant_previsionnel, montant_previsionnel_usd, type_ligne, axe_projet_id)
       SELECT $1, $2, $3, $4, $5, 0, $7, $6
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
  await rattacherEcrituresSansLigneBudget(exerciceId);
}

async function assertAxeType(
  id: string,
  expected: "projet" | "fonds" | "bailleur"
) {
  const res = await query<{ type_axe: string; actif: boolean }>(
    `SELECT type_axe, actif FROM axes_analytiques WHERE id = $1`,
    [id]
  );
  const row = res.rows[0];
  if (!row) throw new Error("AXE_INTROUVABLE");
  if (row.type_axe !== expected) throw new Error("AXE_TYPE_INVALIDE");
  if (!row.actif) throw new Error("AXE_INACTIF");
}

export async function upsertBudgetLigne(input: {
  id?: string;
  exerciceId: string;
  code: string;
  libelle: string;
  comptePrefixe: string;
  montantPrevisionnel: number;
  montantPrevisionnelUsd?: number;
  typeLigne?: string | null;
  montantEngagement?: number;
  axeProjetId?: string | null;
  axeFondsId?: string | null;
  axeBailleurId?: string | null;
  axeFinancementId?: string | null;
  axeType?: string | null;
  actif?: boolean;
}) {
  const code = String(input.code || "").trim().toUpperCase();
  const libelle = String(input.libelle || "").trim();
  const prefixe = String(input.comptePrefixe || "").trim();
  const montant = Number(input.montantPrevisionnel);
  const montantUsd = Number(input.montantPrevisionnelUsd ?? 0);
  const typeBrut = String(input.typeLigne || "")
    .trim()
    .toLowerCase();
  const typeLigne =
    typeBrut === "ressource" || typeBrut === "depense" ? typeBrut : null;
  const engagement = Number(input.montantEngagement ?? 0);
  if (!code || !libelle || !prefixe) {
    throw new Error("CODE_LIBELLE_PREFIXE_REQUIS");
  }
  if (!typeLigne) {
    throw new Error("TYPE_LIGNE_REQUIS");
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
         axe_projet_id = $9,
         axe_fonds_id = $10,
         axe_bailleur_id = $11,
         actif = COALESCE($12, actif),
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
        projet,
        fonds,
        bailleur,
        input.actif ?? null,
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
        montant_previsionnel_usd, type_ligne, montant_engagement, axe_projet_id,
        axe_fonds_id, axe_bailleur_id, actif)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, COALESCE($12, TRUE))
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
      projet,
      fonds,
      bailleur,
      input.actif ?? true,
    ]
  );
  return res.rows[0].id;
}

export async function deleteBudgetLigne(id: string) {
  await query(`DELETE FROM budget_lignes WHERE id = $1`, [id]);
}
