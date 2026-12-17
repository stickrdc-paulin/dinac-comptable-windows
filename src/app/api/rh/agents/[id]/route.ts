import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteRh } from "@/lib/roles";
import { isRhAgentType } from "@/lib/rh";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import {
  estSousSmig,
  isSmigDefined,
  messageBlocageSousSmig,
  salairesDepuisCoeff,
} from "@/lib/rh-smig";
import { loadSmigFromDb } from "@/lib/rh-smig-upgrade";

const AGENT_RETURNING = `id, code, nom, type_agent, matricule, telephone, actif,
  fonction, departement, bareme_id,
  salaire_base_jour::text, salaire_base_mois::text,
  indemnite_logement::text, indemnite_transport::text,
  jours_ouvrables_defaut`;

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
    return NextResponse.json({ erreur: "Agent introuvable." }, { status: 404 });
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

  if (typeAgent != null && !isRhAgentType(typeAgent)) {
    return NextResponse.json({ erreur: "Type agent invalide." }, { status: 400 });
  }

  const existing = await query<{
    salaire_base_jour: string | null;
    salaire_base_mois: string | null;
  }>(
    `SELECT salaire_base_jour::text, salaire_base_mois::text
     FROM rh_agents WHERE id = $1`,
    [id]
  );
  if (!existing.rows[0]) {
    return NextResponse.json({ erreur: "Agent introuvable." }, { status: 404 });
  }

  // Appliquer barème → coeff × SMIG (taux toujours modifiables ensuite).
  let applyJour: number | null | undefined = salaireBaseJour;
  let applyMois: number | null | undefined = salaireBaseMois;
  let coeffApplique: number | null = null;
  const smig = await loadSmigFromDb();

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
      return NextResponse.json(
        { erreur: "Échelon barème introuvable." },
        { status: 404 }
      );
    }
    const coeff =
      b.rows[0].coeff_smig != null && Number(b.rows[0].coeff_smig) > 0
        ? Number(b.rows[0].coeff_smig)
        : null;
    coeffApplique = coeff;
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
  }

  const salairesTouchés =
    applyJour !== undefined || applyMois !== undefined || baremeId != null;

  // Bases effectives après modification (fusion avec l’existant si non touché).
  const finalJour =
    applyJour !== undefined || baremeId != null
      ? applyJour != null && applyJour > 0
        ? applyJour
        : null
      : existing.rows[0].salaire_base_jour != null
        ? Number(existing.rows[0].salaire_base_jour)
        : null;
  const finalMois =
    applyMois !== undefined || baremeId != null
      ? applyMois != null && applyMois > 0
        ? applyMois
        : null
      : existing.rows[0].salaire_base_mois != null
        ? Number(existing.rows[0].salaire_base_mois)
        : null;

  if (salairesTouchés && isSmigDefined(smig)) {
    if (
      estSousSmig({
        baseJour: finalJour,
        baseMois: finalMois,
        coeffSmig: coeffApplique,
        smig,
        exigerBase: true,
      })
    ) {
      return NextResponse.json(
        {
          erreur: messageBlocageSousSmig({
            baseJour: finalJour,
            baseMois: finalMois,
            coeffSmig: coeffApplique,
            smig,
            contexte: "fiche",
          }),
          code: "SOUS_SMIG",
        },
        { status: 400 }
      );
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
    ]
  );
  if (!res.rows[0]) {
    return NextResponse.json({ erreur: "Agent introuvable." }, { status: 404 });
  }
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
  });
}
