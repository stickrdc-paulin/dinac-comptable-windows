/**
 * Ouvre les comptes officiels de remplacement dans le livre courant.
 * N’écrit pas les écritures déjà postées et ne renumérote aucun compte.
 */

import { query } from "./db";
import {
  COMPTES_OFFICIELS_REMPLACEMENT,
  correspondanceCompteEcarte,
  numeroPourNouvelleSaisie,
} from "./sycebnl-plan-lock";

type QueryFn = typeof query;

export async function assurerComptesOfficielsRemplacement(
  q: QueryFn = query
): Promise<void> {
  const existants = await q<{ numero: string; libelle: string }>(
    `SELECT numero, libelle FROM comptes`
  );
  const parNumero = new Map(existants.rows.map((c) => [c.numero, c]));
  const aOuvrir = new Set<string>();
  for (const c of existants.rows) {
    const corr = correspondanceCompteEcarte(c);
    if (!corr) continue;
    const cible = numeroPourNouvelleSaisie(c, existants.rows);
    if (cible) aOuvrir.add(cible);
  }
  for (const cible of aOuvrir) {
    if (parNumero.has(cible)) continue;
    const meta = COMPTES_OFFICIELS_REMPLACEMENT.find((c) => c.numero === cible);
    if (!meta) continue;
    await q(
      `INSERT INTO comptes (
         numero, libelle, classe, type_compte, sens_solde,
         referentiel, autorise_saisie, compte_systeme, actif, devise
       )
       SELECT $1, $2, $3, $4, $5, 'SYCEBNL', TRUE, TRUE, TRUE, NULL
       WHERE NOT EXISTS (SELECT 1 FROM comptes WHERE numero = $1)`,
      [meta.numero, meta.libelle, meta.classe, meta.type_compte, meta.sens_solde]
    );
  }
}

export async function resoudreCompteNouvelleSaisie(
  compte: { id: string; numero: string; libelle?: string | null },
  q: QueryFn = query
): Promise<{ id: string; numero: string; libelle: string } | null> {
  const livre = await q<{ numero: string; libelle: string; id: string }>(
    `SELECT id, numero, libelle FROM comptes`
  );
  const cible = numeroPourNouvelleSaisie(compte, livre.rows);
  if (cible === String(compte.numero || "").replace(/\D/g, "")) {
    return {
      id: compte.id,
      numero: compte.numero,
      libelle: String(compte.libelle || ""),
    };
  }
  const trouve = livre.rows.find((c) => c.numero === cible);
  if (trouve) {
    return { id: trouve.id, numero: trouve.numero, libelle: trouve.libelle };
  }
  await assurerComptesOfficielsRemplacement(q);
  const apres = await q<{ id: string; numero: string; libelle: string }>(
    `SELECT id, numero, libelle FROM comptes WHERE numero = $1`,
    [cible]
  );
  return apres.rows[0] || null;
}
