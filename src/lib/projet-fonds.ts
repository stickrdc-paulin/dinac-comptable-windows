import { query } from "@/lib/db";
import {
  idsProjetsRestriction,
  sqlLigneProjetAutorise,
} from "@/lib/droits-projets";
import {
  imputerMouvementsPiece,
  type MouvementFondsPiece,
  type SoldesFondsProjet,
} from "./projet-fonds-regles";

export {
  controlerFondsProjetApresPiece,
  impactPieceFondsProjet,
  imputerMouvementsPiece,
  isCompteFondsRecus,
  isCompteFondsUtilises,
  isCompteQuotePartFonds,
  messageFondsProjetInsuffisants,
  type FondsProjetInsuffisantDetail,
  type ImpactFondsNatif,
  type LigneImpactFonds,
  type MouvementFondsPiece,
  type SoldesFondsNatif,
  type SoldesFondsProjet,
} from "./projet-fonds-regles";

function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

/**
 * Soldes fonds par axe projet pour un exercice.
 * Décaissés (= reçus) : fonds 101/161/162/462/701… seulement si la pièce touche la trésorerie,
 * ou encaissement 521/408 d’une créance déjà constatée. Hors quote-part 702.
 * Utilisés : emplois cl.6 + acquisitions cl.2 seulement avec sortie de trésorerie,
 * ou paiement 401/521 d’une dette déjà constatée. Une pièce sans caisse ne change pas le disponible.
 * Après un change ouvert sur la pièce, l’emploi suit la devise décaissée.
 * Pas de repli budget : le budget n’est pas un fonds reçu.
 */
export async function getSoldesFondsParProjets(
  exerciceId: string | null,
  opts?: {
    dateDebut?: string | null;
    dateFin?: string | null;
    axeFondsId?: string | null;
    axeBailleurId?: string | null;
  }
): Promise<Record<string, SoldesFondsProjet>> {
  const projetsAutorises = await idsProjetsRestriction();
  const mvt = await query<{
    ecriture_id: string;
    axe_projet_id: string;
    numero: string;
    classe: number;
    devise: string;
    debit: string;
    credit: string;
  }>(
    `SELECT l.ecriture_id::text, l.axe_projet_id, c.numero, c.classe,
            COALESCE(NULLIF(TRIM(l.devise), ''), COALESCE(NULLIF(TRIM(c.devise), ''), 'CDF'), 'CDF') AS devise,
            COALESCE(l.debit, 0)::text AS debit,
            COALESCE(l.credit, 0)::text AS credit
     FROM lignes_ecriture l
     JOIN comptes c ON c.id = l.compte_id
     JOIN ecritures e ON e.id = l.ecriture_id
     WHERE l.axe_projet_id IS NOT NULL
       AND c.actif = TRUE
       AND (
         c.classe IN (2, 5, 6)
         OR c.numero IN ('478600', '479700', '478100', '478200')
         OR c.numero ~ '^(401|404|408|41|42|43|44|481)'
         OR (
           c.numero ~ '^(101|161|162|163|164|165|462|463|464|701|751|707)'
           AND c.numero !~ '^702'
         )
       )
       AND NOT (
         c.numero ~ '^(101|161|162|163|164|165|462|463|464|701|751|707)'
         AND EXISTS (
           SELECT 1
           FROM lignes_ecriture lq
           JOIN comptes cq ON cq.id = lq.compte_id
           WHERE lq.ecriture_id = e.id
             AND cq.numero ~ '^702'
         )
       )
       AND ($1::uuid IS NULL OR e.exercice_id = $1)
       AND ($2::date IS NULL OR e.date_ecriture >= $2::date)
       AND ($3::date IS NULL OR e.date_ecriture <= $3::date)
       AND ($4::uuid IS NULL OR l.axe_fonds_id = $4)
       AND ($5::uuid IS NULL OR l.axe_bailleur_id = $5)
       AND ${sqlLigneProjetAutorise("l", 6)}`,
    [
      exerciceId,
      opts?.dateDebut || null,
      opts?.dateFin || null,
      opts?.axeFondsId || null,
      opts?.axeBailleurId || null,
      projetsAutorises,
    ]
  );

  const byId: Record<string, SoldesFondsProjet> = {};

  function ensure(id: string): SoldesFondsProjet {
    if (!byId[id]) {
      byId[id] = {
        axeId: id,
        fondsDecaisses: 0,
        fondsUtilises: 0,
        fondsDisponible: 0,
        sourceDecaisses: "aucun",
        devise: "CDF",
        natif: {
          recusCdf: 0,
          recusUsd: 0,
          utilisesCdf: 0,
          utilisesUsd: 0,
          disponibleCdf: 0,
          disponibleUsd: 0,
        },
      };
    }
    return byId[id];
  }

  const parPiece = new Map<string, MouvementFondsPiece[]>();
  for (const r of mvt.rows) {
    const cle = `${r.axe_projet_id}:${r.ecriture_id}`;
    const liste = parPiece.get(cle) || [];
    liste.push({
      axeProjetId: r.axe_projet_id,
      ecritureId: r.ecriture_id,
      numero: r.numero,
      classe: Number(r.classe),
      devise: r.devise,
      debit: Number(r.debit),
      credit: Number(r.credit),
    });
    parPiece.set(cle, liste);
  }

  for (const mouvements of parPiece.values()) {
    const axe = mouvements[0]?.axeProjetId;
    if (!axe) continue;
    const s = ensure(axe);
    const impact = imputerMouvementsPiece(mouvements);
    s.natif.recusCdf = roundMoney(s.natif.recusCdf + impact.deltaRecusCdf);
    s.natif.recusUsd = roundMoney(s.natif.recusUsd + impact.deltaRecusUsd);
    s.natif.utilisesCdf = roundMoney(s.natif.utilisesCdf + impact.deltaUtilisesCdf);
    s.natif.utilisesUsd = roundMoney(s.natif.utilisesUsd + impact.deltaUtilisesUsd);
  }

  for (const s of Object.values(byId)) {
    s.natif.recusCdf = roundMoney(Math.max(0, s.natif.recusCdf));
    s.natif.recusUsd = roundMoney(Math.max(0, s.natif.recusUsd));
    s.natif.disponibleCdf = roundMoney(s.natif.recusCdf - s.natif.utilisesCdf);
    s.natif.disponibleUsd = roundMoney(s.natif.recusUsd - s.natif.utilisesUsd);
    s.fondsDecaisses = s.natif.recusCdf;
    s.fondsUtilises = s.natif.utilisesCdf;
    s.fondsDisponible = s.natif.disponibleCdf;
    if (s.natif.recusCdf > 0 || s.natif.recusUsd > 0) {
      s.sourceDecaisses = "ecritures";
    }
  }

  return byId;
}

