/**
 * Installe le plan officiel SYCEBNL dans le livre courant.
 * N’écrit aucune écriture. Ne copie rien d’un livre vers l’autre.
 * Un compte déjà présent garde son numéro et son libellé.
 */

import { query } from "./db";
import { listePlanOfficiel, compteOfficielExact } from "./sycebnl-plan-lock";
import {
  metaCompteOfficiel,
  officielADesEnfants,
  parentOfficielNumero,
} from "./sycebnl-plan-meta";
import planSeed from "../../sql/plan-smt-projet.json";

type QueryFn = typeof query;

type CompteSeed = {
  numero: string;
  libelle: string;
  classe: number;
  type_compte: string;
  sens_solde: string;
  autorise_saisie?: boolean;
};

const COMPTES_PROLONGEMENT_DEFAUT: CompteSeed[] = planSeed.comptes;

let installing: Promise<void> | null = null;

export function compteOfficielInstalleParDefaut(numero: string): boolean {
  return compteOfficielExact(numero) != null;
}

export async function assurerPlanOfficiel(
  q: QueryFn = query
): Promise<void> {
  if (q === query) {
    if (installing) {
      await installing;
      return;
    }
    installing = installerPlanOfficiel(q).finally(() => {
      installing = null;
    });
    await installing;
    return;
  }
  await installerPlanOfficiel(q);
}

async function insererSiAbsent(
  q: QueryFn,
  compte: {
    numero: string;
    libelle: string;
    classe: number;
    type_compte: string;
    sens_solde: string;
    autorise_saisie: boolean;
  }
): Promise<void> {
  await q(
    `INSERT INTO comptes (
       numero, libelle, classe, type_compte, sens_solde,
       referentiel, autorise_saisie, compte_systeme, actif, devise
     )
     SELECT $1, $2, $3, $4, $5, 'SYCEBNL', $6, TRUE, TRUE, NULL
     WHERE NOT EXISTS (SELECT 1 FROM comptes WHERE numero = $1)`,
    [
      compte.numero,
      compte.libelle,
      compte.classe,
      compte.type_compte,
      compte.sens_solde,
      compte.autorise_saisie,
    ]
  );
}

async function installerPlanOfficiel(q: QueryFn): Promise<void> {
  const officiels = listePlanOfficiel();
  const numerosOfficiels = new Set(officiels.map((c) => c.numero));
  const existants = await q<{ numero: string }>(`SELECT numero FROM comptes`);
  const deja = new Set(existants.rows.map((c) => c.numero));

  const officielsManquants = officiels.filter((c) => !deja.has(c.numero));
  if (officielsManquants.length) {
    const payload = officielsManquants.map((compte) => {
      const meta = metaCompteOfficiel(compte.numero, compte.classe);
      return {
        numero: compte.numero,
        libelle: compte.libelle,
        classe: compte.classe,
        type_compte: meta.type_compte,
        sens_solde: meta.sens_solde,
        autorise_saisie: !officielADesEnfants(compte.numero, numerosOfficiels),
      };
    });
    await q(
      `INSERT INTO comptes (
         numero, libelle, classe, type_compte, sens_solde,
         referentiel, autorise_saisie, compte_systeme, actif, devise
       )
       SELECT x.numero, x.libelle, x.classe, x.type_compte, x.sens_solde,
              'SYCEBNL', x.autorise_saisie, TRUE, TRUE, NULL
       FROM json_to_recordset($1::json) AS x(
         numero text,
         libelle text,
         classe smallint,
         type_compte text,
         sens_solde text,
         autorise_saisie boolean
       )
       WHERE NOT EXISTS (SELECT 1 FROM comptes c WHERE c.numero = x.numero)`,
      [JSON.stringify(payload)]
    );
  }

  for (const compte of COMPTES_PROLONGEMENT_DEFAUT) {
    if (deja.has(compte.numero)) continue;
    await insererSiAbsent(q, {
      numero: compte.numero,
      libelle: compte.libelle,
      classe: compte.classe,
      type_compte: compte.type_compte,
      sens_solde: compte.sens_solde,
      autorise_saisie: compte.autorise_saisie !== false,
    });
  }

  const apres = await q<{
    id: string;
    numero: string;
    parent_id: string | null;
  }>(`SELECT id, numero, parent_id FROM comptes`);
  const ids = new Map(apres.rows.map((c) => [c.numero, c.id]));
  for (const row of apres.rows) {
    if (!numerosOfficiels.has(row.numero) || row.parent_id) continue;
    const parentNumero = parentOfficielNumero(row.numero, numerosOfficiels);
    const parentId = parentNumero ? ids.get(parentNumero) : null;
    if (!parentId) continue;
    await q(
      `UPDATE comptes SET parent_id = $1 WHERE id = $2 AND parent_id IS NULL`,
      [parentId, row.id]
    );
  }
}
