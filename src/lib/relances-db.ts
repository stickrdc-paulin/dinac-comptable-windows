import { query } from "./db";
import { normalizeDevise, roundMoney } from "./currency";
import { soldesRelance, type SoldeRelance } from "./relances-tiers";
import { soldeDisponible } from "./fonds-prealables";
import { idsProjetsRestriction, sqlLigneProjetAutorise } from "./droits-projets";

export type TiersRelance = {
  id: string;
  code: string;
  nom: string;
  type_tiers: string;
  compte_id: string | null;
};

export async function listTiersRelance(): Promise<TiersRelance[]> {
  const projetsAutorises = await idsProjetsRestriction();
  const res = await query<TiersRelance>(
    `SELECT t.id::text, t.code, t.nom, t.type_tiers, t.compte_id::text
     FROM tiers t
     WHERE t.actif = TRUE
       AND (
         $1::uuid[] IS NULL
         OR EXISTS (
           SELECT 1 FROM lignes_ecriture l
           WHERE (
             l.tiers_id = t.id
             OR (
               t.compte_id IS NOT NULL
               AND l.compte_id = t.compte_id
               AND l.tiers_id IS NULL
             )
           )
             AND l.axe_projet_id = ANY($1::uuid[])
         )
       )
     ORDER BY t.code`,
    [projetsAutorises]
  );
  return res.rows;
}

export async function listSoldesRelance(aujourdhui: string): Promise<SoldeRelance[]> {
  const projetsAutorises = await idsProjetsRestriction();
  const mouvements = await query<{
    tiers_id: string;
    date_ecriture: string;
    debit: string;
    credit: string;
    devise: string;
    lettrage: string | null;
  }>(
    `SELECT t.id::text AS tiers_id, e.date_ecriture::text, l.debit::text, l.credit::text,
            COALESCE(NULLIF(l.devise, ''), 'CDF') AS devise, l.lettrage
     FROM tiers t
     JOIN lignes_ecriture l
       ON l.tiers_id = t.id
       OR (
            t.compte_id IS NOT NULL
            AND l.compte_id = t.compte_id
            AND l.tiers_id IS NULL
            AND NOT EXISTS (
              SELECT 1 FROM tiers autre
              WHERE autre.actif = TRUE
                AND autre.compte_id = t.compte_id
                AND autre.id <> t.id
            )
          )
     JOIN ecritures e ON e.id = l.ecriture_id
     WHERE t.actif = TRUE
       AND COALESCE(l.lettrage, '') = ''
       AND ${sqlLigneProjetAutorise("l", 1)}`,
    [projetsAutorises]
  );
  return soldesRelance(
    mouvements.rows.map((m) => ({
      tiersId: m.tiers_id,
      date: m.date_ecriture,
      debit: Number(m.debit || 0),
      credit: Number(m.credit || 0),
      devise: m.devise,
      lettrage: m.lettrage,
    })),
    aujourdhui
  );
}

export type ContextePiece = {
  ecritureId: string;
  tiersId: string | null;
  projetId: string | null;
  budgetLigneId: string | null;
  compteContrepartieId: string | null;
  prefixeCharge: string | null;
};

export async function contextePieces(
  ecritureIds: string[]
): Promise<Map<string, ContextePiece>> {
  const ids = [...new Set(ecritureIds.filter(Boolean))];
  const out = new Map<string, ContextePiece>();
  if (ids.length === 0) return out;
  const res = await query<{
    ecriture_id: string;
    tiers_id: string | null;
    projet_id: string | null;
    budget_id: string | null;
    compte_contrepartie_id: string | null;
    prefixe_charge: string | null;
  }>(
    `SELECT e.id::text AS ecriture_id,
            (SELECT l.tiers_id::text FROM lignes_ecriture l
              WHERE l.ecriture_id = e.id AND l.tiers_id IS NOT NULL LIMIT 1) AS tiers_id,
            (SELECT l.axe_projet_id::text FROM lignes_ecriture l
              WHERE l.ecriture_id = e.id AND l.axe_projet_id IS NOT NULL LIMIT 1) AS projet_id,
            (SELECT l.budget_ligne_id::text FROM lignes_ecriture l
              WHERE l.ecriture_id = e.id AND l.budget_ligne_id IS NOT NULL LIMIT 1) AS budget_id,
            (SELECT l.compte_id::text FROM lignes_ecriture l
              JOIN comptes c ON c.id = l.compte_id
              WHERE l.ecriture_id = e.id
                AND (c.numero LIKE '40%' OR c.numero LIKE '41%')
              ORDER BY CASE WHEN l.credit > 0 THEN 0 ELSE 1 END
              LIMIT 1) AS compte_contrepartie_id,
            (SELECT c.numero FROM lignes_ecriture l
              JOIN comptes c ON c.id = l.compte_id
              WHERE l.ecriture_id = e.id AND l.debit > 0 AND c.classe IN (2, 6)
              LIMIT 1) AS prefixe_charge
     FROM ecritures e
     WHERE e.id = ANY($1::uuid[])`,
    [ids]
  );
  for (const row of res.rows) {
    out.set(row.ecriture_id, {
      ecritureId: row.ecriture_id,
      tiersId: row.tiers_id,
      projetId: row.projet_id,
      budgetLigneId: row.budget_id,
      compteContrepartieId: row.compte_contrepartie_id,
      prefixeCharge: row.prefixe_charge,
    });
  }
  return out;
}

export async function tresorerieDisponibleParDevise(): Promise<{
  CDF: number;
  USD: number;
}> {
  const res = await query<{
    devise: string;
    sens_solde: string;
    total_debit: string;
    total_credit: string;
  }>(
    `SELECT COALESCE(NULLIF(l.devise, ''), 'CDF') AS devise,
            COALESCE(c.sens_solde, 'debiteur') AS sens_solde,
            COALESCE(SUM(l.debit), 0)::text AS total_debit,
            COALESCE(SUM(l.credit), 0)::text AS total_credit
     FROM comptes c
     JOIN lignes_ecriture l ON l.compte_id = c.id
     JOIN ecritures e ON e.id = l.ecriture_id
     WHERE c.actif = TRUE
       AND c.classe = 5
       AND COALESCE(c.autorise_saisie, TRUE) = TRUE
     GROUP BY COALESCE(NULLIF(l.devise, ''), 'CDF'),
              COALESCE(c.sens_solde, 'debiteur')`
  );
  const out = { CDF: 0, USD: 0 };
  for (const row of res.rows) {
    const devise = normalizeDevise(row.devise);
    const solde = soldeDisponible(
      Number(row.total_debit || 0),
      Number(row.total_credit || 0),
      row.sens_solde
    );
    out[devise] = roundMoney(out[devise] + solde);
  }
  return out;
}

export async function soldeOuvertTiers(
  tiersId: string,
  devise: string
): Promise<number> {
  const soldes = await listSoldesRelance("9999-12-31");
  const d = normalizeDevise(devise);
  const ligne = soldes.find((s) => s.tiersId === tiersId && s.devise === d);
  return roundMoney(Math.abs(Number(ligne?.solde || 0)));
}
