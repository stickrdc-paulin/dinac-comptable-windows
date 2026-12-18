import { query } from "./db";
import {
  isChargeFonctionnementEmploi,
  isPrefixeRessourceEmploisRessources,
  natureRessourceApp21,
} from "./sycebnl-projet";
import {
  calculerRetraitementsApp21,
  hausseDettesCrediteures,
  prefixeEngagementPourBudget,
  type RetraitementLigne,
} from "./sycebnl-retraitements";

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
  code?: string;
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
 * Tableau emplois–ressources — App. 21 (guide SYCEBNL) à 100 %.
 * Ressources = mvt crédit 161/162/462 (+ 163/463, 164/464, 707, 77) ;
 * Emplois = cl.2 + cl.6 avec retraitements notes (2)–(8) (base caisse) ;
 * blocs FU–GZ (trésorerie début / fin).
 */
export async function getEmploisRessources(opts: PeriodeOpts) {
  const [res, retraitements, treso] = await Promise.all([
    mouvementsParCompte({
      ...opts,
      classes: [1, 2, 4, 5, 6, 7],
    }),
    calculerRetraitementsApp21(opts),
    getRecoTresorerie(opts),
  ]);
  const lignesEmplois: LigneMontant[] = [];
  const lignesRessources: LigneMontant[] = [];
  const lignesExclues: LigneMontant[] = [];

  let brutImmo = 0;
  let brutAchats = 0;
  let brutTransports = 0;
  let brutServices = 0;
  let brutImpots = 0;
  let brutAutres = 0;
  let brutPersonnel = 0;
  let brutFinancier = 0;

  for (const r of res.rows) {
    const d = Number(r.total_debit);
    const c = Number(r.total_credit);
    const num = String(r.numero || "");

    if (isPrefixeRessourceEmploisRessources(num) || /^(701|751)/.test(num)) {
      const m = roundMoney(c - d);
      if (!m) continue;
      if (/^702/.test(num)) continue;
      lignesRessources.push({
        numero: r.numero,
        libelle: r.libelle,
        montant: m,
        nature: natureRessourceApp21(num),
        code: /^(161|162|462)/.test(num)
          ? "FA/FB"
          : /^(163|463)/.test(num)
            ? "FC"
            : "FD",
      });
      continue;
    }

    if (r.classe === 2) {
      // Note (3) : ignorer 276 intérêts courus
      if (/^276/.test(num)) {
        const m = roundMoney(d - c);
        if (m) {
          lignesExclues.push({
            numero: r.numero,
            libelle: `${r.libelle} (exclu note 3 — intérêts courus)`,
            montant: m,
            nature: "exclu",
            code: "FL",
          });
        }
        continue;
      }
      const m = roundMoney(d - c);
      if (!m) continue;
      brutImmo = roundMoney(brutImmo + m);
      lignesEmplois.push({
        numero: r.numero,
        libelle: r.libelle,
        montant: m,
        nature: "acquisition immobilisation",
        code: /^21/.test(num)
          ? "FE"
          : /^22/.test(num)
            ? "FF"
            : /^23/.test(num)
              ? "FG/FH"
              : /^24/.test(num)
                ? "FI/FJ"
                : /^25/.test(num)
                  ? "FK"
                  : /^2[67]/.test(num)
                    ? "FL"
                    : "immo",
      });
      continue;
    }

    if (r.classe === 6 && isChargeFonctionnementEmploi(num)) {
      // Note (4) : exclure 603 variation de stocks
      if (/^603/.test(num)) {
        const m = roundMoney(d - c);
        if (m) {
          lignesExclues.push({
            numero: r.numero,
            libelle: `${r.libelle} (exclu note 4 — variation stocks)`,
            montant: m,
            nature: "exclu",
            code: "FM",
          });
        }
        continue;
      }
      // Notes (6)(8) : exclure 49 dépréciations CT
      if (/^49/.test(num)) {
        const m = roundMoney(d - c);
        if (m) {
          lignesExclues.push({
            numero: r.numero,
            libelle: `${r.libelle} (exclu notes 6/8 — provisions CT)`,
            montant: m,
            nature: "exclu",
            code: "FQ",
          });
        }
        continue;
      }
      const m = roundMoney(d - c);
      if (!m) continue;
      const code = /^60/.test(num)
        ? "FM"
        : /^61/.test(num)
          ? "FN"
          : /^6[23]/.test(num)
            ? "FO"
            : /^64/.test(num)
              ? "FP"
              : /^65/.test(num)
                ? "FQ"
                : /^66/.test(num)
                  ? "FR"
                  : /^67/.test(num)
                    ? "FS"
                    : "charge";
      if (code === "FM") brutAchats = roundMoney(brutAchats + m);
      else if (code === "FN") brutTransports = roundMoney(brutTransports + m);
      else if (code === "FO") brutServices = roundMoney(brutServices + m);
      else if (code === "FP") brutImpots = roundMoney(brutImpots + m);
      else if (code === "FQ") brutAutres = roundMoney(brutAutres + m);
      else if (code === "FR") brutPersonnel = roundMoney(brutPersonnel + m);
      else if (code === "FS") brutFinancier = roundMoney(brutFinancier + m);
      lignesEmplois.push({
        numero: r.numero,
        libelle: r.libelle,
        montant: m,
        nature: "charge de fonctionnement",
        code,
      });
    }
  }

  // Appliquer retraitements caisse notes (2)–(8) : soustraire hausses de dettes.
  const acqNettes = roundMoney(
    Math.max(0, brutImmo - retraitements.ajustementImmo)
  );
  const achatsNets = roundMoney(
    Math.max(0, brutAchats - retraitements.ajustementAchats)
  );
  const impotsNets = roundMoney(
    Math.max(0, brutImpots - retraitements.ajustementImpots)
  );
  const autresNets = roundMoney(
    Math.max(0, brutAutres - retraitements.ajustementAutresCharges)
  );
  const personnelNets = roundMoney(
    Math.max(0, brutPersonnel - retraitements.ajustementPersonnel)
  );
  const financierNets = roundMoney(
    Math.max(0, brutFinancier - retraitements.ajustementFinancier)
  );

  // Recaler montants affichés par famille (prorata) après retraitements caisse.
  const scaleBy = (
    match: (l: LigneMontant) => boolean,
    brut: number,
    net: number,
    nature: string
  ) => {
    if (!brut || Math.abs(brut - net) < 0.005) return;
    const ratio = net / brut;
    for (const l of lignesEmplois) {
      if (!match(l)) continue;
      l.montant = roundMoney(l.montant * ratio);
      l.nature = nature;
    }
  };
  scaleBy(
    (l) => !!l.nature?.startsWith("acquisition"),
    brutImmo,
    acqNettes,
    "acquisition immobilisation (caisse, notes 2–3)"
  );
  scaleBy(
    (l) => l.code === "FM",
    brutAchats,
    achatsNets,
    "charge de fonctionnement (caisse, note 4)"
  );
  scaleBy(
    (l) => l.code === "FP",
    brutImpots,
    impotsNets,
    "charge de fonctionnement (caisse, note 5)"
  );
  scaleBy(
    (l) => l.code === "FQ",
    brutAutres,
    autresNets,
    "charge de fonctionnement (caisse, note 6)"
  );
  scaleBy(
    (l) => l.code === "FR",
    brutPersonnel,
    personnelNets,
    "charge de fonctionnement (caisse, note 7)"
  );
  scaleBy(
    (l) => l.code === "FS",
    brutFinancier,
    financierNets,
    "charge de fonctionnement (caisse, note 8)"
  );

  const depenses = roundMoney(
    achatsNets +
      brutTransports +
      brutServices +
      impotsNets +
      autresNets +
      personnelNets +
      financierNets
  );
  const acquisitions = acqNettes;
  const emplois = roundMoney(depenses + acquisitions);
  const ressources = roundMoney(
    lignesRessources.reduce((s, l) => s + l.montant, 0)
  );
  const fondsBailleurs = roundMoney(
    lignesRessources
      .filter((l) => (l.code || "").startsWith("FA") || l.code === "FA/FB")
      .reduce((s, l) => s + l.montant, 0)
  );
  const autresFinancements = roundMoney(
    lignesRessources
      .filter((l) => l.code === "FC" || l.code === "FD")
      .reduce((s, l) => s + l.montant, 0)
  );

  const excedentDeficit = roundMoney(ressources - emplois);
  const fondsDisponibleDebut = treso.totalOuverture;
  const fondsDisponibleFin = treso.totalCloture;
  const montantNetEncaisse = roundMoney(
    excedentDeficit + fondsDisponibleDebut
  );

  return {
    titre: "Tableau emplois–ressources",
    norme:
      "OHADA SYCEBNL — App. 21 complet (ressources 161/162/462… ; emplois cl.2+cl.6 + notes 2–8 ; FU–GZ)",
    emplois,
    ressources,
    solde: excedentDeficit,
    depenses,
    acquisitions,
    fondsBailleurs,
    autresFinancements,
    lignesEmplois,
    lignesRessources,
    lignesExclues,
    retraitements: retraitements.lignes as RetraitementLigne[],
    // Blocs App. 21
    totalRessources: ressources, // I
    totalEmplois: emplois, // II
    excedentDeficit, // III = I−II (GV)
    fondsDisponibleDebut, // IV (GW) — trésorerie cl.5
    montantNetEncaisse, // V = III+IV (GX)
    fondsDisponibleFin, // VI (GY)
    controleEquilibre: Math.abs(montantNetEncaisse - fondsDisponibleFin) < 0.005, // VII
    notes:
      "Retraitements notes (2)–(8) en base caisse (emploi − hausse dettes liées). 603/276/49 exclus. 702 hors ressources. Trésorerie début/fin = cl.5 (FU–FZ agrégés).",
  };
}

