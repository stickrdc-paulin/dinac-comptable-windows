/**
 * Autorisations d’engagement avant fonds, et contrôle à l’écriture dans les livres.
 */

import { query } from "./db";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";
import { getAxeById } from "./axes";
import { normalizeDevise, type DeviseCode } from "./currency";
import { getSoldesFondsParProjets } from "./projet-fonds";
import type { MouvementFondsPiece } from "./projet-fonds-regles";
import {
  controlerEngagementAvantFonds,
  messageEngagementRefuse,
  montantConstatationAvantFonds,
  refusAutorisationEngagement,
  sourceEngagementDemande,
  type EngagementsProjet,
  type PlafondEngagement,
  type SourceEngagement,
} from "./engagement-avant-fonds-regles";

function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

export type AutorisationEngagement = {
  id: string;
  axe_projet_id: string;
  devise: DeviseCode;
  montant: number;
  source: SourceEngagement;
  motif: string;
  utilisateur_nom: string | null;
  cree_le: string;
};

export async function listAutorisationsEngagement(
  axeProjetId?: string | null
): Promise<AutorisationEngagement[]> {
  await ensureSycebnlSchema();
  const res = await query<{
    id: string;
    axe_projet_id: string;
    devise: string;
    montant: string;
    source: string;
    motif: string;
    utilisateur_nom: string | null;
    cree_le: string;
  }>(
    `SELECT a.id, a.axe_projet_id, a.devise, a.montant::text, a.source, a.motif,
            u.nom_complet AS utilisateur_nom, a.cree_le::text
     FROM projet_engagements_autorises a
     LEFT JOIN utilisateurs u ON u.id = a.utilisateur_id
     WHERE ($1::uuid IS NULL OR a.axe_projet_id = $1)
     ORDER BY a.cree_le DESC`,
    [axeProjetId || null]
  );
  return res.rows.map((r) => ({
    id: r.id,
    axe_projet_id: r.axe_projet_id,
    devise: normalizeDevise(r.devise),
    montant: roundMoney(Number(r.montant || 0)),
    source: sourceEngagementDemande(r.source) || "somme_decidee",
    motif: r.motif,
    utilisateur_nom: r.utilisateur_nom,
    cree_le: r.cree_le,
  }));
}

export async function plafondsEngagementParProjet(): Promise<
  Record<string, PlafondEngagement>
> {
  await ensureSycebnlSchema();
  const res = await query<{
    axe_projet_id: string;
    devise: string;
    total: string;
  }>(
    `SELECT axe_projet_id, devise, COALESCE(SUM(montant), 0)::text AS total
     FROM projet_engagements_autorises
     GROUP BY axe_projet_id, devise`
  );
  const out: Record<string, PlafondEngagement> = {};
  for (const r of res.rows) {
    const cur = out[r.axe_projet_id] || { autoriseCdf: 0, autoriseUsd: 0 };
    if (normalizeDevise(r.devise) === "USD") {
      cur.autoriseUsd = roundMoney(Number(r.total || 0));
    } else {
      cur.autoriseCdf = roundMoney(Number(r.total || 0));
    }
    out[r.axe_projet_id] = cur;
  }
  return out;
}