/**
 * Mouvements de fonds portés par une pièce de quote-part 702.
 * Ils ne doivent pas réduire les ressources / fonds reçus.
 */
export async function mouvementsQuotePartFonds(opts: {
  exerciceId?: string | null;
  dateDebut?: string | null;
  dateFin?: string | null;
  axeProjetId?: string | null;
  axeFondsId?: string | null;
  axeBailleurId?: string | null;
  strictDates?: boolean;
}): Promise<
  Array<{
    numero: string;
    devise: string;
    total_debit: number;
    total_credit: number;
  }>
> {
  const projetsAutorises = await idsProjetsRestriction();
  const res = await query<{
    numero: string;
    devise: string;
    total_debit: string;
    total_credit: string;
  }>(
    `SELECT c.numero,
            COALESCE(NULLIF(TRIM(l.devise), ''), COALESCE(NULLIF(TRIM(c.devise), ''), 'CDF'), 'CDF') AS devise,
            COALESCE(SUM(l.debit), 0)::text AS total_debit,
            COALESCE(SUM(l.credit), 0)::text AS total_credit
     FROM lignes_ecriture l
     JOIN comptes c ON c.id = l.compte_id
     JOIN ecritures e ON e.id = l.ecriture_id
     WHERE c.actif = TRUE
       AND c.numero ~ '^(101|161|162|163|164|165|462|463|464|701|751|707)'
       AND c.numero !~ '^702'
       AND EXISTS (
         SELECT 1
         FROM lignes_ecriture lq
         JOIN comptes cq ON cq.id = lq.compte_id
         WHERE lq.ecriture_id = e.id
           AND cq.numero ~ '^702'
       )
       AND ($1::uuid IS NULL OR e.exercice_id = $1)
       AND (
         $7::boolean = FALSE
         OR (
           ($2::date IS NULL OR e.date_ecriture >= $2::date)
           AND ($3::date IS NULL OR e.date_ecriture <= $3::date)
         )
       )
       AND ($4::uuid IS NULL OR l.axe_projet_id = $4)
       AND ($5::uuid IS NULL OR l.axe_fonds_id = $5)
       AND ($6::uuid IS NULL OR l.axe_bailleur_id = $6)
       AND ${sqlLigneProjetAutorise("l", 8)}
     GROUP BY c.numero,
              COALESCE(NULLIF(TRIM(l.devise), ''), COALESCE(NULLIF(TRIM(c.devise), ''), 'CDF'), 'CDF')`,
    [
      opts.exerciceId || null,
      opts.dateDebut || null,
      opts.dateFin || null,
      opts.axeProjetId || null,
      opts.axeFondsId || null,
      opts.axeBailleurId || null,
      !opts.exerciceId || opts.strictDates !== false,
      projetsAutorises,
    ]
  );
  return res.rows.map((r) => ({
    numero: r.numero,
    devise: r.devise,
    total_debit: roundMoney(Number(r.total_debit)),
    total_credit: roundMoney(Number(r.total_credit)),
  }));
}
