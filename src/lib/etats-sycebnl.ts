import { query } from "./db";

export type PeriodeOpts = {
  dateDebut?: string | null;
  dateFin?: string | null;
  exerciceId?: string | null;
  axeProjetId?: string | null;
};

export type LigneMontant = {
  numero: string;
  libelle: string;
  montant: number;
  nature?: string;
};

function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

/** Amortissements / dépréciations (charges) — exclus du compte d’exploitation. */
export function isChargeAmortOuDeprec(numero: string, libelle?: string) {
  const n = String(numero || "");
  if (/^68/.test(n) || /^69/.test(n)) return true;
  const lab = String(libelle || "").toLowerCase();
  return (
    lab.includes("amortissement") ||
    lab.includes("dépréciation") ||
    lab.includes("depreciation") ||
    lab.includes("provision pour dépréciation")
  );
}

type MouvementRow = {
  numero: string;
  libelle: string;
  classe: number;
  total_debit: string;
  total_credit: string;
};

async function mouvementsParCompte(opts: PeriodeOpts & { classes?: number[] }) {
  const classes = opts.classes || null;
  return query<MouvementRow>(
    `SELECT c.numero, c.libelle, c.classe,
            COALESCE(SUM(ROUND(l.debit * COALESCE(NULLIF(l.taux_cdf, 0), 1), 2)), 0)::text AS total_debit,
            COALESCE(SUM(ROUND(l.credit * COALESCE(NULLIF(l.taux_cdf, 0), 1), 2)), 0)::text AS total_credit
     FROM comptes c
     JOIN lignes_ecriture l ON l.compte_id = c.id
     JOIN ecritures e ON e.id = l.ecriture_id
     WHERE c.actif = TRUE
       AND ($1::int[] IS NULL OR c.classe = ANY($1::int[]))
       AND ($2::date IS NULL OR e.date_ecriture >= $2::date)
       AND ($3::date IS NULL OR e.date_ecriture <= $3::date)
       AND ($4::uuid IS NULL OR e.exercice_id = $4)
       AND ($5::uuid IS NULL OR l.axe_projet_id = $5)
     GROUP BY c.id, c.numero, c.libelle, c.classe
     HAVING COALESCE(SUM(l.debit), 0) <> 0 OR COALESCE(SUM(l.credit), 0) <> 0
     ORDER BY c.classe, c.numero`,
    [
      classes,
      opts.dateDebut || null,
      opts.dateFin || null,
      opts.exerciceId || null,
      opts.axeProjetId || null,
    ]
  );
}

/**
 * Tableau emplois–ressources (SYCEBNL projet) :
 * ressources = cl. 7 (fonds bailleurs / autres) ;
 * emplois = cl. 6 (dépenses) + acquisitions d’immobilisations (cl. 2, débit net).
 */
