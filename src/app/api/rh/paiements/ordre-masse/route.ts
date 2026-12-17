import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteRh } from "@/lib/roles";
import { calculerBulletin, isPeriodeRh } from "@/lib/rh";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { buildRhComptesFromParams } from "@/lib/rh-comptes";
import { isCompteTresorerieDisponible } from "@/lib/fonds-prealables";
import { roundMoney } from "@/lib/currency";
import {
  alerteSousSmig,
  estSousSmig,
  isSmigDefined,
  messageBlocageSousSmig,
} from "@/lib/rh-smig";
import { loadSmigFromDb } from "@/lib/rh-smig-upgrade";

type LigneMasse = {
  agentId: string;
  joursPointes?: number;
  variableExceptionnel?: number;
};

/**
 * Ordre de paiement salaires en masse → file « à payer » (statut validé)
 * visible côté finances pour comptabilisation OD/BQ.
 * Contrôle des fonds sur le compte trésorerie salaires (paramètre RH).
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteRh(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  await ensureSycebnlSchema();

  const body = await req.json().catch(() => null);
  const periode = String(body?.periode || "").trim();
  const lignesIn: LigneMasse[] = Array.isArray(body?.lignes)
    ? body.lignes.map((l: Record<string, unknown>) => ({
        agentId: String(l?.agentId || l?.agent_id || "").trim(),
        joursPointes:
          l?.joursPointes != null || l?.jours_pointes != null
            ? Number(l?.joursPointes ?? l?.jours_pointes)
            : undefined,
        variableExceptionnel:
          l?.variableExceptionnel != null || l?.variable_exceptionnel != null
            ? Number(l?.variableExceptionnel ?? l?.variable_exceptionnel)
            : undefined,
      }))
    : [];
  const agentIdsFallback: string[] = Array.isArray(body?.agentIds)
    ? body.agentIds.map((x: unknown) => String(x).trim()).filter(Boolean)
    : [];

  if (!isPeriodeRh(periode)) {
    return NextResponse.json(
      { erreur: "Période requise au format AAAA-MM." },
      { status: 400 }
    );
  }

  let lignes: LigneMasse[] = lignesIn.filter((l) => l.agentId);
  if (!lignes.length && agentIdsFallback.length) {
    lignes = agentIdsFallback.map((agentId) => ({ agentId }));
  }
  if (!lignes.length) {
    return NextResponse.json(
      { erreur: "Sélectionnez au moins un agent." },
      { status: 400 }
    );
  }

  const ids = [...new Set(lignes.map((l) => l.agentId))];
  const agents = await query<{
    id: string;
    code: string;
    nom: string;
    salaire_base_jour: string | null;
    salaire_base_mois: string | null;
    indemnite_logement: string | null;
    indemnite_transport: string | null;
    jours_ouvrables_defaut: number;
  }>(
    `SELECT id, code, nom,
            salaire_base_jour::text, salaire_base_mois::text,
            indemnite_logement::text, indemnite_transport::text,
            COALESCE(jours_ouvrables_defaut, 26) AS jours_ouvrables_defaut
     FROM rh_agents
     WHERE id = ANY($1::uuid[]) AND actif = TRUE`,
    [ids]
  );

  if (agents.rows.length !== ids.length) {
    return NextResponse.json(
      { erreur: "Un agent sélectionné est introuvable ou inactif." },
      { status: 404 }
    );
  }

  const byId = new Map(agents.rows.map((a) => [a.id, a]));
  const existants = await query<{ agent_id: string }>(
    `SELECT agent_id FROM rh_paiements
     WHERE periode = $1
       AND type_element = 'salaire'
       AND statut <> 'annule'
       AND agent_id = ANY($2::uuid[])`,
    [periode, ids]
  );
  const deja = new Set(existants.rows.map((r) => r.agent_id));

  const smig = await loadSmigFromDb();
  const sousSmigSelection: {
    agentId: string;
    code: string;
    motif: string;
  }[] = [];

  const prepares: {
    agentId: string;
    code: string;
    nom: string;
    joursPointes: number;
    variable: number;
    net: number;
    brut: number;
    cotisations: number;
    ipr: number;
    salaireBase: number;
  }[] = [];
  const ignores: { agentId: string; code: string; motif: string }[] = [];

  for (const ligne of lignes) {
    const a = byId.get(ligne.agentId);
    if (!a) continue;
    if (deja.has(a.id)) {
      ignores.push({
        agentId: a.id,
        code: a.code,
        motif: `Salaire déjà préparé / validé pour ${periode}`,
      });
      continue;
    }

    const baseJour =
      a.salaire_base_jour != null ? Number(a.salaire_base_jour) : null;
    const baseMois =
      a.salaire_base_mois != null ? Number(a.salaire_base_mois) : null;
    if (
      isSmigDefined(smig) &&
      estSousSmig({
        baseJour,
        baseMois,
        smig,
        exigerBase: true,
      })
    ) {
      const motif =
        alerteSousSmig({
          baseJour,
          baseMois,
          smig,
          exigerBase: true,
        }) || "Salaire de base inférieur au SMIG (plancher SMIG × 1)";
      sousSmigSelection.push({ agentId: a.id, code: a.code, motif });
      ignores.push({
        agentId: a.id,
        code: a.code,
        motif: `Sous SMIG — ${motif}`,
      });
      continue;
    }

    const joursDef = Number(a.jours_ouvrables_defaut) || 26;
    const jp =
      ligne.joursPointes != null &&
      Number.isFinite(ligne.joursPointes) &&
      ligne.joursPointes > 0
        ? Number(ligne.joursPointes)
        : joursDef;
    const variable =
      ligne.variableExceptionnel != null &&
      Number.isFinite(ligne.variableExceptionnel) &&
      ligne.variableExceptionnel > 0
        ? Number(ligne.variableExceptionnel)
        : 0;

    const bulletin = calculerBulletin({
      agent: {
        salaire_base_jour:
          a.salaire_base_jour != null ? Number(a.salaire_base_jour) : null,
        salaire_base_mois:
          a.salaire_base_mois != null ? Number(a.salaire_base_mois) : null,
        indemnite_logement:
          a.indemnite_logement != null ? Number(a.indemnite_logement) : 0,
        indemnite_transport:
          a.indemnite_transport != null ? Number(a.indemnite_transport) : 0,
        jours_ouvrables_defaut: joursDef,
      },
      periode,
      joursPointes: jp,
      primes: variable,
    });

    if (!(bulletin.netAPayer > 0)) {
      ignores.push({
        agentId: a.id,
        code: a.code,
        motif: "Net à payer nul — complétez la fiche (bases / indemnités).",
      });
      continue;
    }

    prepares.push({
      agentId: a.id,
      code: a.code,
      nom: a.nom,
      joursPointes: jp,
      variable,
      net: bulletin.netAPayer,
      brut: bulletin.brut,
      cotisations: bulletin.cnssSalarie,
      ipr: bulletin.ipr,
      salaireBase: bulletin.salairePeriode,
    });
  }

  // Si des agents sélectionnés sont sous SMIG : bloquer tout l’ordre (pas de paiement partiel sous plancher).
  if (sousSmigSelection.length) {
    return NextResponse.json(
      {
        erreur: messageBlocageSousSmig({
          smig,
          contexte: "paiement",
        }) +
          ` Agents concernés : ${sousSmigSelection
            .map((x) => `${x.code} (${x.motif})`)
            .join(" ; ")}. Corrigez les fiches (Paramètres RH → rehausser au SMIG) avant de renvoyer l’ordre.`,
        code: "SOUS_SMIG",
        sousSmig: sousSmigSelection,
        ignores,
      },
      { status: 400 }
    );
  }

  if (!prepares.length) {
    return NextResponse.json(
      {
        erreur:
          "Aucun salaire à envoyer — agents déjà couverts ou fiches incomplètes.",
        ignores,
      },
      { status: 400 }
    );
  }

  const totalNet = roundMoney(prepares.reduce((s, p) => s + p.net, 0));

  // Contrôle fonds trésorerie salaires
  const params = await query<{ cle: string; valeur_texte: string | null }>(
    `SELECT cle, valeur_texte FROM rh_parametres
     WHERE cle = 'compte_tresorerie_salaires'`
  );
  const comptesParams = buildRhComptesFromParams(params.rows);
  const tresoId = comptesParams.compteTresorerieSalairesId;

  if (!tresoId) {
    return NextResponse.json(
      {
        erreur:
          "Compte trésorerie salaires non configuré. Ouvrez Paramètres RH pour le définir avant l’ordre masse.",
        code: "COMPTE_TRESORERIE_REQUIS",
        totalNet,
      },
      { status: 400 }
    );
  }

  const exercice = await query<{ id: string }>(
    `SELECT id FROM exercices WHERE cloture = FALSE ORDER BY date_debut DESC LIMIT 1`
  );
  const exerciceId = exercice.rows[0]?.id || null;

  const soldeRes = await query<{
    id: string;
    numero: string;
    libelle: string;
    classe: number;
    sens_solde: string;
    solde: string;
  }>(
    `SELECT c.id, c.numero, c.libelle, c.classe,
            COALESCE(c.sens_solde, 'debiteur') AS sens_solde,
            (
              CASE
                WHEN LOWER(COALESCE(c.sens_solde, 'debiteur')) = 'crediteur'
                THEN COALESCE(SUM(CASE WHEN e.id IS NULL THEN 0 ELSE l.credit END), 0)
                   - COALESCE(SUM(CASE WHEN e.id IS NULL THEN 0 ELSE l.debit END), 0)
                ELSE COALESCE(SUM(CASE WHEN e.id IS NULL THEN 0 ELSE l.debit END), 0)
                   - COALESCE(SUM(CASE WHEN e.id IS NULL THEN 0 ELSE l.credit END), 0)
              END
            )::text AS solde
     FROM comptes c
     LEFT JOIN lignes_ecriture l ON l.compte_id = c.id
     LEFT JOIN ecritures e
       ON e.id = l.ecriture_id
      AND ($2::uuid IS NULL OR e.exercice_id = $2)
     WHERE c.id = $1 AND c.actif = TRUE
     GROUP BY c.id, c.numero, c.libelle, c.classe, c.sens_solde`,
    [tresoId, exerciceId]
  );

  if (!soldeRes.rows[0]) {
    return NextResponse.json(
      {
        erreur: "Compte trésorerie salaires introuvable ou inactif.",
        code: "COMPTE_TRESORERIE_INVALIDE",
        totalNet,
      },
      { status: 400 }
    );
  }

  const c = soldeRes.rows[0];
  if (
    !isCompteTresorerieDisponible({
      id: c.id,
      numero: c.numero,
      classe: Number(c.classe),
      sens_solde: c.sens_solde,
    })
  ) {
    return NextResponse.json(
      {
        erreur:
          "Le compte paramétré n’est pas une trésorerie (classe 5). Corrigez Paramètres RH.",
        code: "COMPTE_TRESORERIE_INVALIDE",
        totalNet,
      },
      { status: 400 }
    );
  }

  const solde = roundMoney(Number(c.solde || 0));
  if (!(solde + 0.009 >= totalNet)) {
    const manque = roundMoney(totalNet - solde);
    return NextResponse.json(
      {
        erreur: `Fonds insuffisants sur ${c.numero} — ${c.libelle} : disponible ${solde.toFixed(2)}, total net ${totalNet.toFixed(2)} (manque ${manque.toFixed(2)}). Ordre masse bloqué.`,
        code: "FONDS_INSUFFISANTS",
        fonds: {
          ok: false,
          solde,
          totalNet,
          manque,
          compte: { id: c.id, numero: c.numero, libelle: c.libelle },
        },
      },
      { status: 400 }
    );
  }

  const cree: { id: string; agentId: string; montant: number }[] = [];
  const libellePeriode = `Salaire ${periode}`;

  for (const p of prepares) {
    const notesParts = [
      "Ordre masse RH → finances",
      `jours=${p.joursPointes}`,
      p.variable > 0 ? `variable=${p.variable}` : null,
    ].filter(Boolean);

    const res = await query<{ id: string }>(
      `INSERT INTO rh_paiements (
         agent_id, periode, type_element, libelle, montant, statut,
         date_prevue, notes, jours_pointes, salaire_base_applique,
         brut, cotisations, ipr, net_a_payer, cree_par
       ) VALUES (
         $1, $2, 'salaire', $3, $4, 'valide',
         (DATE_TRUNC('month', ($2 || '-01')::date) + INTERVAL '1 month - 1 day')::date,
         $5, $6, $7, $8, $9, $10, $4, $11
       )
       RETURNING id`,
      [
        p.agentId,
        periode,
        libellePeriode,
        p.net,
        notesParts.join(" · "),
        p.joursPointes,
        p.salaireBase,
        p.brut,
        p.cotisations,
        p.ipr,
        user.id,
      ]
    );
    cree.push({ id: res.rows[0].id, agentId: p.agentId, montant: p.net });
  }

  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
     VALUES ($1, 'ordre_masse', 'rh_paiement', $2, $3::jsonb)`,
    [
      user.id,
      cree[0]?.id || null,
      JSON.stringify({
        periode,
        count: cree.length,
        totalNet,
        paiementIds: cree.map((x) => x.id),
        ignores,
        fonds: {
          solde,
          compte: { id: c.id, numero: c.numero, libelle: c.libelle },
        },
      }),
    ]
  );

  return NextResponse.json(
    {
      ok: true,
      periode,
      paiements: cree.length,
      totalNet,
      ignores,
      fonds: {
        ok: true,
        solde,
        totalNet,
        manque: 0,
        compte: { id: c.id, numero: c.numero, libelle: c.libelle },
      },
      message: `Ordre de paiement envoyé aux finances : ${cree.length} agent(s), total net ${totalNet.toFixed(2)}. Statut Validé — à comptabiliser.`,
    },
    { status: 201 }
  );
}
