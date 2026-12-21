/**
 * Source unique des soldes d’états DINAC.
 * Même exercice, mêmes dates, même projet, montants natifs CDF | USD
 * (jamais de contrevaleur silencieuse).
 */

import { query } from "./db";
import { normalizeDevise, roundMoney, type DeviseCode } from "./currency";
import {
  idsProjetsRestriction,
  sqlLigneProjetAutorise,
} from "./droits-projets";

export type PeriodeEtats = {
  dateDebut?: string | null;
  dateFin?: string | null;
  exerciceId?: string | null;
  axeProjetId?: string | null;
  axeFondsId?: string | null;
  axeBailleurId?: string | null;
  /**
   * true : appliquer les dates même avec un exercice (défaut états).
   * false : tout l’exercice, comme l’ancienne Balance hors calendrier.
   */
  strictDates?: boolean;
};

export type MouvementNatifRow = {
  numero: string;
  libelle: string;
  classe: number;
  devise: DeviseCode;
  total_debit: number;
  total_credit: number;
};

export type MouvementNatifCompte = {
  numero: string;
  libelle: string;
  classe: number;
  debitCdf: number;
  creditCdf: number;
  debitUsd: number;
  creditUsd: number;
};

export type MontantBi = { cdf: number; usd: number };

export function emptyBi(): MontantBi {
  return { cdf: 0, usd: 0 };
}

export function addBi(a: MontantBi, b: MontantBi): MontantBi {
  return {
    cdf: roundMoney(a.cdf + b.cdf),
    usd: roundMoney(a.usd + b.usd),
  };
}

export function subBi(a: MontantBi, b: MontantBi): MontantBi {
  return {
    cdf: roundMoney(a.cdf - b.cdf),
    usd: roundMoney(a.usd - b.usd),
  };
}

export function absEcart(a: number, b: number) {
  return roundMoney(Math.abs(Number(a || 0) - Number(b || 0)));
}

export function procheZero(n: number) {
  return Math.abs(Number(n || 0)) < 0.005;
}

/** Dates + exercice + projet : politique unique des états. */
export function periodeEtats(opts: PeriodeEtats): Required<
  Pick<PeriodeEtats, "strictDates">
> &
  PeriodeEtats {
  return {
    dateDebut: opts.dateDebut || null,
    dateFin: opts.dateFin || null,
    exerciceId: opts.exerciceId || null,
    axeProjetId: opts.axeProjetId || null,
    axeFondsId: opts.axeFondsId || null,
    axeBailleurId: opts.axeBailleurId || null,
    strictDates: opts.strictDates !== false,
  };
}

function applyDatesFlag(opts: PeriodeEtats) {
  const p = periodeEtats(opts);
  return !p.exerciceId || p.strictDates === true;
}

/**
 * Mouvements natifs par compte × devise.
 * Filtre projet : uniquement les lignes de l’axe ; sans projet : toutes les lignes
 * (y compris celles sans axe — nécessaires pour le recoupement).
 */
export async function mouvementsNatifParCompte(
  opts: PeriodeEtats & { classes?: number[] }
): Promise<MouvementNatifRow[]> {
  const p = periodeEtats(opts);
  const applyDates = applyDatesFlag(p);
  const classes = opts.classes || null;
  const projetsAutorises = await idsProjetsRestriction();
  const res = await query<{
    numero: string;
    libelle: string;
    classe: number;
    devise: string;
    total_debit: string;
    total_credit: string;
  }>(
    `SELECT c.numero, c.libelle, c.classe,
            COALESCE(NULLIF(TRIM(l.devise), ''), COALESCE(NULLIF(TRIM(c.devise), ''), 'CDF'), 'CDF') AS devise,
            COALESCE(SUM(l.debit), 0)::text AS total_debit,
            COALESCE(SUM(l.credit), 0)::text AS total_credit
     FROM comptes c
     JOIN lignes_ecriture l ON l.compte_id = c.id
     JOIN ecritures e ON e.id = l.ecriture_id
     WHERE c.actif = TRUE
       AND ($1::int[] IS NULL OR c.classe = ANY($1::int[]))
       AND ($2::uuid IS NULL OR e.exercice_id = $2)
       AND (
         $3::boolean = FALSE
         OR (
           ($4::date IS NULL OR e.date_ecriture >= $4::date)
           AND ($5::date IS NULL OR e.date_ecriture <= $5::date)
         )
       )
       AND ($6::uuid IS NULL OR l.axe_projet_id = $6)
       AND ($7::uuid IS NULL OR l.axe_fonds_id = $7)
       AND ($8::uuid IS NULL OR l.axe_bailleur_id = $8)
       AND ${sqlLigneProjetAutorise("l", 9)}
     GROUP BY c.id, c.numero, c.libelle, c.classe,
              COALESCE(NULLIF(TRIM(l.devise), ''), COALESCE(NULLIF(TRIM(c.devise), ''), 'CDF'), 'CDF')
     HAVING COALESCE(SUM(l.debit), 0) <> 0 OR COALESCE(SUM(l.credit), 0) <> 0
     ORDER BY c.classe, c.numero`,
    [
      classes,
      p.exerciceId,
      applyDates,
      p.dateDebut,
      p.dateFin,
      p.axeProjetId,
      p.axeFondsId,
      p.axeBailleurId,
      projetsAutorises,
    ]
  );
  return res.rows.map((r) => ({
    numero: r.numero,
    libelle: r.libelle,
    classe: Number(r.classe),
    devise: normalizeDevise(r.devise),
    total_debit: roundMoney(Number(r.total_debit)),
    total_credit: roundMoney(Number(r.total_credit)),
  }));
}