export async function engagementsConstatesParProjet(
  exerciceId: string | null
): Promise<Record<string, EngagementsProjet>> {
  await ensureSycebnlSchema();
  const charges = await query<{
    axe_projet_id: string;
    devise: string;
    montant: string;
  }>(
    `SELECT l.axe_projet_id, 
            COALESCE(NULLIF(TRIM(l.devise), ''), 'CDF') AS devise,
            COALESCE(SUM(l.debit - l.credit), 0)::text AS montant
     FROM lignes_ecriture l
     JOIN comptes c ON c.id = l.compte_id
     JOIN ecritures e ON e.id = l.ecriture_id
     WHERE l.axe_projet_id IS NOT NULL
       AND c.classe IN (2, 6)
       AND ($1::uuid IS NULL OR e.exercice_id = $1)
       AND NOT EXISTS (
         SELECT 1
         FROM lignes_ecriture lt
         JOIN comptes ct ON ct.id = lt.compte_id
         WHERE lt.ecriture_id = e.id
           AND ct.classe = 5
       )
     GROUP BY l.axe_projet_id, COALESCE(NULLIF(TRIM(l.devise), ''), 'CDF')`,
    [exerciceId]
  );
  const creances = await query<{
    axe_projet_id: string;
    devise: string;
    montant: string;
  }>(
    `SELECT l.axe_projet_id,
            COALESCE(NULLIF(TRIM(l.devise), ''), 'CDF') AS devise,
            COALESCE(SUM(l.debit - l.credit), 0)::text AS montant
     FROM lignes_ecriture l
     JOIN comptes c ON c.id = l.compte_id
     JOIN ecritures e ON e.id = l.ecriture_id
     WHERE l.axe_projet_id IS NOT NULL
       AND (c.numero LIKE '408%' OR c.numero LIKE '41%')
       AND ($1::uuid IS NULL OR e.exercice_id = $1)
     GROUP BY l.axe_projet_id, COALESCE(NULLIF(TRIM(l.devise), ''), 'CDF')`,
    [exerciceId]
  );
  const out: Record<string, EngagementsProjet> = {};
  function ensure(id: string): EngagementsProjet {
    if (!out[id]) {
      out[id] = {
        sansCaisseCdf: 0,
        sansCaisseUsd: 0,
        creanceOuverteCdf: 0,
        creanceOuverteUsd: 0,
      };
    }
    return out[id];
  }
  for (const r of charges.rows) {
    const cur = ensure(r.axe_projet_id);
    const m = roundMoney(Math.max(0, Number(r.montant || 0)));
    if (normalizeDevise(r.devise) === "USD") cur.sansCaisseUsd = m;
    else cur.sansCaisseCdf = m;
  }
  for (const r of creances.rows) {
    const cur = ensure(r.axe_projet_id);
    const m = roundMoney(Math.max(0, Number(r.montant || 0)));
    if (normalizeDevise(r.devise) === "USD") cur.creanceOuverteUsd = m;
    else cur.creanceOuverteCdf = m;
  }
  return out;
}

export async function autoriserEngagement(opts: {
  axeProjetId: string;
  devise: string;
  montant: number;
  source: string;
  motif: string;
  utilisateurId: string;
  exerciceId: string | null;
}): Promise<AutorisationEngagement> {
  await ensureSycebnlSchema();
  const axe = await getAxeById(opts.axeProjetId);
  if (!axe || axe.type_axe !== "projet") {
    throw new Error("Projet introuvable.");
  }
  const source = sourceEngagementDemande(opts.source);
  const devise = normalizeDevise(opts.devise);
  const engagements = await engagementsConstatesParProjet(opts.exerciceId);
  const creance =
    devise === "USD"
      ? Number(engagements[opts.axeProjetId]?.creanceOuverteUsd || 0)
      : Number(engagements[opts.axeProjetId]?.creanceOuverteCdf || 0);
  const refus = refusAutorisationEngagement({
    source,
    montant: opts.montant,
    devise,
    creanceOuverte: creance,
  });
  if (refus) throw new Error(refus);
  const motif = String(opts.motif || "").trim();
  if (!motif) throw new Error("Le motif de l’autorisation est obligatoire.");
  const res = await query<{ id: string }>(
    `INSERT INTO projet_engagements_autorises
       (axe_projet_id, devise, montant, source, motif, utilisateur_id)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [
      opts.axeProjetId,
      devise,
      roundMoney(opts.montant),
      source,
      motif,
      opts.utilisateurId,
    ]
  );
  const liste = await listAutorisationsEngagement(opts.axeProjetId);
  const cree = liste.find((a) => a.id === res.rows[0].id);
  if (!cree) throw new Error("Autorisation enregistrée, puis introuvable.");
  return cree;
}

export async function assertEngagementAvantFonds(opts: {
  exerciceId: string | null;
  mouvements: MouvementFondsPiece[];
}): Promise<void> {
  const piece = montantConstatationAvantFonds(opts.mouvements);
  if (!(piece.cdf > 0.009) && !(piece.usd > 0.009)) return;
  const axe = opts.mouvements.find((m) => m.axeProjetId)?.axeProjetId;
  if (!axe) return;
  const [soldes, plafonds, engagements] = await Promise.all([
    getSoldesFondsParProjets(opts.exerciceId),
    plafondsEngagementParProjet(),
    engagementsConstatesParProjet(opts.exerciceId),
  ]);
  const check = controlerEngagementAvantFonds({
    axeProjetId: axe,
    piece,
    soldes: soldes[axe],
    plafond: plafonds[axe],
    engagements: engagements[axe],
  });
  if (!check.ok) throw new Error(messageEngagementRefuse(check.detail));
}
