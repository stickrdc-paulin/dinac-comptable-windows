import { query } from "@/lib/db";

function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

/**
 * Comptes de fonds reçus / mis à disposition du projet (CV crédit net).
 * Inclut fonds propres (101), emprunts (161), schéma officiel 162/462,
 * legacy 701/751 et 707/77. Exclut 702 (quote-part / neutralisation App. 8).
 */
export function isCompteFondsRecus(numero: string): boolean {
  const n = String(numero || "");
  if (/^702/.test(n)) return false;
  return /^(101|161|162|163|164|165|462|463|464|701|751|707|77)/.test(n);
}

/** Emplois / dépenses projet : immobilisations cl.2 + charges cl.6. */
export function isCompteFondsUtilises(classe: number): boolean {
  const c = Number(classe);
  return c === 2 || c === 6;
}

export type SoldesFondsProjet = {
  axeId: string;
  /** Fonds reçus / mis à disposition (écritures ; fonds propres = reçus). */
  fondsDecaisses: number;
  /** Emplois / dépenses (écritures cl.6 + immobilisations cl.2). */
  fondsUtilises: number;
  /** Décaissés − utilisés ; jamais négatif en saisie (garde-fou). */
  fondsDisponible: number;
  sourceDecaisses: "ecritures" | "aucun";
  /** Soldes projet en contrevaleur CDF. */
  devise: "CDF";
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
 * Décaissés (= reçus) : crédit net des comptes 101/161/162/462/701… rattachés au projet.
 * Utilisés : emplois cl.6 + acquisitions cl.2.
 * Pas de repli budget : le budget n’est pas un fonds reçu.
 */
export async function getSoldesFondsParProjets(
  exerciceId: string | null
): Promise<Record<string, SoldesFondsProjet>> {
  const mvt = await query<{
    axe_projet_id: string;
    numero: string;
    classe: number;
    total_debit: string;
    total_credit: string;
  }>(
    `SELECT l.axe_projet_id, c.numero, c.classe,
            COALESCE(SUM(ROUND(l.debit * COALESCE(NULLIF(l.taux_cdf, 0), 1), 2)), 0)::text AS total_debit,
            COALESCE(SUM(ROUND(l.credit * COALESCE(NULLIF(l.taux_cdf, 0), 1), 2)), 0)::text AS total_credit
     FROM lignes_ecriture l
     JOIN comptes c ON c.id = l.compte_id
     JOIN ecritures e ON e.id = l.ecriture_id
     WHERE l.axe_projet_id IS NOT NULL
       AND c.actif = TRUE
       AND (
         c.classe IN (2, 6)
         OR (
           c.numero ~ '^(101|161|162|163|164|165|462|463|464|701|751|707|77)'
           AND c.numero !~ '^702'
         )
       )
       AND ($1::uuid IS NULL OR e.exercice_id = $1)
     GROUP BY l.axe_projet_id, c.numero, c.classe`,
    [exerciceId]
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
      };
    }
    return byId[id];
  }

  for (const r of mvt.rows) {
    const s = ensure(r.axe_projet_id);
    const d = Number(r.total_debit);
    const c = Number(r.total_credit);
    if (isCompteFondsRecus(r.numero)) {
      s.fondsDecaisses = roundMoney(s.fondsDecaisses + (c - d));
      if (s.fondsDecaisses !== 0) s.sourceDecaisses = "ecritures";
    } else if (isCompteFondsUtilises(r.classe)) {
      s.fondsUtilises = roundMoney(s.fondsUtilises + (d - c));
    }
  }

  for (const s of Object.values(byId)) {
    s.fondsDecaisses = roundMoney(Math.max(0, s.fondsDecaisses));
    s.fondsUtilises = roundMoney(s.fondsUtilises);
    s.fondsDisponible = roundMoney(s.fondsDecaisses - s.fondsUtilises);
    if (s.fondsDecaisses > 0) s.sourceDecaisses = "ecritures";
  }

  return byId;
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

  for (const l of lignes) {
    const axe = l.axeProjetId || axeProjetIdGlobal || null;
    if (!axe) continue;
    const meta = comptesById.get(l.compteId);
    const numero = l.numero || meta?.numero || "";
    const classe = l.classe != null ? Number(l.classe) : Number(meta?.classe || 0);
    const { d, c } = montantCv(l.debit, l.credit, l.taux_cdf);
    const s = ensure(axe);
    if (isCompteFondsRecus(numero)) {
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
