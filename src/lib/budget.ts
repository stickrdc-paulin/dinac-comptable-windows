import { query } from "./db";

export type BudgetLigne = {
  id: string;
  exercice_id: string;
  code: string;
  libelle: string;
  compte_prefixe: string;
  montant_previsionnel: number;
  axe_projet_id: string | null;
  actif: boolean;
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
    code: "SUB",
    libelle: "Subventions et ressources du projet",
    compte_prefixe: "701",
    montant: 0,
  },
  {
    code: "RES",
    libelle: "Autres ressources",
    compte_prefixe: "751",
    montant: 0,
  },
] as const;

export async function listBudgetLignes(exerciceId: string) {
  const res = await query<{
    id: string;
    exercice_id: string;
    code: string;
    libelle: string;
    compte_prefixe: string;
    montant_previsionnel: string;
    axe_projet_id: string | null;
    actif: boolean;
  }>(
    `SELECT id, exercice_id, code, libelle, compte_prefixe,
            montant_previsionnel::text, axe_projet_id, actif
     FROM budget_lignes
     WHERE exercice_id = $1
     ORDER BY code`,
    [exerciceId]
  );
  return res.rows.map(
    (r): BudgetLigne => ({
      id: r.id,
      exercice_id: r.exercice_id,
      code: r.code,
      libelle: r.libelle,
      compte_prefixe: r.compte_prefixe,
      montant_previsionnel: Number(r.montant_previsionnel),
      axe_projet_id: r.axe_projet_id,
      actif: r.actif,
    })
  );
}

/** Crée les lignes budget type plan SMT si l’exercice n’en a aucune. */
export async function ensureBudgetSeed(exerciceId: string) {
  const existing = await query<{ n: string }>(
    `SELECT COUNT(*)::text AS n FROM budget_lignes WHERE exercice_id = $1`,
    [exerciceId]
  );
  if (Number(existing.rows[0]?.n || 0) > 0) return;

  for (const s of SEED_LIGNES) {
    await query(
      `INSERT INTO budget_lignes
         (exercice_id, code, libelle, compte_prefixe, montant_previsionnel)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (exercice_id, code) DO NOTHING`,
      [exerciceId, s.code, s.libelle, s.compte_prefixe, s.montant]
    );
  }
}

export async function upsertBudgetLigne(input: {
  id?: string;
  exerciceId: string;
  code: string;
  libelle: string;
  comptePrefixe: string;
  montantPrevisionnel: number;
  axeProjetId?: string | null;
  actif?: boolean;
}) {
  const code = String(input.code || "").trim().toUpperCase();
  const libelle = String(input.libelle || "").trim();
  const prefixe = String(input.comptePrefixe || "").trim();
  const montant = Number(input.montantPrevisionnel);
  if (!code || !libelle || !prefixe) {
    throw new Error("CODE_LIBELLE_PREFIXE_REQUIS");
  }
  if (!(montant >= 0) || Number.isNaN(montant)) {
    throw new Error("MONTANT_INVALIDE");
  }

  if (input.id) {
    const res = await query<{ id: string }>(
      `UPDATE budget_lignes SET
         code = $2,
         libelle = $3,
         compte_prefixe = $4,
         montant_previsionnel = $5,
         axe_projet_id = $6,
         actif = COALESCE($7, actif),
         modifie_le = NOW()
       WHERE id = $1
       RETURNING id`,
      [
        input.id,
        code,
        libelle,
        prefixe,
        montant,
        input.axeProjetId || null,
        input.actif ?? null,
      ]
    );
    if (!res.rows[0]) throw new Error("LIGNE_INTROUVABLE");
    return res.rows[0].id;
  }

  const res = await query<{ id: string }>(
    `INSERT INTO budget_lignes
       (exercice_id, code, libelle, compte_prefixe, montant_previsionnel, axe_projet_id, actif)
     VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, TRUE))
     ON CONFLICT (exercice_id, code) DO UPDATE SET
       libelle = EXCLUDED.libelle,
       compte_prefixe = EXCLUDED.compte_prefixe,
       montant_previsionnel = EXCLUDED.montant_previsionnel,
       axe_projet_id = EXCLUDED.axe_projet_id,
       actif = EXCLUDED.actif,
       modifie_le = NOW()
     RETURNING id`,
    [
      input.exerciceId,
      code,
      libelle,
      prefixe,
      montant,
      input.axeProjetId || null,
      input.actif ?? true,
    ]
  );
  return res.rows[0].id;
}

export async function deleteBudgetLigne(id: string) {
  await query(`DELETE FROM budget_lignes WHERE id = $1`, [id]);
}