export async function getEmploisRessources(opts: PeriodeOpts) {
  const res = await mouvementsParCompte({ ...opts, classes: [2, 6, 7] });
  const lignesEmplois: LigneMontant[] = [];
  const lignesRessources: LigneMontant[] = [];

  for (const r of res.rows) {
    const d = Number(r.total_debit);
    const c = Number(r.total_credit);
    if (r.classe === 6) {
      const m = roundMoney(d - c);
      if (!m) continue;
      lignesEmplois.push({
        numero: r.numero,
        libelle: r.libelle,
        montant: m,
        nature: "dépense",
      });
    } else if (r.classe === 2) {
      const m = roundMoney(d - c);
      if (!m) continue;
      lignesEmplois.push({
        numero: r.numero,
        libelle: r.libelle,
        montant: m,
        nature: "acquisition immobilisation",
      });
    } else if (r.classe === 7) {
      const m = roundMoney(c - d);
      if (!m) continue;
      const nature = /^70/.test(r.numero)
        ? "fonds bailleurs"
        : "autres financements";
      lignesRessources.push({
        numero: r.numero,
        libelle: r.libelle,
        montant: m,
        nature,
      });
    }
  }

  const emplois = roundMoney(
    lignesEmplois.reduce((s, l) => s + l.montant, 0)
  );
  const ressources = roundMoney(
    lignesRessources.reduce((s, l) => s + l.montant, 0)
  );
  const depenses = roundMoney(
    lignesEmplois
      .filter((l) => l.nature === "dépense")
      .reduce((s, l) => s + l.montant, 0)
  );
  const acquisitions = roundMoney(
    lignesEmplois
      .filter((l) => l.nature === "acquisition immobilisation")
      .reduce((s, l) => s + l.montant, 0)
  );
  const fondsBailleurs = roundMoney(
    lignesRessources
      .filter((l) => l.nature === "fonds bailleurs")
      .reduce((s, l) => s + l.montant, 0)
  );
  const autresFinancements = roundMoney(
    lignesRessources
      .filter((l) => l.nature === "autres financements")
      .reduce((s, l) => s + l.montant, 0)
  );

  return {
    titre: "Tableau emplois–ressources",
    norme: "OHADA SYCEBNL — projet / ONG",
    emplois,
    ressources,
    solde: roundMoney(ressources - emplois),
    depenses,
    acquisitions,
    fondsBailleurs,
    autresFinancements,
    lignesEmplois,
    lignesRessources,
  };
}

/**
 * Compte d’exploitation : charges hors amortissements / dépréciations,
 * ressources correspondantes ; solde des opérations attendu = 0.
 */
export async function getCompteExploitation(opts: PeriodeOpts) {
  const res = await mouvementsParCompte({ ...opts, classes: [6, 7] });
  const lignesCharges: LigneMontant[] = [];
  const lignesChargesExclues: LigneMontant[] = [];
  const lignesRessources: LigneMontant[] = [];

  for (const r of res.rows) {
    const d = Number(r.total_debit);
    const c = Number(r.total_credit);
    if (r.classe === 6) {
      const m = roundMoney(d - c);
      if (!m) continue;
      const row = { numero: r.numero, libelle: r.libelle, montant: m };
      if (isChargeAmortOuDeprec(r.numero, r.libelle)) {
        lignesChargesExclues.push(row);
      } else {
        lignesCharges.push(row);
      }
    } else if (r.classe === 7) {
      const m = roundMoney(c - d);
      if (!m) continue;
      lignesRessources.push({
        numero: r.numero,
        libelle: r.libelle,
        montant: m,
      });
    }
  }

  const totalCharges = roundMoney(
    lignesCharges.reduce((s, l) => s + l.montant, 0)
  );
  const totalRessources = roundMoney(
    lignesRessources.reduce((s, l) => s + l.montant, 0)
  );
  const soldeOperations = roundMoney(totalRessources - totalCharges);
  const equilibre = Math.abs(soldeOperations) < 0.005;

  return {
    titre: "Compte d’exploitation",
    norme: "OHADA SYCEBNL — hors amortissements et dépréciations",
    totalCharges,
    totalRessources,
    soldeOperations,
    equilibre,
    lignesCharges,
    lignesRessources,
    lignesChargesExclues,
    totalChargesExclues: roundMoney(
      lignesChargesExclues.reduce((s, l) => s + l.montant, 0)
    ),
  };
}

export type CompteTresoLigne = {
  numero: string;
  libelle: string;
  famille: "banque" | "caisse" | "mobile" | "autre";
  ouverture: number;
  debits: number;
  credits: number;
  cloture: number;
};

function familleTreso(numero: string): CompteTresoLigne["famille"] {
  if (/^52/.test(numero)) return "banque";
  if (/^53/.test(numero)) return "caisse";
  if (/^57/.test(numero)) return "mobile";
  return "autre";
}

