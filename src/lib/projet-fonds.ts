import { query } from "@/lib/db";
import {
  idsProjetsRestriction,
  sqlLigneProjetAutorise,
} from "@/lib/droits-projets";

function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

/**
 * Comptes de fonds reçus / mis à disposition du projet.
 * Inclut fonds propres (101), emprunts (161), schéma officiel 162/462,
 * legacy 701/751 et 707. Exclut 702 (quote-part / neutralisation App. 8)
 * et les gains ou pertes de change 77 / 67, qui restent visibles ailleurs.
 * La quote-part 462 → 702 ne diminue pas les fonds reçus : elle neutralise
 * une charge déjà comptée dans les fonds utilisés.
 */
export function isCompteFondsRecus(numero: string): boolean {
  const n = String(numero || "");
  if (/^702/.test(n)) return false;
  return /^(101|161|162|163|164|165|462|463|464|701|751|707)/.test(n);
}

/** Emplois / dépenses projet : immobilisations cl.2 + charges cl.6. */
export function isCompteFondsUtilises(classe: number): boolean {
  const c = Number(classe);
  return c === 2 || c === 6;
}

/** Quote-part App. 8 : la pièce touche 702, donc le mouvement de fonds n’est pas un reçu. */
export function isCompteQuotePartFonds(numero: string): boolean {
  return /^702/.test(String(numero || ""));
}

export type SoldesFondsNatif = {
  recusCdf: number;
  recusUsd: number;
  utilisesCdf: number;
  utilisesUsd: number;
  disponibleCdf: number;
  disponibleUsd: number;
};

export type SoldesFondsProjet = {
  axeId: string;
  /** Fonds reçus / mis à disposition (écritures ; fonds propres = reçus). CV CDF pour le garde-fou. */
  fondsDecaisses: number;
  /** Emplois / dépenses (écritures cl.6 + immobilisations cl.2). CV CDF pour le garde-fou. */
  fondsUtilises: number;
  /** Décaissés − utilisés ; jamais négatif en saisie (garde-fou). CV CDF. */
  fondsDisponible: number;
  sourceDecaisses: "ecritures" | "aucun";
  /** Garde-fou : contrevaleur CDF (taux de ligne). Affichage = natif. */
  devise: "CDF";
  natif: SoldesFondsNatif;
};

export type LigneImpactFonds = {
  compteId: string;
  numero?: string;
  classe?: number;
  debit: number;
  credit: number;
  taux_cdf?: number;
  axeProjetId?: string | null;
};

export type FondsProjetInsuffisantDetail = {
  code: "FONDS_PROJET_INSUFFISANTS";
  axeProjetId: string;
  fondsDecaisses: number;
  fondsUtilises: number;
  pieceUtilises: number;
  manque: number;
};

/**
 * Soldes fonds par axe projet pour un exercice.
 * Décaissés (= reçus) : mouvements des comptes 101/161/162/462/701… rattachés au projet,
 * hors quote-part 702. La quote-part ne réduit pas les fonds reçus.
 * Utilisés : emplois cl.6 + acquisitions cl.2.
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
    axe_projet_id: string;
    numero: string;
    classe: number;
    devise: string;
    total_debit: string;
    total_credit: string;
    total_debit_cv: string;
    total_credit_cv: string;
  }>(
    `SELECT l.axe_projet_id, c.numero, c.classe,
            COALESCE(NULLIF(TRIM(l.devise), ''), COALESCE(NULLIF(TRIM(c.devise), ''), 'CDF'), 'CDF') AS devise,
            COALESCE(SUM(l.debit), 0)::text AS total_debit,
            COALESCE(SUM(l.credit), 0)::text AS total_credit,
            COALESCE(SUM(ROUND(l.debit * COALESCE(NULLIF(l.taux_cdf, 0), 1), 2)), 0)::text AS total_debit_cv,
            COALESCE(SUM(ROUND(l.credit * COALESCE(NULLIF(l.taux_cdf, 0), 1), 2)), 0)::text AS total_credit_cv
     FROM lignes_ecriture l
     JOIN comptes c ON c.id = l.compte_id
     JOIN ecritures e ON e.id = l.ecriture_id
     WHERE l.axe_projet_id IS NOT NULL
       AND c.actif = TRUE
       AND (
         c.classe IN (2, 6)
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
       AND ${sqlLigneProjetAutorise("l", 6)}
     GROUP BY l.axe_projet_id, c.numero, c.classe,
              COALESCE(NULLIF(TRIM(l.devise), ''), COALESCE(NULLIF(TRIM(c.devise), ''), 'CDF'), 'CDF')`,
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

  for (const r of mvt.rows) {
    const s = ensure(r.axe_projet_id);
    const dCv = Number(r.total_debit_cv);
    const cCv = Number(r.total_credit_cv);
    const d = Number(r.total_debit);
    const c = Number(r.total_credit);
    const usd = String(r.devise || "CDF").toUpperCase() === "USD";
    if (isCompteFondsRecus(r.numero)) {
      s.fondsDecaisses = roundMoney(s.fondsDecaisses + (cCv - dCv));
      if (usd) s.natif.recusUsd = roundMoney(s.natif.recusUsd + (c - d));
      else s.natif.recusCdf = roundMoney(s.natif.recusCdf + (c - d));
      if (s.fondsDecaisses !== 0) s.sourceDecaisses = "ecritures";
    } else if (isCompteFondsUtilises(r.classe)) {
      s.fondsUtilises = roundMoney(s.fondsUtilises + (dCv - cCv));
      if (usd) s.natif.utilisesUsd = roundMoney(s.natif.utilisesUsd + (d - c));
      else s.natif.utilisesCdf = roundMoney(s.natif.utilisesCdf + (d - c));
    }
  }

  for (const s of Object.values(byId)) {
    s.fondsDecaisses = roundMoney(Math.max(0, s.fondsDecaisses));
    s.fondsUtilises = roundMoney(s.fondsUtilises);
    s.fondsDisponible = roundMoney(s.fondsDecaisses - s.fondsUtilises);
    s.natif.recusCdf = roundMoney(Math.max(0, s.natif.recusCdf));
    s.natif.recusUsd = roundMoney(Math.max(0, s.natif.recusUsd));
    s.natif.disponibleCdf = roundMoney(s.natif.recusCdf - s.natif.utilisesCdf);
    s.natif.disponibleUsd = roundMoney(s.natif.recusUsd - s.natif.utilisesUsd);
    if (s.fondsDecaisses > 0) s.sourceDecaisses = "ecritures";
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

function montantCv(debit: number, credit: number, taux?: number) {
  const t = Number(taux);
  const rate = t && t > 0 ? t : 1;
  return {
    d: roundMoney(Number(debit || 0) * rate),
    c: roundMoney(Number(credit || 0) * rate),
  };
}

/**
 * Impact d’une pièce sur reçus / utilisés par axe projet (CV CDF).
 */