export function pivoterMouvementsNatif(
  rows: MouvementNatifRow[]
): MouvementNatifCompte[] {
  const map = new Map<string, MouvementNatifCompte>();
  for (const r of rows) {
    let u = map.get(r.numero);
    if (!u) {
      u = {
        numero: r.numero,
        libelle: r.libelle,
        classe: r.classe,
        debitCdf: 0,
        creditCdf: 0,
        debitUsd: 0,
        creditUsd: 0,
      };
      map.set(r.numero, u);
    }
    if (r.devise === "USD") {
      u.debitUsd = roundMoney(u.debitUsd + r.total_debit);
      u.creditUsd = roundMoney(u.creditUsd + r.total_credit);
    } else {
      u.debitCdf = roundMoney(u.debitCdf + r.total_debit);
      u.creditCdf = roundMoney(u.creditCdf + r.total_credit);
    }
  }
  return [...map.values()].sort((a, b) =>
    a.numero.localeCompare(b.numero, "fr")
  );
}

export async function mouvementsNatifPivot(
  opts: PeriodeEtats & { classes?: number[] }
) {
  return pivoterMouvementsNatif(await mouvementsNatifParCompte(opts));
}

/** Solde trésorerie natif (débit − crédit) avant une date, par compte × devise. */
export async function soldesTresoNatifAvant(opts: {
  avant: string | null;
  exerciceId?: string | null;
  axeProjetId?: string | null;
  axeFondsId?: string | null;
  axeBailleurId?: string | null;
}) {
  const projetsAutorises = await idsProjetsRestriction();
  return query<{
    numero: string;
    libelle: string;
    devise: string;
    solde: string;
  }>(
    `SELECT c.numero, c.libelle,
            COALESCE(NULLIF(TRIM(l.devise), ''), COALESCE(NULLIF(TRIM(c.devise), ''), 'CDF'), 'CDF') AS devise,
            COALESCE(SUM(l.debit - l.credit), 0)::text AS solde
     FROM comptes c
     LEFT JOIN (
       SELECT l.compte_id, l.debit, l.credit, l.devise, l.axe_projet_id
       FROM lignes_ecriture l
       INNER JOIN ecritures e ON e.id = l.ecriture_id
       WHERE ($1::date IS NULL OR e.date_ecriture < $1::date)
         AND ($2::uuid IS NULL OR e.exercice_id = $2)
         AND ($3::uuid IS NULL OR l.axe_projet_id = $3)
         AND ($4::uuid IS NULL OR l.axe_fonds_id = $4)
         AND ($5::uuid IS NULL OR l.axe_bailleur_id = $5)
         AND ${sqlLigneProjetAutorise("l", 6)}
     ) l ON l.compte_id = c.id
     WHERE c.actif = TRUE AND c.classe = 5
     GROUP BY c.id, c.numero, c.libelle,
              COALESCE(NULLIF(TRIM(l.devise), ''), COALESCE(NULLIF(TRIM(c.devise), ''), 'CDF'), 'CDF')
     ORDER BY c.numero`,
    [
      opts.avant || null,
      opts.exerciceId || null,
      opts.axeProjetId || null,
      opts.axeFondsId || null,
      opts.axeBailleurId || null,
      projetsAutorises,
    ]
  );
}

export type LigneSansAxe = {
  date: string;
  journal: string;
  piece: string;
  libelle: string;
  numero: string;
  debit: number;
  credit: number;
  devise: DeviseCode;
};