/** Solde trésorerie (débit − crédit) avant une date. */
async function soldesTresoAvant(opts: {
  avant: string | null;
  exerciceId?: string | null;
  axeProjetId?: string | null;
}) {
  // INNER JOIN + filtres en WHERE : un LEFT JOIN avec date dans le ON
  // laissait SUM compter toutes les lignes (e NULL) → ouverture = solde total.
  return query<{
    numero: string;
    libelle: string;
    solde: string;
  }>(
    `SELECT c.numero, c.libelle,
            COALESCE(SUM(
              ROUND(l.debit * COALESCE(NULLIF(l.taux_cdf, 0), 1), 2) -
              ROUND(l.credit * COALESCE(NULLIF(l.taux_cdf, 0), 1), 2)
            ), 0)::text AS solde
     FROM comptes c
     LEFT JOIN (
       SELECT l.compte_id,
              l.debit, l.credit, l.taux_cdf, l.axe_projet_id
       FROM lignes_ecriture l
       INNER JOIN ecritures e ON e.id = l.ecriture_id
       WHERE ($1::date IS NULL OR e.date_ecriture < $1::date)
         AND ($2::uuid IS NULL OR e.exercice_id = $2)
         AND ($3::uuid IS NULL OR l.axe_projet_id = $3)
     ) l ON l.compte_id = c.id
     WHERE c.actif = TRUE AND c.classe = 5
     GROUP BY c.id, c.numero, c.libelle
     ORDER BY c.numero`,
    [opts.avant || null, opts.exerciceId || null, opts.axeProjetId || null]
  );
}

/**
 * Réconciliation de trésorerie : ouverture, mouvements, clôture ;
 * rapprochement banques / caisse / mobile money.
 */
export async function getRecoTresorerie(opts: PeriodeOpts) {
  const [ouvRes, mvtRes] = await Promise.all([
    soldesTresoAvant({
      avant: opts.dateDebut || null,
      exerciceId: opts.exerciceId,
      axeProjetId: opts.axeProjetId,
    }),
    mouvementsParCompte({ ...opts, classes: [5] }),
  ]);

  const ouvMap = new Map(
    ouvRes.rows.map((r) => [r.numero, Number(r.solde)])
  );
  const mvtMap = new Map(
    mvtRes.rows.map((r) => [
      r.numero,
      {
        libelle: r.libelle,
        debit: Number(r.total_debit),
        credit: Number(r.total_credit),
      },
    ])
  );

  const numeros = new Set([...ouvMap.keys(), ...mvtMap.keys()]);
  // Inclure tous les comptes cl.5 actifs même à zéro pour le rapprochement
  const comptes5 = await query<{ numero: string; libelle: string }>(
    `SELECT numero, libelle FROM comptes WHERE actif = TRUE AND classe = 5 ORDER BY numero`
  );
  for (const c of comptes5.rows) numeros.add(c.numero);
  const libByNum = new Map(comptes5.rows.map((c) => [c.numero, c.libelle]));

  const lignes: CompteTresoLigne[] = [];
  for (const numero of [...numeros].sort()) {
    const ouv = roundMoney(ouvMap.get(numero) || 0);
    const m = mvtMap.get(numero);
    const debits = roundMoney(m?.debit || 0);
    const credits = roundMoney(m?.credit || 0);
    const cloture = roundMoney(ouv + debits - credits);
    if (!ouv && !debits && !credits) continue;
    lignes.push({
      numero,
      libelle: m?.libelle || libByNum.get(numero) || numero,
      famille: familleTreso(numero),
      ouverture: ouv,
      debits,
      credits,
      cloture,
    });
  }

  const sum = (fn: (l: CompteTresoLigne) => number) =>
    roundMoney(lignes.reduce((s, l) => s + fn(l), 0));

  const parFamille = (fam: CompteTresoLigne["famille"]) => {
    const ls = lignes.filter((l) => l.famille === fam);
    return {
      ouverture: roundMoney(ls.reduce((s, l) => s + l.ouverture, 0)),
      debits: roundMoney(ls.reduce((s, l) => s + l.debits, 0)),
      credits: roundMoney(ls.reduce((s, l) => s + l.credits, 0)),
      cloture: roundMoney(ls.reduce((s, l) => s + l.cloture, 0)),
    };
  };

  const totalOuverture = sum((l) => l.ouverture);
  const totalDebits = sum((l) => l.debits);
  const totalCredits = sum((l) => l.credits);
  const totalCloture = sum((l) => l.cloture);
  const controle = roundMoney(totalOuverture + totalDebits - totalCredits);

  return {
    titre: "Tableau de réconciliation de trésorerie",
    norme: "OHADA SYCEBNL — disponibilités (classe 5)",
    lignes,
    totalOuverture,
    totalDebits,
    totalCredits,
    totalCloture,
    equilibreMouvements: Math.abs(controle - totalCloture) < 0.005,
    banques: parFamille("banque"),
    caisse: parFamille("caisse"),
    mobile: parFamille("mobile"),
    autre: parFamille("autre"),
  };
}

