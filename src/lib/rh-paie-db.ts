/**
 * Persistance paie RDC : taux, bulletins figés, mois, ordre, livre, modèle.
 * Aucune écriture comptable n’est postée ici.
 */

import { query } from "./db";
import { normalizeDevise, roundMoney } from "./currency";
import { getTauxVenteUsd } from "./taux-change";
import { buildSmigFromParams, isSmigDefined, type RhSmig } from "./rh-smig";
import {
  ficheSousSmig,
  refusSmigControle,
  smigMensuelPourControle,
} from "./rh-paie-rdc";
import { isPeriodeRh } from "./rh";
import { soldeDisponible } from "./fonds-prealables";
import { getExerciceCourant } from "./exercice";
import { getSoldesFondsParProjets } from "./projet-fonds";
import { idsProjetsRestriction } from "./droits-projets";
import {
  libelleAffectationPersonnel,
  personnelVisible,
} from "./rh-personnel";
import {
  calculerBulletinRdc,
  controlerOrdrePaiement,
  motifsFondsPersonnel,
  modeleEcriturePaie,
  tauxDepuisParams,
  type RhBulletinFige,
  type RhTauxPaie,
} from "./rh-paie-rdc";

export type BulletinRow = {
  id: string;
  agent_id: string;
  periode: string;
  statut: string;
  jours_pointes: string;
  devise: string;
  brut: string;
  assiette: string;
  cnss_salarie: string;
  cnss_employeur: string;
  inpp: string;
  onem: string;
  irpp: string;
  acomptes: string;
  net_a_payer: string;
  snapshot: RhBulletinFige | Record<string, unknown>;
  paiement_id: string | null;
  agent_code: string;
  agent_nom: string;
  axe_projet_id: string | null;
  projet_libelle: string;
};

export type FondsPersonnel = {
  organisation: { usd: number; cdf: number };
  projets: {
    id: string;
    libelle: string;
    usd: number;
    cdf: number;
  }[];
  usd: number;
  cdf: number;
};