/**
 * Compte d’exploitation : charges hors amortissements / dépréciations,
 * ressources cl.7 (dont 702 quote-part) ; solde opérations cible = 0 (App. 8).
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
    norme:
      "OHADA SYCEBNL — hors amort./dépréc. ; neutralité via 462 → 702 (App. 8)",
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
  /** App. 22 (b) Budget de l’exercice */
  previsionnel: number;
  /** App. 22 (c) Décaissement */
  decaissement: number;
  /** App. 22 (d) Engagement (dettes / commandes) — 0 si non modélisé */
  engagement: number;
  /** App. 22 (4) Réalisation = décaissement + engagement */
  realisation: number;
  /** App. 22 (5) Crédit disponible = budget − réalisation */
  disponible: number;
  /** App. 22 Exécution % = réalisation / budget */
  tauxExecution: number | null;
  /** Alias rétrocompat UI */
  realise: number;
  ecart: number;
};

/**
 * Exécution budgétaire — App. 22 complet.
 * (b) budget · (c) décaissement · (d) engagement · (4)=c+d · (5)=b−4 · % =4/b
 * Engagement = solde créditeur fin des dettes liées (401/42/43/44/481…)
 *            + montant_engagement manuel éventuel.
 * Décaissement = réalisation brute − hausse des dettes liées (part payée).
 */
