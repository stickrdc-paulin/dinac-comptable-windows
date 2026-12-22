import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteRh } from "@/lib/roles";
import { isRhAgentType } from "@/lib/rh";
import { query } from "@/lib/db";
import { assertProjetEcritureAutorise } from "@/lib/droits-projets";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { enregistrerHistoriqueBase } from "@/lib/rh-paie-db";
import {
  alerteSousSmig,
  buildSmigFromParams,
  isSmigDefined,
  salairesDepuisCoeff,
} from "@/lib/rh-smig";

const AGENT_RETURNING = `id, code, nom, type_agent, matricule, telephone, actif,
  fonction, departement, bareme_id,
  salaire_base_jour::text, salaire_base_mois::text,
  indemnite_logement::text, indemnite_transport::text,
  jours_ouvrables_defaut, COALESCE(devise, 'CDF') AS devise,
  axe_projet_id::text AS axe_projet_id`;

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureSycebnlSchema();
  const { id } = await ctx.params;
  const res = await query(
    `SELECT ${AGENT_RETURNING} FROM rh_agents WHERE id = $1`,
    [id]
  );
  if (!res.rows[0]) {
    return NextResponse.json({ erreur: "Personnel introuvable." }, { status: 404 });
  }
  return NextResponse.json({ agent: res.rows[0] });
}

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteRh(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  await ensureSycebnlSchema();
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const nom = body?.nom != null ? String(body.nom).trim() : null;
  const typeAgent =
    body?.typeAgent != null || body?.type_agent != null
      ? String(body?.typeAgent || body?.type_agent)
      : null;
  const matricule =
    body?.matricule !== undefined
      ? body.matricule
        ? String(body.matricule).trim()
        : null
      : undefined;
  const telephone =
    body?.telephone !== undefined
      ? body.telephone
        ? String(body.telephone).trim()
        : null
      : undefined;
  const fonction =
    body?.fonction !== undefined
      ? body.fonction
        ? String(body.fonction).trim()
        : null
      : undefined;
  const departement =
    body?.departement !== undefined
      ? body.departement
        ? String(body.departement).trim()
        : null
      : undefined;
  const salaireBaseJour =
    body?.salaireBaseJour !== undefined || body?.salaire_base_jour !== undefined
      ? Number(body?.salaireBaseJour ?? body?.salaire_base_jour)
      : undefined;
  const salaireBaseMois =
    body?.salaireBaseMois !== undefined || body?.salaire_base_mois !== undefined
      ? Number(body?.salaireBaseMois ?? body?.salaire_base_mois)
      : undefined;
  const indemniteLogement =
    body?.indemniteLogement !== undefined ||
    body?.indemnite_logement !== undefined
      ? Number(body?.indemniteLogement ?? body?.indemnite_logement)
      : undefined;
  const indemniteTransport =
    body?.indemniteTransport !== undefined ||
    body?.indemnite_transport !== undefined
      ? Number(body?.indemniteTransport ?? body?.indemnite_transport)
      : undefined;
  const joursOuvrables =
    body?.joursOuvrablesDefaut !== undefined ||
    body?.jours_ouvrables_defaut !== undefined
      ? Number(body?.joursOuvrablesDefaut ?? body?.jours_ouvrables_defaut)
      : undefined;
  const baremeId =
    body?.baremeId !== undefined || body?.bareme_id !== undefined
      ? body?.baremeId || body?.bareme_id
        ? String(body?.baremeId || body?.bareme_id)
        : null
      : undefined;
  const actif = typeof body?.actif === "boolean" ? body.actif : undefined;
  const devise =
    body?.devise != null
      ? String(body.devise).toUpperCase() === "USD"
        ? "USD"
        : "CDF"
      : undefined;
  const axeProjetId =
    body?.axeProjetId !== undefined || body?.axe_projet_id !== undefined
      ? String(body?.axeProjetId || body?.axe_projet_id || "").trim() || null
      : undefined;

  if (typeAgent != null && !isRhAgentType(typeAgent)) {
    return NextResponse.json({ erreur: "Fiche du personnel invalide." }, { status: 400 });
  }

  // Appliquer barème → coeff × SMIG (taux toujours modifiables ensuite).
  let applyJour: number | null | undefined = salaireBaseJour;
  let applyMois: number | null | undefined = salaireBaseMois;
  let alerteSmig: string | null = null;
  if (baremeId) {
    const b = await query<{
      coeff_smig: string | null;
      salaire_base_jour: string | null;
      salaire_base_mois: string | null;
    }>(
      `SELECT coeff_smig::text, salaire_base_jour::text, salaire_base_mois::text
       FROM rh_bareme WHERE id = $1 AND actif = TRUE`,
      [baremeId]
    );
    if (!b.rows[0]) {
      return NextResponse.json({ erreur: "Échelon barème introuvable." }, { status: 404 });
    }
    const params = await query<{
      cle: string;
      valeur_num: string | null;
      devise: string;
      notes: string | null;
      modifie_le: string;
    }>(
      `SELECT cle, valeur_num::text, devise, notes, modifie_le::text
       FROM rh_parametres WHERE cle IN ('smig_mois', 'smig_jour')`
    );
    const smig = buildSmigFromParams(params.rows);
    const coeff =
      b.rows[0].coeff_smig != null && Number(b.rows[0].coeff_smig) > 0
        ? Number(b.rows[0].coeff_smig)
        : null;
    if (coeff != null && isSmigDefined(smig)) {
      const calc = salairesDepuisCoeff(coeff, smig);
      if (applyJour === undefined) applyJour = calc.baseJour;
      if (applyMois === undefined) applyMois = calc.baseMois;
    } else {
      if (!isSmigDefined(smig)) {
        return NextResponse.json(
          {
            erreur:
              "SMIG non défini : enregistrez le SMIG avant d’appliquer un échelon du barème.",
          },
          { status: 400 }
        );
      }
      if (applyJour === undefined) {
        applyJour = b.rows[0].salaire_base_jour
          ? Number(b.rows[0].salaire_base_jour)
          : null;
      }
      if (applyMois === undefined) {
        applyMois = b.rows[0].salaire_base_mois
          ? Number(b.rows[0].salaire_base_mois)
          : null;
      }
    }
    const deviseFiche =
      devise ||
      (
        await query<{ devise: string }>(
          `SELECT COALESCE(devise, 'CDF') AS devise FROM rh_agents WHERE id = $1`,
          [id]
        )
      ).rows[0]?.devise ||
      "CDF";
    if ((deviseFiche === "USD" ? "USD" : "CDF") === (smig.devise === "USD" ? "USD" : "CDF")) {
      alerteSmig = alerteSousSmig({
        baseJour: applyJour ?? null,
        baseMois: applyMois ?? null,
        coeffSmig: coeff,
        smig,
      });
    }
  }

  if (axeProjetId) {
    const projet = await query<{ id: string }>(
      `SELECT id::text FROM axes_analytiques
       WHERE id = $1 AND type_axe = 'projet' AND actif = TRUE`,
      [axeProjetId]
    );
    if (!projet.rows[0]) {
      return NextResponse.json({ erreur: "Projet introuvable." }, { status: 400 });
    }
    try {
      await assertProjetEcritureAutorise(user.id, [axeProjetId]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Projet non autorisé pour ce compte.";
      return NextResponse.json({ erreur: msg }, { status: 403 });
    }
  }

  const res = await query(
    `UPDATE rh_agents
     SET nom = COALESCE($2, nom),
         type_agent = COALESCE($3, type_agent),
         matricule = CASE WHEN $4::boolean THEN $5 ELSE matricule END,
         telephone = CASE WHEN $6::boolean THEN $7 ELSE telephone END,
         fonction = CASE WHEN $8::boolean THEN $9 ELSE fonction END,
         departement = CASE WHEN $10::boolean THEN $11 ELSE departement END,
         salaire_base_jour = CASE WHEN $12::boolean THEN $13 ELSE salaire_base_jour END,
         salaire_base_mois = CASE WHEN $14::boolean THEN $15 ELSE salaire_base_mois END,
         indemnite_logement = CASE WHEN $16::boolean THEN $17 ELSE indemnite_logement END,
         indemnite_transport = CASE WHEN $18::boolean THEN $19 ELSE indemnite_transport END,
         jours_ouvrables_defaut = CASE WHEN $20::boolean THEN $21 ELSE jours_ouvrables_defaut END,
         bareme_id = CASE WHEN $22::boolean THEN $23::uuid ELSE bareme_id END,
         actif = COALESCE($24, actif),
         devise = CASE WHEN $25::boolean THEN $26 ELSE devise END,
         axe_projet_id = CASE WHEN $27::boolean THEN $28::uuid ELSE axe_projet_id END,
         modifie_le = NOW()
     WHERE id = $1
     RETURNING ${AGENT_RETURNING}`,
    [
      id,
      nom,
      typeAgent,
      matricule !== undefined,
      matricule ?? null,
      telephone !== undefined,
      telephone ?? null,
      fonction !== undefined,
      fonction ?? null,
      departement !== undefined,
      departement ?? null,
      applyJour !== undefined || baremeId != null,
      applyJour != null && applyJour > 0 ? applyJour : null,
      applyMois !== undefined || baremeId != null,
      applyMois != null && applyMois > 0 ? applyMois : null,
      indemniteLogement !== undefined,
      indemniteLogement ?? 0,
      indemniteTransport !== undefined,
      indemniteTransport ?? 0,
      joursOuvrables !== undefined,
      joursOuvrables && joursOuvrables > 0 ? joursOuvrables : 26,
      baremeId !== undefined,
      baremeId,
      actif ?? null,
      devise !== undefined,
      devise ?? null,
      axeProjetId !== undefined,
      axeProjetId ?? null,
    ]
  );
  if (!res.rows[0]) {
    return NextResponse.json({ erreur: "Personnel introuvable." }, { status: 404 });
  }
  if (axeProjetId !== undefined) {
    await query(
      `UPDATE rh_paiements
       SET axe_projet_id = $2, modifie_le = NOW()
       WHERE agent_id = $1 AND statut NOT IN ('paye', 'annule')`,
      [id, axeProjetId]
    );
  }
  await enregistrerHistoriqueBase({
    agentId: id,
    userId: user.id,
    motif: "Modification de fiche",
  });
  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
     VALUES ($1, 'modification', 'rh_agent', $2, $3::jsonb)`,
    [
      user.id,
      id,
      JSON.stringify({
        salaireBaseJour,
        salaireBaseMois,
        fonction,
        departement,
      }),
    ]
  );
  return NextResponse.json({
    agent: res.rows[0],
    alerteSousSmig: alerteSmig,
  });
}