function finPeriode(periode: string) {
  const [y, m] = periode.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${periode}-${String(last).padStart(2, "0")}`;
}

async function loadParams() {
  const res = await query<{
    cle: string;
    valeur_num: string | null;
    devise: string;
    notes: string | null;
    modifie_le: string;
  }>(
    `SELECT cle, valeur_num::text, devise, notes, modifie_le::text
     FROM rh_parametres`
  );
  return res.rows;
}

export async function loadTauxPaie(): Promise<RhTauxPaie> {
  return tauxDepuisParams(await loadParams());
}

export async function loadSmigPaie(): Promise<RhSmig> {
  const rows = (await loadParams()).filter(
    (r) => r.cle === "smig_mois" || r.cle === "smig_jour"
  );
  return buildSmigFromParams(rows);
}

export async function periodeEstClose(periode: string): Promise<boolean> {
  const res = await query<{ statut: string }>(
    `SELECT statut FROM rh_periodes_paie WHERE periode = $1`,
    [periode]
  );
  return res.rows[0]?.statut === "close";
}

async function extrasAgent(agentId: string, periode: string) {
  const res = await query<{ type_element: string; montant: string }>(
    `SELECT type_element, montant::text
     FROM rh_paiements
     WHERE agent_id = $1 AND periode = $2 AND statut <> 'annule'`,
    [agentId, periode]
  );
  let primes = 0;
  let rappels = 0;
  let acomptes = 0;
  for (const r of res.rows) {
    const m = Number(r.montant || 0);
    if (r.type_element === "prime") primes += m;
    if (r.type_element === "rappel") rappels += m;
    if (r.type_element === "acompte") acomptes += m;
  }
  return { primes, rappels, acomptes };
}

async function agentFiche(agentId: string) {
  const res = await query<{
    id: string;
    code: string;
    nom: string;
    actif: boolean;
    salaire_base_jour: string | null;
    salaire_base_mois: string | null;
    indemnite_logement: string | null;
    indemnite_transport: string | null;
    jours_ouvrables_defaut: number;
    devise: string | null;
    bareme_id: string | null;
    axe_projet_id: string | null;
  }>(
    `SELECT id, code, nom, actif,
            salaire_base_jour::text, salaire_base_mois::text,
            indemnite_logement::text, indemnite_transport::text,
            COALESCE(jours_ouvrables_defaut, 26) AS jours_ouvrables_defaut,
            COALESCE(devise, 'CDF') AS devise, bareme_id,
            axe_projet_id::text AS axe_projet_id
     FROM rh_agents WHERE id = $1`,
    [agentId]
  );
  return res.rows[0] || null;
}

async function fichesVisibles<T extends { axe_projet_id?: string | null }>(
  rows: T[]
) {
  const ids = await idsProjetsRestriction();
  return rows.filter((r) => personnelVisible(ids, r.axe_projet_id));
}

export async function calculerPourAgent(opts: {
  agentId: string;
  periode: string;
  joursPointes?: number;
}): Promise<RhBulletinFige> {
  const agent = await agentFiche(opts.agentId);
  if (!agent) throw new Error("Personnel introuvable.");
  const [taux, smig, extras] = await Promise.all([
    loadTauxPaie(),
    loadSmigPaie(),
    extrasAgent(opts.agentId, opts.periode),
  ]);
  const dateIso = finPeriode(opts.periode);
  const tauxVente = await getTauxVenteUsd(dateIso);
  const jours =
    opts.joursPointes != null
      ? opts.joursPointes
      : Number(agent.jours_ouvrables_defaut || 26);
  return calculerBulletinRdc({
    agent: {
      salaire_base_jour: agent.salaire_base_jour
        ? Number(agent.salaire_base_jour)
        : null,
      salaire_base_mois: agent.salaire_base_mois
        ? Number(agent.salaire_base_mois)
        : null,
      indemnite_logement: Number(agent.indemnite_logement || 0),
      indemnite_transport: Number(agent.indemnite_transport || 0),
      jours_ouvrables_defaut: agent.jours_ouvrables_defaut,
      devise: agent.devise,
    },
    periode: opts.periode,
    joursPointes: jours,
    primes: extras.primes,
    rappels: extras.rappels,
    acomptes: extras.acomptes,
    taux,
    smig,
    tauxVenteUsd: tauxVente,
  });
}

function bulletinVals(calc: RhBulletinFige) {
  return [
    calc.joursPointes,
    calc.devise,
    calc.brut,
    calc.assietteSociale,
    calc.cnssSalarie,
    calc.cnssEmployeur,
    calc.inpp,
    calc.onem,
    calc.irpp,
    calc.acomptes,
    calc.netAPayer,
    JSON.stringify(calc),
  ];
}

export async function preparerMois(periode: string, userId: string) {
  if (!isPeriodeRh(periode)) throw new Error("Période AAAA-MM requise.");
  if (await periodeEstClose(periode)) {
    throw new Error(`Le mois de paie ${periode} est clôturé.`);
  }
  await query(
    `INSERT INTO rh_periodes_paie (periode, statut)
     VALUES ($1, 'ouverte')
     ON CONFLICT (periode) DO NOTHING`,
    [periode]
  );
  const agents = await query<{
    id: string;
    code: string;
    axe_projet_id: string | null;
  }>(
    `SELECT id, code, axe_projet_id::text AS axe_projet_id
     FROM rh_agents WHERE actif = TRUE ORDER BY code`
  );
  const visibles = await fichesVisibles(agents.rows);
  let prepares = 0;
  for (const a of visibles) {
    const exist = await query<{ id: string; statut: string }>(
      `SELECT id, statut FROM rh_bulletins WHERE agent_id = $1 AND periode = $2`,
      [a.id, periode]
    );
    if (exist.rows[0] && exist.rows[0].statut !== "prepare") continue;
    const calc = await calculerPourAgent({ agentId: a.id, periode });
    const vals = bulletinVals(calc);
    let bulletinId = exist.rows[0]?.id;
    if (bulletinId) {
      await query(
        `UPDATE rh_bulletins SET
           jours_pointes = $2, devise = $3, brut = $4, assiette = $5,
           cnss_salarie = $6, cnss_employeur = $7, inpp = $8, onem = $9,
           irpp = $10, acomptes = $11, net_a_payer = $12, snapshot = $13::jsonb,
           statut = 'prepare', modifie_le = NOW()
         WHERE id = $1 AND statut = 'prepare'`,
        [bulletinId, ...vals]
      );
    } else {
      const ins = await query<{ id: string }>(
        `INSERT INTO rh_bulletins (
           agent_id, periode, statut, jours_pointes, devise, brut, assiette,
           cnss_salarie, cnss_employeur, inpp, onem, irpp, acomptes, net_a_payer, snapshot
         ) VALUES ($1,$2,'prepare',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb)
         RETURNING id`,
        [a.id, periode, ...vals]
      );
      bulletinId = ins.rows[0].id;
    }
    const pay = await query<{ id: string; statut: string }>(
      `SELECT id, statut FROM rh_paiements
       WHERE agent_id = $1 AND periode = $2 AND type_element = 'salaire'
         AND statut <> 'annule'
       ORDER BY cree_le DESC LIMIT 1`,
      [a.id, periode]
    );
    let paiementId = pay.rows[0]?.id || null;
    if (!paiementId) {
      const created = await query<{ id: string }>(
        `INSERT INTO rh_paiements (
           agent_id, periode, type_element, libelle, montant, statut,
           jours_pointes, brut, cotisations, ipr, net_a_payer, bulletin_id, devise, cree_par,
           axe_projet_id
         ) VALUES ($1,$2,'salaire',$3,$4,'prepare',$5,$6,$7,$8,$4,$9,$10,$11,$12)
         RETURNING id`,
        [
          a.id,
          periode,
          `Salaire ${periode} — ${a.code}`,
          calc.netPaiementUsd ?? 0,
          calc.joursPointes,
          calc.brut,
          calc.cnssSalarie,
          calc.irpp,
          bulletinId,
          calc.devisePaiement,
          userId,
          a.axe_projet_id,
        ]
      );
      paiementId = created.rows[0].id;
    } else if (pay.rows[0].statut === "prepare") {
      await query(
        `UPDATE rh_paiements SET
           montant = $2, jours_pointes = $3, brut = $4, cotisations = $5,
           ipr = $6, net_a_payer = $2, bulletin_id = $7, devise = $8,
           axe_projet_id = $9, modifie_le = NOW()
         WHERE id = $1`,
        [
          paiementId,
          calc.netPaiementUsd ?? 0,
          calc.joursPointes,
          calc.brut,
          calc.cnssSalarie,
          calc.irpp,
          bulletinId,
          calc.devisePaiement,
          a.axe_projet_id,
        ]
      );
    }
    await query(`UPDATE rh_bulletins SET paiement_id = $2 WHERE id = $1`, [
      bulletinId,
      paiementId,
    ]);
    prepares += 1;
  }
  return { prepares };
}

export async function recalculerBulletinPrepare(agentId: string, periode: string) {
  if (await periodeEstClose(periode)) return;
  const exist = await query<{ id: string; statut: string; jours_pointes: string }>(
    `SELECT id, statut, jours_pointes::text FROM rh_bulletins
     WHERE agent_id = $1 AND periode = $2`,
    [agentId, periode]
  );
  if (!exist.rows[0] || exist.rows[0].statut !== "prepare") return;
  await majPointage({
    bulletinId: exist.rows[0].id,
    joursPointes: Number(exist.rows[0].jours_pointes),
  });
}

export async function majPointage(opts: {
  bulletinId: string;
  joursPointes: number;
}) {
  const cur = await query<{
    id: string;
    agent_id: string;
    periode: string;
    statut: string;
  }>(`SELECT id, agent_id, periode, statut FROM rh_bulletins WHERE id = $1`, [
    opts.bulletinId,
  ]);
  if (!cur.rows[0]) throw new Error("Bulletin introuvable.");
  if (cur.rows[0].statut !== "prepare") {
    throw new Error("Seul un bulletin préparé peut recevoir un pointage.");
  }
  if (await periodeEstClose(cur.rows[0].periode)) {
    throw new Error("Mois de paie clôturé.");
  }
  const calc = await calculerPourAgent({
    agentId: cur.rows[0].agent_id,
    periode: cur.rows[0].periode,
    joursPointes: opts.joursPointes,
  });
  await query(
    `UPDATE rh_bulletins SET
       jours_pointes = $2, devise = $3, brut = $4, assiette = $5,
       cnss_salarie = $6, cnss_employeur = $7, inpp = $8, onem = $9,
       irpp = $10, acomptes = $11, net_a_payer = $12, snapshot = $13::jsonb,
       modifie_le = NOW()
     WHERE id = $1`,
    [opts.bulletinId, ...bulletinVals(calc)]
  );
  await query(
    `UPDATE rh_paiements SET
       montant = $2, jours_pointes = $3, brut = $4, cotisations = $5,
       ipr = $6, net_a_payer = $2, devise = $7, modifie_le = NOW()
     WHERE bulletin_id = $1 AND statut = 'prepare'`,
    [
      opts.bulletinId,
      calc.netPaiementUsd ?? 0,
      calc.joursPointes,
      calc.brut,
      calc.cnssSalarie,
      calc.irpp,
      calc.devisePaiement,
    ]
  );
  return calc;
}

export async function validerBulletin(bulletinId: string) {
  const cur = await query<{
    id: string;
    agent_id: string;
    periode: string;
    statut: string;
    paiement_id: string | null;
    jours_pointes: string;
  }>(
    `SELECT id, agent_id, periode, statut, paiement_id, jours_pointes::text
     FROM rh_bulletins WHERE id = $1`,
    [bulletinId]
  );
  if (!cur.rows[0]) throw new Error("Bulletin introuvable.");
  if (cur.rows[0].statut !== "prepare") {
    throw new Error("Seul un bulletin préparé peut être validé.");
  }
  if (await periodeEstClose(cur.rows[0].periode)) {
    throw new Error("Mois de paie clôturé.");
  }
  const agent = await agentFiche(cur.rows[0].agent_id);
  if (!agent) throw new Error("Personnel introuvable.");
  const smig = await loadSmigPaie();
  const controleSmig = await controleFicheSmig(agent, smig, cur.rows[0].periode);
  if (controleSmig.refus) throw new Error(controleSmig.refus);
  if (controleSmig.sousSmig) {
    throw new Error(`Fiche ${agent.code} sous le SMIG : validation refusée.`);
  }
  const calc = await calculerPourAgent({
    agentId: cur.rows[0].agent_id,
    periode: cur.rows[0].periode,
    joursPointes: Number(cur.rows[0].jours_pointes),
  });
  if (!(calc.netAPayer > 0) && !(calc.brut > 0)) {
    throw new Error("Bulletin vide : rien à valider.");
  }
  if (calc.netPaiementUsd == null || calc.note.includes("taux de vente USD absent")) {
    throw new Error(calc.note);
  }
  await query(
    `UPDATE rh_bulletins SET
       jours_pointes = $2, devise = $3, brut = $4, assiette = $5,
       cnss_salarie = $6, cnss_employeur = $7, inpp = $8, onem = $9,
       irpp = $10, acomptes = $11, net_a_payer = $12, snapshot = $13::jsonb,
       statut = 'valide', valide_le = NOW(), modifie_le = NOW()
     WHERE id = $1`,
    [bulletinId, ...bulletinVals(calc)]
  );
  if (cur.rows[0].paiement_id) {
    await query(
      `UPDATE rh_paiements SET
         montant = $2, jours_pointes = $3, brut = $4, cotisations = $5,
         ipr = $6, net_a_payer = $2, statut = 'valide', devise = $7,
         axe_projet_id = $8, modifie_le = NOW()
       WHERE id = $1`,
      [
        cur.rows[0].paiement_id,
        calc.netPaiementUsd ?? 0,
        calc.joursPointes,
        calc.brut,
        calc.cnssSalarie,
        calc.irpp,
        calc.devisePaiement,
        agent.axe_projet_id,
      ]
    );
  }
  return calc;
}

export async function listerBulletins(
  periode: string,
  opts?: { tous?: boolean }
): Promise<BulletinRow[]> {
  const res = await query<BulletinRow>(
    `SELECT b.id, b.agent_id, b.periode, b.statut, b.jours_pointes::text, b.devise,
            b.brut::text, b.assiette::text, b.cnss_salarie::text, b.cnss_employeur::text,
            b.inpp::text, b.onem::text, b.irpp::text, b.acomptes::text, b.net_a_payer::text,
            b.snapshot, b.paiement_id,
            a.code AS agent_code, a.nom AS agent_nom,
            a.axe_projet_id::text AS axe_projet_id,
            COALESCE(x.code || ' — ' || x.libelle, '') AS projet_libelle
     FROM rh_bulletins b
     JOIN rh_agents a ON a.id = b.agent_id
     LEFT JOIN axes_analytiques x ON x.id = a.axe_projet_id
     WHERE ($1 = '' OR b.periode = $1)
     ORDER BY b.periode DESC, a.code`,
    [periode]
  );
  if (opts?.tous) return res.rows;
  return fichesVisibles(res.rows);
}

async function tresorerieOrganisationParDevise() {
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
       AND l.axe_projet_id IS NULL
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

export async function fondsSalaires(): Promise<FondsPersonnel> {
  const organisation = await tresorerieOrganisationParDevise();
  const exercice = await getExerciceCourant();
  const soldes = await getSoldesFondsParProjets(exercice?.id || null);
  const axes = await query<{ id: string; code: string; libelle: string }>(
    `SELECT id::text, code, libelle FROM axes_analytiques
     WHERE type_axe = 'projet' AND actif = TRUE
     ORDER BY code`
  );
  const ids = await idsProjetsRestriction();
  const projets = axes.rows
    .filter((a) => personnelVisible(ids, a.id))
    .map((a) => {
      const s = soldes[a.id];
      return {
        id: a.id,
        libelle: `${a.code} — ${a.libelle}`,
        usd: roundMoney(Number(s?.natif?.disponibleUsd || 0)),
        cdf: roundMoney(Number(s?.natif?.disponibleCdf || 0)),
      };
    });
  return {
    organisation: {
      usd: roundMoney(organisation.USD),
      cdf: roundMoney(organisation.CDF),
    },
    projets,
    usd: roundMoney(organisation.USD),
    cdf: roundMoney(organisation.CDF),
  };
}

async function controleFicheSmig(agent: {
  salaire_base_jour: string | null;
  salaire_base_mois: string | null;
  devise?: string | null;
}, smig: RhSmig, periode: string) {
  const devise = agent.devise === "USD" ? "USD" : "CDF";
  const tauxVente = await getTauxVenteUsd(finPeriode(periode));
  const refus = refusSmigControle({
    smigDefini: isSmigDefined(smig),
    deviseSmig: smig.devise === "USD" ? "USD" : "CDF",
    devisePaie: "CDF",
    tauxDirectionFcParUsd: tauxVente,
  });
  if (refus) return { refus, sousSmig: false };
  const plancher = smigMensuelPourControle(smig, "CDF", tauxVente);
  if (plancher == null) {
    return {
      refus: "SMIG non saisi. La validation et l’ordre sont bloqués.",
      sousSmig: false,
    };
  }
  const baseFiche =
    agent.salaire_base_mois != null && Number(agent.salaire_base_mois) > 0
      ? Number(agent.salaire_base_mois)
      : agent.salaire_base_jour != null
        ? Number(agent.salaire_base_jour) * 26
        : 0;
  const base =
    devise === "USD"
      ? tauxVente != null && tauxVente > 0
        ? baseFiche * tauxVente
        : 0
      : baseFiche;
  if (devise === "USD" && !(tauxVente != null && tauxVente > 0)) {
    return {
      refus: "Taux de vente USD manquant : la fiche en USD ne peut pas être comparée au SMIG en CDF.",
      sousSmig: false,
    };
  }
  return { refus: null, sousSmig: ficheSousSmig(base, plancher) };
}

export async function controlerEtablirOrdre(periode: string, userId: string) {
  if (!isPeriodeRh(periode)) throw new Error("Période AAAA-MM requise.");
  const smig = await loadSmigPaie();
  const agents = await fichesVisibles(
    (
      await query<{
        id: string;
        code: string;
        salaire_base_jour: string | null;
        salaire_base_mois: string | null;
        devise: string | null;
        axe_projet_id: string | null;
      }>(
        `SELECT id, code, salaire_base_jour::text, salaire_base_mois::text,
                COALESCE(devise, 'CDF') AS devise,
                axe_projet_id::text AS axe_projet_id
         FROM rh_agents WHERE actif = TRUE`
      )
    ).rows
  );
  const bulletins = await listerBulletins(periode);
  const paiements = await query<{
    id: string;
    agent_id: string;
    montant: string;
    statut: string;
    type_element: string;
    devise: string;
  }>(
    `SELECT id, agent_id, montant::text, statut, type_element, COALESCE(devise, 'USD') AS devise
     FROM rh_paiements
     WHERE periode = $1 AND type_element = 'salaire' AND statut <> 'annule'`,
    [periode]
  );
  const payByAgent = new Map(paiements.rows.map((p) => [p.agent_id, p]));
  const controlesSmig = await Promise.all(
    agents.map(async (a) => ({
      agent: a,
      controle: await controleFicheSmig(a, smig, periode),
    }))
  );
  const refusSmig = [
    ...new Set(
      controlesSmig
        .map((c) => c.controle.refus)
        .filter((m): m is string => Boolean(m))
    ),
  ];
  if (refusSmig.length) {
    return { ok: false, motifs: refusSmig, fonds: await fondsSalaires(), ordre: null };
  }
  const controle = controlerOrdrePaiement({
    agentsActifs: controlesSmig.map((c) => ({
      id: c.agent.id,
      code: c.agent.code,
      sousSmig: c.controle.sousSmig,
    })),
    bulletins: agents.map((a) => {
      const b = bulletins.find((x) => x.agent_id === a.id);
      const p = payByAgent.get(a.id);
      return {
        agentId: a.id,
        statut: b?.statut === "valide" || b?.statut === "paye" ? "valide" : b?.statut || "",
        netAPayer: Number(p?.montant || 0),
        montantPaiement: Number(p?.montant || 0),
      };
    }),
  });
  const fonds = await fondsSalaires();
  let totalUsd = 0;
  let totalCdf = 0;
  let orgUsd = 0;
  let orgCdf = 0;
  const parProjet = new Map<
    string,
    { libelle: string; usd: number; cdf: number }
  >();
  const lignes = bulletins
    .filter((b) => b.statut === "valide" || b.statut === "paye")
    .map((b) => {
      const paiement = payByAgent.get(b.agent_id);
      const devisePaiement = paiement?.devise === "CDF" ? "CDF" : "USD";
      const net = Number(paiement?.montant || 0);
      const snap = b.snapshot as { residuPaiementCdf?: number | null } | null;
      const residu =
        devisePaiement === "USD" ? Number(snap?.residuPaiementCdf || 0) : 0;
      if (devisePaiement === "USD") {
        totalUsd += net;
        totalCdf += residu;
      } else totalCdf += net;
      const projetId = String(b.axe_projet_id || "").trim();
      if (!projetId) {
        if (devisePaiement === "USD") {
          orgUsd += net;
          orgCdf += residu;
        } else orgCdf += net;
      } else {
        const cur = parProjet.get(projetId) || {
          libelle: libelleAffectationPersonnel(b.projet_libelle),
          usd: 0,
          cdf: 0,
        };
        if (devisePaiement === "USD") {
          cur.usd += net;
          cur.cdf += residu;
        } else cur.cdf += net;
        parProjet.set(projetId, cur);
      }
      return {
        bulletinId: b.id,
        paiementId: b.paiement_id,
        personnel: `${b.agent_code} — ${b.agent_nom}`,
        agent: `${b.agent_code} — ${b.agent_nom}`,
        affectation: libelleAffectationPersonnel(b.projet_libelle),
        axeProjetId: projetId || null,
        devise: devisePaiement,
        net,
      };
    });
  const motifsFonds = motifsFondsPersonnel({
    organisation: {
      totalUsd: orgUsd,
      totalCdf: orgCdf,
      fondsUsd: fonds.organisation.usd,
      fondsCdf: fonds.organisation.cdf,
    },
    projets: [...parProjet.entries()].map(([id, t]) => {
      const solde = fonds.projets.find((p) => p.id === id);
      return {
        libelle: t.libelle,
        totalUsd: t.usd,
        totalCdf: t.cdf,
        fondsUsd: solde?.usd || 0,
        fondsCdf: solde?.cdf || 0,
      };
    }),
  });
  const motifs = [...controle.motifs, ...motifsFonds];
  if (motifs.length) {
    return { ok: false, motifs, fonds, ordre: null };
  }
  const projetsUniques = [...parProjet.keys()];
  const projetOrdre =
    orgUsd === 0 && orgCdf === 0 && projetsUniques.length === 1
      ? projetsUniques[0]
      : null;
  const ins = await query(
    `INSERT INTO rh_ordres_paiement (periode, total_usd, total_cdf, statut, lignes, cree_par, axe_projet_id)
     VALUES ($1, $2, $3, 'envoye', $4::jsonb, $5, $6)
     RETURNING id, periode, total_usd::text, total_cdf::text, statut, lignes, cree_le::text`,
    [
      periode,
      roundMoney(totalUsd),
      roundMoney(totalCdf),
      JSON.stringify(lignes),
      userId,
      projetOrdre,
    ]
  );
  return { ok: true, motifs: [], fonds, ordre: ins.rows[0] };
}

export async function cloturerMoisPaie(periode: string, userId: string) {
  if (!isPeriodeRh(periode)) throw new Error("Période AAAA-MM requise.");
  const bulletins = await listerBulletins(periode, { tous: true });
  if (!bulletins.length) throw new Error("Aucun bulletin pour ce mois.");
  const ouverts = bulletins.filter(
    (b) => b.statut !== "paye" && b.statut !== "annule"
  );
  if (ouverts.length) {
    throw new Error(
      "Clôture du mois refusée : tous les bulletins doivent être payés et liés à une écriture."
    );
  }
  const nonLies = await query<{ n: string }>(
    `SELECT COUNT(*)::text AS n FROM rh_paiements
     WHERE periode = $1 AND type_element = 'salaire' AND statut = 'paye' AND ecriture_id IS NULL`,
    [periode]
  );
  if (Number(nonLies.rows[0]?.n || 0) > 0) {
    throw new Error("Clôture refusée : un salaire payé n’a pas d’écriture liée.");
  }
  await query(
    `INSERT INTO rh_periodes_paie (periode, statut, cloture_le, cloture_par)
     VALUES ($1, 'close', NOW(), $2)
     ON CONFLICT (periode) DO UPDATE SET
       statut = 'close', cloture_le = NOW(), cloture_par = EXCLUDED.cloture_par`,
    [periode, userId]
  );
  return { periode, statut: "close" };
}

export async function livrePaie(periode: string) {
  return listerBulletins(periode);
}

export async function cumulsAnnee(annee: string) {
  const res = await query<{
    agent_code: string;
    agent_nom: string;
    devise: string;
    brut: string;
    cnss_salarie: string;
    irpp: string;
    net_a_payer: string;
    charges: string;
    axe_projet_id: string | null;
    projet_libelle: string;
  }>(
    `SELECT a.code AS agent_code, a.nom AS agent_nom, b.devise,
            SUM(b.brut)::text AS brut,
            SUM(b.cnss_salarie)::text AS cnss_salarie,
            SUM(b.irpp)::text AS irpp,
            SUM(b.net_a_payer)::text AS net_a_payer,
            SUM(b.cnss_employeur + b.inpp + b.onem)::text AS charges,
            a.axe_projet_id::text AS axe_projet_id,
            COALESCE(x.code || ' — ' || x.libelle, '') AS projet_libelle
     FROM rh_bulletins b
     JOIN rh_agents a ON a.id = b.agent_id
     LEFT JOIN axes_analytiques x ON x.id = a.axe_projet_id
     WHERE b.periode LIKE $1 AND b.statut IN ('valide', 'paye')
     GROUP BY a.code, a.nom, b.devise, a.axe_projet_id, x.code, x.libelle
     ORDER BY a.code, b.devise`,
    [`${annee}-%`]
  );
  return fichesVisibles(res.rows);
}

export async function historiqueBases(agentId?: string) {
  const res = await query<{
    id: string;
    agent_id: string;
    agent_code: string;
    agent_nom: string;
    salaire_base_jour: string | null;
    salaire_base_mois: string | null;
    indemnite_logement: string | null;
    indemnite_transport: string | null;
    devise: string | null;
    motif: string | null;
    cree_le: string;
    axe_projet_id: string | null;
    projet_libelle: string;
  }>(
    `SELECT h.id, h.agent_id, a.code AS agent_code, a.nom AS agent_nom,
            h.salaire_base_jour::text, h.salaire_base_mois::text,
            h.indemnite_logement::text, h.indemnite_transport::text,
            h.devise, h.motif, h.cree_le::text,
            a.axe_projet_id::text AS axe_projet_id,
            COALESCE(x.code || ' — ' || x.libelle, '') AS projet_libelle
     FROM rh_historique_bases h
     JOIN rh_agents a ON a.id = h.agent_id
     LEFT JOIN axes_analytiques x ON x.id = a.axe_projet_id
     WHERE ($1 = '' OR h.agent_id = $1::uuid)
     ORDER BY h.cree_le DESC
     LIMIT 200`,
    [agentId || ""]
  );
  return fichesVisibles(res.rows);
}

export async function enregistrerHistoriqueBase(opts: {
  agentId: string;
  userId: string;
  motif: string;
}) {
  const a = await agentFiche(opts.agentId);
  if (!a) return;
  await query(
    `INSERT INTO rh_historique_bases (
       agent_id, salaire_base_jour, salaire_base_mois,
       indemnite_logement, indemnite_transport, bareme_id, devise, motif, utilisateur_id
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      a.id,
      a.salaire_base_jour,
      a.salaire_base_mois,
      a.indemnite_logement,
      a.indemnite_transport,
      a.bareme_id,
      a.devise,
      opts.motif,
      opts.userId,
    ]
  );
}

