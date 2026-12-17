import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteRh } from "@/lib/roles";
import { isRhAgentType } from "@/lib/rh";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import {
  appliquerPlancherSmig,
  estSousSmig,
  isSmigDefined,
  messageBlocageSousSmig,
} from "@/lib/rh-smig";
import { loadSmigFromDb } from "@/lib/rh-smig-upgrade";

const AGENT_SELECT = `id, code, nom, type_agent, matricule, telephone, actif,
  fonction, departement, bareme_id,
  salaire_base_jour::text, salaire_base_mois::text,
  indemnite_logement::text, indemnite_transport::text,
  jours_ouvrables_defaut`;

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureSycebnlSchema();
  const res = await query(
    `SELECT ${AGENT_SELECT}
     FROM rh_agents
     ORDER BY code`
  );
  return NextResponse.json({ agents: res.rows });
}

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
  const code = String(body?.code || "").trim().toUpperCase();
  const nom = String(body?.nom || "").trim();
  const typeAgent = String(body?.typeAgent || body?.type_agent || "agent");
  const matricule = body?.matricule ? String(body.matricule).trim() : null;
  const telephone = body?.telephone ? String(body.telephone).trim() : null;
  const fonction = body?.fonction ? String(body.fonction).trim() : null;
  const departement = body?.departement
    ? String(body.departement).trim()
    : null;
  let salaireBaseJour =
    body?.salaireBaseJour != null || body?.salaire_base_jour != null
      ? Number(body?.salaireBaseJour ?? body?.salaire_base_jour)
      : null;
  let salaireBaseMois =
    body?.salaireBaseMois != null || body?.salaire_base_mois != null
      ? Number(body?.salaireBaseMois ?? body?.salaire_base_mois)
      : null;
  const indemniteLogement = Number(
    body?.indemniteLogement ?? body?.indemnite_logement ?? 0
  );
  const indemniteTransport = Number(
    body?.indemniteTransport ?? body?.indemnite_transport ?? 0
  );
  const joursOuvrables = Number(
    body?.joursOuvrablesDefaut ?? body?.jours_ouvrables_defaut ?? 26
  );

  if (!code || !nom || !isRhAgentType(typeAgent)) {
    return NextResponse.json(
      { erreur: "Code, nom et type (agent / fonctionnaire) requis." },
      { status: 400 }
    );
  }

  const smig = await loadSmigFromDb();
  let plancherApplique = false;
  if (isSmigDefined(smig)) {
    // Création : imposer le plancher SMIG × 1 (vide ou sous SMIG → remontée).
    const applied = appliquerPlancherSmig({
      baseJour:
        salaireBaseJour != null && salaireBaseJour > 0 ? salaireBaseJour : null,
      baseMois:
        salaireBaseMois != null && salaireBaseMois > 0 ? salaireBaseMois : null,
      smig,
    });
    salaireBaseJour = applied.baseJour;
    salaireBaseMois = applied.baseMois;
    plancherApplique = applied.ajuste;

    if (
      estSousSmig({
        baseJour: salaireBaseJour,
        baseMois: salaireBaseMois,
        smig,
        exigerBase: true,
      })
    ) {
      return NextResponse.json(
        {
          erreur: messageBlocageSousSmig({
            baseJour: salaireBaseJour,
            baseMois: salaireBaseMois,
            smig,
            contexte: "creation",
          }),
          code: "SOUS_SMIG",
        },
        { status: 400 }
      );
    }
  }

  try {
    const res = await query(
      `INSERT INTO rh_agents (
         code, nom, type_agent, matricule, telephone,
         fonction, departement,
         salaire_base_jour, salaire_base_mois,
         indemnite_logement, indemnite_transport, jours_ouvrables_defaut
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       RETURNING ${AGENT_SELECT}`,
      [
        code,
        nom,
        typeAgent,
        matricule,
        telephone,
        fonction,
        departement,
        salaireBaseJour && salaireBaseJour > 0 ? salaireBaseJour : null,
        salaireBaseMois && salaireBaseMois > 0 ? salaireBaseMois : null,
        indemniteLogement || 0,
        indemniteTransport || 0,
        joursOuvrables > 0 ? joursOuvrables : 26,
      ]
    );
    await query(
      `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
       VALUES ($1, 'creation', 'rh_agent', $2, $3::jsonb)`,
      [
        user.id,
        res.rows[0].id,
        JSON.stringify({
          code,
          nom,
          typeAgent,
          salaireBaseJour,
          salaireBaseMois,
          plancherSmigApplique: plancherApplique,
        }),
      ]
    );
    return NextResponse.json(
      {
        agent: res.rows[0],
        plancherSmigApplique: plancherApplique,
        message: plancherApplique
          ? "Agent créé — salaire de base ramené au plancher SMIG × 1."
          : undefined,
      },
      { status: 201 }
    );
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    if (/unique|duplicate/i.test(msg)) {
      return NextResponse.json(
        { erreur: "Code agent déjà utilisé." },
        { status: 409 }
      );
    }
    return NextResponse.json({ erreur: msg }, { status: 400 });
  }
}