export async function getExecutionBudgetaire(opts: PeriodeOpts) {
  const exerciceId = opts.exerciceId || null;
  const lignesBudget = await query<{
    id: string;
    code: string;
    libelle: string;
    compte_prefixe: string;
    montant_previsionnel: string;
    montant_engagement: string | null;
    axe_projet_id: string | null;
  }>(
    `SELECT id, code, libelle, compte_prefixe, montant_previsionnel::text,
            COALESCE(montant_engagement, 0)::text AS montant_engagement,
            axe_projet_id
     FROM budget_lignes
     WHERE actif = TRUE
       AND ($1::uuid IS NULL OR exercice_id = $1)
       AND ($2::uuid IS NULL OR axe_projet_id IS NULL OR axe_projet_id = $2)
     ORDER BY code`,
    [exerciceId, opts.axeProjetId || null]
  );

  const mvt = await mouvementsParCompte({
    ...opts,
    classes: [1, 2, 4, 6, 7],
  });

  const brutPourPrefixe = (prefixe: string) => {
    const p = String(prefixe || "").trim();
    if (!p) return 0;
    let total = 0;
    for (const r of mvt.rows) {
      if (!r.numero.startsWith(p)) continue;
      const d = Number(r.total_debit);
      const c = Number(r.total_credit);
      if (isPrefixeRessourceEmploisRessources(r.numero) || /^7/.test(r.numero)) {
        total += c - d;
      } else {
        total += d - c;
      }
    }
    return roundMoney(total);
  };

  // Précharger hausses / soldes d’engagement par famille de préfixes dettes.
  const famillesEngagement = new Map<
    string,
    { cloture: number; hausse: number }
  >();
  const ensureFamille = async (key: string, prefixeLike: string[]) => {
    if (famillesEngagement.has(key)) return famillesEngagement.get(key)!;
    if (!prefixeLike.length) {
      const z = { cloture: 0, hausse: 0 };
      famillesEngagement.set(key, z);
      return z;
    }
    const h = await hausseDettesCrediteures({
      ...opts,
      prefixeLike,
      exclure: key === "481" ? /^4813/ : undefined,
    });
    const val = { cloture: h.cloture, hausse: h.hausse };
    famillesEngagement.set(key, val);
    return val;
  };

  const lignes: BudgetExecLigne[] = [];
  for (const b of lignesBudget.rows) {
    const previsionnel = roundMoney(Number(b.montant_previsionnel));
    const brut = brutPourPrefixe(b.compte_prefixe);
    const engPrefixes = prefixeEngagementPourBudget(b.compte_prefixe);
    const famKey = engPrefixes.join("|") || "none";
    const fam = await ensureFamille(famKey, engPrefixes);
    const manuel = roundMoney(Number(b.montant_engagement || 0));
    // Engagement (d) = dettes ouvertes fin de période + saisie manuelle (commandes).
    const engagement = roundMoney(Math.max(0, fam.cloture) + Math.max(0, manuel));
    // Décaissement (c) = part payée = brut − hausse dettes (min 0) ; ressources : brut cash.
    const isRessource =
      /^(161|162|163|164|462|463|464|701|702|707|75)/.test(
        String(b.compte_prefixe || "")
      );
    const decaissement = isRessource
      ? Math.max(0, brut)
      : roundMoney(Math.max(0, brut - fam.hausse));
    const realisation = roundMoney(decaissement + engagement);
    const disponible = roundMoney(previsionnel - realisation);
    const tauxExecution =
      previsionnel !== 0
        ? roundMoney((realisation / previsionnel) * 100)
        : realisation !== 0
          ? null
          : 0;
    lignes.push({
      id: b.id,
      code: b.code,
      libelle: b.libelle,
      compte_prefixe: b.compte_prefixe,
      previsionnel,
      decaissement,
      engagement,
      realisation,
      disponible,
      tauxExecution,
      realise: realisation,
      ecart: roundMoney(realisation - previsionnel),
    });
  }

  const totalPrevisionnel = roundMoney(
    lignes.reduce((s, l) => s + l.previsionnel, 0)
  );
  const totalDecaissement = roundMoney(
    lignes.reduce((s, l) => s + l.decaissement, 0)
  );
  const totalEngagement = roundMoney(
    lignes.reduce((s, l) => s + l.engagement, 0)
  );
  const totalRealise = roundMoney(lignes.reduce((s, l) => s + l.realisation, 0));
  const totalDisponible = roundMoney(
    lignes.reduce((s, l) => s + l.disponible, 0)
  );
  const totalEcart = roundMoney(totalRealise - totalPrevisionnel);
  const tauxGlobal =
    totalPrevisionnel !== 0
      ? roundMoney((totalRealise / totalPrevisionnel) * 100)
      : null;

  return {
    titre: "Tableau d’exécution budgétaire",
    norme:
      "OHADA SYCEBNL — App. 22 (1 budget · 2 décaissement · 3 engagement · 4=2+3 · 5=1−4 · %)",
    lignes,
    totalPrevisionnel,
    totalDecaissement,
    totalEngagement,
    totalRealise,
    totalDisponible,
    totalEcart,
    tauxGlobal,
    sansBudget: lignes.length === 0,
    notes:
      "Engagement = solde créditeur fin (401/42/43/44/481 selon préfixe) + montant_engagement manuel. Décaissement = brut − hausse dettes (emplois) ou encaissement (ressources).",
  };
}

export async function listAxesProjet() {
  return query<{ id: string; code: string; libelle: string }>(
    `SELECT id, code, libelle FROM axes_analytiques
     WHERE type_axe = 'projet' AND actif = TRUE
     ORDER BY code`
  );
}
