/**
 * Résolution parent → feuille par devise (serveur uniquement).
 */
import { query } from "./db";
import { normalizeDevise, type DeviseCode } from "./currency";
import {
  isCompteFeuille,
  isCompteParent,
  isCompteSaisieBiDevise,
  type CompteRow,
} from "./compte-hierarchie";

export async function numeroLibre(
  candidat: string,
  exceptIds: string[] = []
): Promise<string> {
  let n = candidat;
  for (let i = 0; i < 50; i++) {
    const res = await query<{ id: string }>(
      `SELECT id FROM comptes WHERE numero = $1 LIMIT 1`,
      [n]
    );
    const hit = res.rows[0];
    if (!hit || exceptIds.includes(hit.id)) return n;
    n = `${candidat}_${i + 1}`;
  }
  throw new Error("NUMERO_SOUS_COMPTE_OCCUPE");
}

export async function listerSousComptes(
  parentId: string
): Promise<CompteRow[]> {
  const res = await query<CompteRow>(
    `SELECT id, numero, libelle, classe, type_compte, sens_solde, actif,
            COALESCE(autorise_saisie, TRUE) AS autorise_saisie,
            devise, parent_id
     FROM comptes
     WHERE parent_id = $1
     ORDER BY devise NULLS LAST, numero`,
    [parentId]
  );
  return res.rows;
}

/**
 * Résout un compte (parent ou feuille) vers la feuille de la devise demandée.
 */
export async function resolveComptePourDevise(
  compteId: string,
  deviseDemandee: DeviseCode | string
): Promise<CompteRow> {
  const devise = normalizeDevise(deviseDemandee);
  const res = await query<CompteRow>(
    `SELECT id, numero, libelle, classe, type_compte, sens_solde, actif,
            COALESCE(autorise_saisie, TRUE) AS autorise_saisie,
            devise, parent_id
     FROM comptes WHERE id = $1`,
    [compteId]
  );
  const c = res.rows[0];
  if (!c || !c.actif) throw new Error("COMPTE_INCONNU");

  // Un numéro saisissable porte CDF et USD : la devise demandée reste sur ce compte.
  if (isCompteSaisieBiDevise(c) && !isCompteParent(c)) {
    return c;
  }

  const parentId = isCompteParent(c)
    ? c.id
    : c.parent_id
      ? c.parent_id
      : null;

  if (!parentId) {
    throw new Error(`COMPTE_PARENT_SANS_SOUS:${c.numero}:${devise}`);
  }

  const enfants = await listerSousComptes(parentId);
  const actifs = enfants.filter((e) => e.actif && e.autorise_saisie !== false);
  const matchDevise = actifs.find(
    (e) =>
      isCompteFeuille(e) &&
      e.devise &&
      normalizeDevise(e.devise) === devise
  );
  const match = matchDevise || actifs[0];
  if (!match) {
    throw new Error(`SOUS_COMPTE_DEVISE_MANQUANT:${parentId}:${devise}`);
  }
  return match;
}
