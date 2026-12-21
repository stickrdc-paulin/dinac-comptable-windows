import { query } from "./db";
import {
  CODE_RESSOURCE_BAILLEUR,
  CODE_RESSOURCE_PROPRE,
  LIBELLE_RESSOURCE_BAILLEUR,
  LIBELLE_RESSOURCE_PROPRE,
  PREFIXE_RESSOURCE_BAILLEUR,
  PREFIXE_RESSOURCE_PROPRE,
  planDeuxRessources,
  roleRessourceBudget,
  type LigneBudgetDeuxRessources,
} from "./budget-deux-ressources";

type GroupeAxe = {
  projet: string | null;
  fonds: string | null;
  bailleur: string | null;
};

function cleGroupe(ligne: LigneBudgetDeuxRessources): string {
  return [
    ligne.axe_projet_id || "",
    ligne.axe_fonds_id || "",
    ligne.axe_bailleur_id || "",
  ].join("|");
}

async function lireLignes(exerciceId: string): Promise<LigneBudgetDeuxRessources[]> {
  const res = await query<LigneBudgetDeuxRessources>(
    `SELECT id, code, libelle, compte_prefixe, type_ligne,
            montant_previsionnel::float8 AS montant_previsionnel,
            COALESCE(montant_previsionnel_usd, 0)::float8 AS montant_previsionnel_usd,
            axe_projet_id, axe_fonds_id, axe_bailleur_id, actif
     FROM budget_lignes
     WHERE exercice_id = $1`,
    [exerciceId]
  );
  return res.rows;
}

async function codeLibreGroupe(
  exerciceId: string,
  groupe: GroupeAxe,
  souhaite: string
): Promise<string> {
  const racine = souhaite.slice(0, 20);
  for (let i = 0; i < 20; i += 1) {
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
       LIMIT 1`,
      [exerciceId, code, groupe.projet, groupe.fonds, groupe.bailleur]
    );
    if (!res.rows[0]) return code;
  }
  return `${racine.slice(0, 12)}${Date.now()}`.slice(0, 20);
}

async function insererRessource(
  exerciceId: string,
  groupe: GroupeAxe,
  role: "bailleur" | "propre"
) {
  const code = await codeLibreGroupe(
    exerciceId,
    groupe,
    role === "bailleur" ? CODE_RESSOURCE_BAILLEUR : CODE_RESSOURCE_PROPRE
  );
  await query(
    `INSERT INTO budget_lignes
       (exercice_id, code, libelle, compte_prefixe, montant_previsionnel,
        montant_previsionnel_usd, type_ligne, axe_projet_id, axe_fonds_id,
        axe_bailleur_id, actif)
     VALUES ($1, $2, $3, $4, 0, 0, 'ressource', $5, $6, $7, TRUE)`,
    [
      exerciceId,
      code,
      role === "bailleur"
        ? LIBELLE_RESSOURCE_BAILLEUR
        : LIBELLE_RESSOURCE_PROPRE,
      role === "bailleur"
        ? PREFIXE_RESSOURCE_BAILLEUR
        : PREFIXE_RESSOURCE_PROPRE,
      groupe.projet,
      groupe.fonds,
      groupe.bailleur,
    ]
  );
}

async function poserRessource(
  ligne: LigneBudgetDeuxRessources,
  role: "bailleur" | "propre"
) {
  await query(
    `UPDATE budget_lignes
     SET libelle = $2,
         type_ligne = 'ressource',
         modifie_le = NOW()
     WHERE id = $1`,
    [
      ligne.id,
      role === "bailleur"
        ? LIBELLE_RESSOURCE_BAILLEUR
        : LIBELLE_RESSOURCE_PROPRE,
    ]
  );
}

/**
 * Par projet et par exercice : deux ressources seulement.
 * Les montants CDF et USD restent sur leur ligne. Les écritures gardent
 * leur budget_ligne_id. Aucun montant n’est converti.
 */
export async function appliquerDeuxLignesRessources(exerciceId: string) {
  const lignes = await lireLignes(exerciceId);
  const groupes = new Map<string, LigneBudgetDeuxRessources[]>();
  for (const ligne of lignes) {
    // Les deux ressources appartiennent au projet. Un financement seul
    // ne reçoit pas ces lignes.
    if (!ligne.axe_projet_id) {
      continue;
    }
    const cle = cleGroupe(ligne);
    const liste = groupes.get(cle) || [];
    liste.push(ligne);
    groupes.set(cle, liste);
  }

  for (const liste of groupes.values()) {
    const premiere = liste[0];
    const groupe: GroupeAxe = {
      projet: premiere.axe_projet_id || null,
      fonds: premiere.axe_fonds_id || null,
      bailleur: premiere.axe_bailleur_id || null,
    };
    const plan = planDeuxRessources(liste);
    if (plan.bailleur) {
      await poserRessource(plan.bailleur, "bailleur");
    } else if (plan.creerBailleur) {
      await insererRessource(exerciceId, groupe, "bailleur");
    }
    if (plan.propre) {
      await poserRessource(plan.propre, "propre");
    } else if (plan.creerPropre) {
      await insererRessource(exerciceId, groupe, "propre");
    }
    for (const ligne of plan.passerEnDepense) {
      await query(
        `UPDATE budget_lignes
         SET type_ligne = 'depense', modifie_le = NOW()
         WHERE id = $1`,
        [ligne.id]
      );
    }
  }

  for (const ligne of lignes) {
    if (ligne.axe_projet_id || ligne.actif === false) continue;
    const type = String(ligne.type_ligne || "")
      .trim()
      .toLowerCase();
    if (type === "depense") continue;
    await query(
      `UPDATE budget_lignes
       SET type_ligne = 'depense', modifie_le = NOW()
       WHERE id = $1`,
      [ligne.id]
    );
  }
}

export function ressourceDemandeeAutorisee(opts: {
  typeLigne: string;
  ligneExistante?: { code?: string | null; libelle?: string | null } | null;
}): boolean {
  if (opts.typeLigne !== "ressource") return true;
  return Boolean(opts.ligneExistante && roleRessourceBudget(opts.ligneExistante));
}