export async function modeleEcritureMois(periode: string) {
  const bulletins = (await listerBulletins(periode)).filter(
    (b) => b.statut === "valide" || b.statut === "paye"
  );
  const parCle = new Map<
    string,
    {
      devise: string;
      affectation: string;
      axeProjetId: string | null;
      brut: number;
      cnssSalarie: number;
      irpp: number;
      net: number;
      cnssEmployeur: number;
      inpp: number;
      onem: number;
      acomptes: number;
    }
  >();
  for (const b of bulletins) {
    const devise = b.devise === "USD" ? "USD" : "CDF";
    const axeProjetId = String(b.axe_projet_id || "").trim() || null;
    const cle = `${axeProjetId || "organisation"}|${devise}`;
    const cur = parCle.get(cle) || {
      devise,
      affectation: libelleAffectationPersonnel(b.projet_libelle),
      axeProjetId,
      brut: 0,
      cnssSalarie: 0,
      irpp: 0,
      net: 0,
      cnssEmployeur: 0,
      inpp: 0,
      onem: 0,
      acomptes: 0,
    };
    cur.brut += Number(b.brut);
    cur.cnssSalarie += Number(b.cnss_salarie);
    cur.irpp += Number(b.irpp);
    cur.net += Number(b.net_a_payer);
    cur.cnssEmployeur += Number(b.cnss_employeur);
    cur.inpp += Number(b.inpp);
    cur.onem += Number(b.onem);
    cur.acomptes += Number(b.acomptes);
    parCle.set(cle, cur);
  }
  const modeles = [...parCle.values()].map((t) => ({
    devise: t.devise,
    affectation: t.affectation,
    axeProjetId: t.axeProjetId,
    lignes: modeleEcriturePaie({ ...t, devise: t.devise }),
  }));
  if (!modeles.length) {
    modeles.push({
      devise: "CDF",
      affectation: libelleAffectationPersonnel(""),
      axeProjetId: null,
      lignes: modeleEcriturePaie({
        brut: 0,
        cnssSalarie: 0,
        irpp: 0,
        net: 0,
        cnssEmployeur: 0,
        inpp: 0,
        onem: 0,
        acomptes: 0,
        devise: "CDF",
      }),
    });
  }
  return {
    periode,
    note: "Modèle de constatation en CDF, non posté. Le paiement proposé est en USD au taux de vente, plus le résidu CDF d’arrondi. Un paiement seulement en USD arrondi est refusé par le journal. La saisie du journal applique encore le taux direction, pas le taux de vente. La RH ne poste aucune écriture.",
    modeles,
  };
}

