import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteRh } from "@/lib/roles";
import { isRhAgentType } from "@/lib/rh";
import { query } from "@/lib/db";
import { assertProjetEcritureAutorise } from "@/lib/droits-projets";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { idsProjetsRestriction } from "@/lib/droits-projets";
import { personnelVisible } from "@/lib/rh-personnel";

const AGENT_SELECT = `id, code, nom, type_agent, matricule, telephone, actif,
  fonction, departement, bareme_id,
  salaire_base_jour::text, salaire_base_mois::text,
  indemnite_logement::text, indemnite_transport::text,
  jours_ouvrables_defaut, COALESCE(devise, 'CDF') AS devise,
  axe_projet_id::text AS axe_projet_id`;

async function projetFicheAutorise(
  utilisateurId: string,
  axeProjetId: string | null
): Promise<string | null> {
  if (!axeProjetId) return null;
  const projet = await query<{ id: string }>(
    `SELECT id::text FROM axes_analytiques
     WHERE id = $1 AND type_axe = 'projet' AND actif = TRUE`,
    [axeProjetId]
  );
  if (!projet.rows[0]) throw new Error("Projet introuvable.");
  await assertProjetEcritureAutorise(utilisateurId, [axeProjetId]);
  return axeProjetId;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureSycebnlSchema();
  const res = await query<{ axe_projet_id: string | null }>(
    `SELECT ${AGENT_SELECT}
     FROM rh_agents
     ORDER BY code`
  );
  const ids = await idsProjetsRestriction();
  return NextResponse.json({
    agents: res.rows.filter((a) => personnelVisible(ids, a.axe_projet_id)),
  });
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
  const salaireBaseJour =
    body?.salaireBaseJour != null || body?.salaire_base_jour != null
      ? Number(body?.salaireBaseJour ?? body?.salaire_base_jour)
      : null;
  const salaireBaseMois =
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
  const devise = String(body?.devise || "USD").toUpperCase() === "USD" ? "USD" : "CDF";
  const axeDemande = body?.axeProjetId || body?.axe_projet_id
    ? String(body?.axeProjetId || body?.axe_projet_id).trim()
    : null;

  if (!code || !nom) {
    return NextResponse.json(
      { erreur: "Code et nom du personnel requis." },
      { status: 400 }
    );
  }
  if (!isRhAgentType(typeAgent)) {
    return NextResponse.json(
      { erreur: "Fiche du personnel invalide." },
      { status: 400 }
    );
  }

  try {
    const axeProjetId = await projetFicheAutorise(user.id, axeDemande);
    const res = await query(
      `INSERT INTO rh_agents (
         code, nom, type_agent, matricule, telephone,
         fonction, departement,
         salaire_base_jour, salaire_base_mois,
         indemnite_logement, indemnite_transport, jours_ouvrables_defaut, devise,
         axe_projet_id
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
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
        devise,
        axeProjetId,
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
        }),
      ]
    );
    return NextResponse.json({ agent: res.rows[0] }, { status: 201 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    if (/unique|duplicate/i.test(msg)) {
      return NextResponse.json(
        { erreur: "Code du personnel déjà utilisé." },
        { status: 409 }
      );
    }
    return NextResponse.json({ erreur: msg }, { status: 400 });
  }
}