export async function listerLignesSansAxe(
  opts: PeriodeEtats
): Promise<LigneSansAxe[]> {
  const p = periodeEtats(opts);
  const applyDates = applyDatesFlag(p);
  const projetsAutorises = await idsProjetsRestriction();
  if (projetsAutorises != null) return [];
  const res = await query<{
    date_ecriture: string;
    journal: string;
    piece: string | null;
    libelle: string;
    numero: string;
    debit: string;
    credit: string;
    devise: string;
  }>(
    `SELECT e.date_ecriture::text, j.code AS journal, e.piece, e.libelle,
            c.numero, l.debit::text, l.credit::text,
            COALESCE(NULLIF(TRIM(l.devise), ''), COALESCE(NULLIF(TRIM(c.devise), ''), 'CDF'), 'CDF') AS devise
     FROM lignes_ecriture l
     JOIN ecritures e ON e.id = l.ecriture_id
     JOIN journaux j ON j.id = e.journal_id
     JOIN comptes c ON c.id = l.compte_id
     WHERE l.axe_projet_id IS NULL
       AND ($1::uuid IS NULL OR e.exercice_id = $1)
       AND (
         $2::boolean = FALSE
         OR (
           ($3::date IS NULL OR e.date_ecriture >= $3::date)
           AND ($4::date IS NULL OR e.date_ecriture <= $4::date)
         )
       )
     ORDER BY e.date_ecriture, e.numero, c.numero`,
    [p.exerciceId, applyDates, p.dateDebut, p.dateFin]
  );
  return res.rows.map((r) => ({
    date: r.date_ecriture,
    journal: r.journal,
    piece: r.piece || "",
    libelle: r.libelle,
    numero: r.numero,
    debit: roundMoney(Number(r.debit)),
    credit: roundMoney(Number(r.credit)),
    devise: normalizeDevise(r.devise),
  }));
}

export type LigneHorsPlan = {
  date: string;
  journal: string;
  piece: string;
  libelle: string;
  compteId: string;
  debit: number;
  credit: number;
};

export type CompteHorsBilan = {
  numero: string;
  libelle: string;
  classe: number;
  typeCompte: string;
};

/** Comptes mouvementés dont le solde ne peut pas arriver au bilan (hors classes 1–7). */
export async function listerComptesHorsBilan(
  opts: PeriodeEtats
): Promise<CompteHorsBilan[]> {
  const p = periodeEtats(opts);
  const applyDates = applyDatesFlag(p);
  const projetsAutorises = await idsProjetsRestriction();
  const res = await query<{
    numero: string;
    libelle: string;
    classe: number;
    type_compte: string;
  }>(
    `SELECT DISTINCT c.numero, c.libelle, c.classe, c.type_compte
     FROM lignes_ecriture l
     JOIN ecritures e ON e.id = l.ecriture_id
     JOIN comptes c ON c.id = l.compte_id
     WHERE (
         c.type_compte = 'hors_bilan'
         OR c.classe IS NULL
         OR c.classe < 1
         OR c.classe > 7
       )
       AND ($1::uuid IS NULL OR e.exercice_id = $1)
       AND (
         $2::boolean = FALSE
         OR (
           ($3::date IS NULL OR e.date_ecriture >= $3::date)
           AND ($4::date IS NULL OR e.date_ecriture <= $4::date)
         )
       )
       AND ${sqlLigneProjetAutorise("l", 5)}
     ORDER BY c.numero`,
    [p.exerciceId, applyDates, p.dateDebut, p.dateFin, projetsAutorises]
  );
  return res.rows.map((r) => ({
    numero: r.numero,
    libelle: r.libelle,
    classe: Number(r.classe || 0),
    typeCompte: r.type_compte,
  }));
}

/** Lignes dont le compte n’existe plus dans le plan (ne devrait jamais arriver). */
export async function listerLignesHorsPlan(
  opts: PeriodeEtats
): Promise<LigneHorsPlan[]> {
  const p = periodeEtats(opts);
  const applyDates = applyDatesFlag(p);
  const projetsAutorises = await idsProjetsRestriction();
  const res = await query<{
    date_ecriture: string;
    journal: string;
    piece: string | null;
    libelle: string;
    compte_id: string;
    debit: string;
    credit: string;
  }>(
    `SELECT e.date_ecriture::text, j.code AS journal, e.piece, e.libelle,
            l.compte_id::text, l.debit::text, l.credit::text
     FROM lignes_ecriture l
     JOIN ecritures e ON e.id = l.ecriture_id
     JOIN journaux j ON j.id = e.journal_id
     LEFT JOIN comptes c ON c.id = l.compte_id
     WHERE c.id IS NULL
       AND ($1::uuid IS NULL OR e.exercice_id = $1)
       AND (
         $2::boolean = FALSE
         OR (
           ($3::date IS NULL OR e.date_ecriture >= $3::date)
           AND ($4::date IS NULL OR e.date_ecriture <= $4::date)
         )
       )
       AND ${sqlLigneProjetAutorise("l", 5)}
     ORDER BY e.date_ecriture, e.numero`,
    [p.exerciceId, applyDates, p.dateDebut, p.dateFin, projetsAutorises]
  );
  return res.rows.map((r) => ({
    date: r.date_ecriture,
    journal: r.journal,
    piece: r.piece || "",
    libelle: r.libelle,
    compteId: r.compte_id,
    debit: roundMoney(Number(r.debit)),
    credit: roundMoney(Number(r.credit)),
  }));
}