export async function sauverTauxPaie(
  body: Record<string, unknown>
): Promise<RhTauxPaie> {
  const pairs: [string, string, unknown][] = [
    ["cnss_salarie", "CNSS salarié", body.cnssSalarie ?? body.cnss_salarie],
    ["cnss_employeur", "CNSS employeur", body.cnssEmployeur ?? body.cnss_employeur],
    ["inpp", "INPP employeur", body.inpp],
    ["onem", "ONEM employeur", body.onem],
    [
      "assiette_hors_indemnites",
      "Assiette hors logement et transport",
      body.assietteHorsIndemnites ?? body.assiette_hors_indemnites,
    ],
    ["irpp_plafond_pct", "Plafond IRPP", body.irppPlafondPct ?? body.irpp_plafond_pct],
  ];
  for (const [cle, libelle, raw] of pairs) {
    if (raw === undefined) continue;
    let val: number;
    if (cle === "assiette_hors_indemnites") {
      val = raw === true || raw === 1 || raw === "1" ? 1 : 0;
    } else {
      val = Number(raw);
      if (!Number.isFinite(val) || val < 0) {
        throw new Error(`Taux ${libelle} invalide.`);
      }
      if (val > 1 && val <= 100) val = val / 100;
    }
    await query(
      `INSERT INTO rh_parametres (cle, libelle, valeur_num, devise, notes, modifie_le)
       VALUES ($1, $2, $3, 'CDF', $4, NOW())
       ON CONFLICT (cle) DO UPDATE SET
         valeur_num = EXCLUDED.valeur_num, modifie_le = NOW()`,
      [cle, libelle, val, libelle]
    );
  }
  return loadTauxPaie();
}