export type BudgetExecLigne = {
  id: string;
  code: string;
  libelle: string;
  compte_prefixe: string;
  previsionnel: number;
  realise: number;
  ecart: number;
  tauxExecution: number | null;
};

/**
 * Exécution budgétaire : prévisionnel (table budget_lignes) vs réalisé
 * (mouvements des comptes dont le numéro commence par compte_prefixe).
 */
export async function getExecutionBudgetaire(opts: PeriodeOpts) {
  const exerciceId = opts.exerciceId || null;
  const lignesBudget = await query<{
    id: string;
    code: string;
    libelle: string;
    compte_prefixe: string;
    montant_previsionnel: string;
    axe_projet_id: string | null;
  }>(
    `SELECT id, code, libelle, compte_prefixe, montant_previsionnel::text, axe_projet_id
     FROM budget_lignes
     WHERE actif = TRUE
       AND ($1::uuid IS NULL OR exercice_id = $1)
       AND ($2::uuid IS NULL OR axe_projet_id IS NULL OR axe_projet_id = $2)
     ORDER BY code`,
    [exerciceId, opts.axeProjetId || null]
  );

  const mvt = await mouvementsParCompte({
    ...opts,
    classes: [2, 6, 7],
  });

  const realisePourPrefixe = (prefixe: string) => {
    const p = String(prefixe || "").trim();
    if (!p) return 0;
    let total = 0;
    for (const r of mvt.rows) {
      if (!r.numero.startsWith(p)) continue;
      const d = Number(r.total_debit);
      const c = Number(r.total_credit);
      if (r.classe === 7) total += c - d;
      else total += d - c;
    }
    return roundMoney(total);
  };

  const lignes: BudgetExecLigne[] = lignesBudget.rows.map((b) => {
    const previsionnel = roundMoney(Number(b.montant_previsionnel));
    const realise = realisePourPrefixe(b.compte_prefixe);
    const ecart = roundMoney(realise - previsionnel);
    const tauxExecution =
      previsionnel !== 0
        ? roundMoney((realise / previsionnel) * 100)
        : realise !== 0
          ? null
          : 0;
    return {
      id: b.id,
      code: b.code,
      libelle: b.libelle,
      compte_prefixe: b.compte_prefixe,
      previsionnel,
      realise,
      ecart,
      tauxExecution,
    };
  });

  const totalPrevisionnel = roundMoney(
    lignes.reduce((s, l) => s + l.previsionnel, 0)
  );
  const totalRealise = roundMoney(lignes.reduce((s, l) => s + l.realise, 0));
  const totalEcart = roundMoney(totalRealise - totalPrevisionnel);
  const tauxGlobal =
    totalPrevisionnel !== 0
      ? roundMoney((totalRealise / totalPrevisionnel) * 100)
      : null;

  return {
    titre: "Tableau d’exécution budgétaire",
    norme: "OHADA SYCEBNL — budget prévisionnel vs réalisé",
    lignes,
    totalPrevisionnel,
    totalRealise,
    totalEcart,
    tauxGlobal,
    sansBudget: lignes.length === 0,
  };
}

export async function listAxesProjet() {
  return query<{ id: string; code: string; libelle: string }>(
    `SELECT id, code, libelle FROM axes_analytiques
     WHERE type_axe = 'projet' AND actif = TRUE
     ORDER BY code`
  );
}