export function impactPieceFondsProjet(
  lignes: LigneImpactFonds[],
  comptesById: Map<string, { numero: string; classe: number }>,
  axeProjetIdGlobal?: string | null
): Record<string, { deltaRecus: number; deltaUtilises: number }> {
  const out: Record<string, { deltaRecus: number; deltaUtilises: number }> = {};

  function ensure(id: string) {
    if (!out[id]) out[id] = { deltaRecus: 0, deltaUtilises: 0 };
    return out[id];
  }

  const pieceQuotePart = lignes.some((l) => {
    const meta = comptesById.get(l.compteId);
    return isCompteQuotePartFonds(l.numero || meta?.numero || "");
  });

  for (const l of lignes) {
    const axe = l.axeProjetId || axeProjetIdGlobal || null;
    if (!axe) continue;
    const meta = comptesById.get(l.compteId);
    const numero = l.numero || meta?.numero || "";
    const classe = l.classe != null ? Number(l.classe) : Number(meta?.classe || 0);
    const { d, c } = montantCv(l.debit, l.credit, l.taux_cdf);
    const s = ensure(axe);
    if (isCompteFondsRecus(numero)) {
      if (pieceQuotePart) continue;
      s.deltaRecus = roundMoney(s.deltaRecus + (c - d));
    } else if (isCompteFondsUtilises(classe)) {
      s.deltaUtilises = roundMoney(s.deltaUtilises + (d - c));
    }
  }

  return out;
}

export function messageFondsProjetInsuffisants(
  d: FondsProjetInsuffisantDetail
): string {
  return (
    `Fonds projet insuffisants : disponibles ne peuvent pas être négatifs. ` +
    `Reçus (décaissés) ${d.fondsDecaisses.toFixed(2)} CDF, ` +
    `déjà utilisés ${roundMoney(d.fondsUtilises - d.pieceUtilises).toFixed(2)} CDF, ` +
    `cette pièce +${d.pieceUtilises.toFixed(2)} CDF ` +
    `(manque ${d.manque.toFixed(2)} CDF). ` +
    `Saisir d’abord un reçu de fonds (ex. D banque/caisse · C 101000 / 162000 / 462000 / 701000) avec l’axe projet.`
  );
}

/**
 * Bloque une pièce qui ferait utilisés > décaissés (reçus) sur un projet.
 * Les pièces qui n’augmentent pas les utilisations (ou qui ajoutent des reçus
 * suffisants) passent.
 */
export function controlerFondsProjetApresPiece(opts: {
  soldesAvant: Record<string, SoldesFondsProjet>;
  impact: Record<string, { deltaRecus: number; deltaUtilises: number }>;
}): { ok: true } | { ok: false; detail: FondsProjetInsuffisantDetail } {
  for (const [axeId, delta] of Object.entries(opts.impact)) {
    if (!(delta.deltaUtilises > 0.009)) continue;
    const avant = opts.soldesAvant[axeId];
    const recus = roundMoney(
      Math.max(0, Number(avant?.fondsDecaisses || 0) + delta.deltaRecus)
    );
    const utilises = roundMoney(
      Number(avant?.fondsUtilises || 0) + delta.deltaUtilises
    );
    if (utilises <= recus + 0.009) continue;
    return {
      ok: false,
      detail: {
        code: "FONDS_PROJET_INSUFFISANTS",
        axeProjetId: axeId,
        fondsDecaisses: recus,
        fondsUtilises: utilises,
        pieceUtilises: roundMoney(delta.deltaUtilises),
        manque: roundMoney(utilises - recus),
      },
    };
  }
  return { ok: true };
}
