import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteRh } from "@/lib/roles";
import { isRhAgentType } from "@/lib/rh";
import { query } from "@/lib/db";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  const res = await query(
    `SELECT id, code, nom, type_agent, matricule, telephone, actif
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
  const body = await req.json().catch(() => null);
  const code = String(body?.code || "").trim().toUpperCase();
  const nom = String(body?.nom || "").trim();
  const typeAgent = String(body?.typeAgent || body?.type_agent || "agent");
  const matricule = body?.matricule ? String(body.matricule).trim() : null;
  const telephone = body?.telephone ? String(body.telephone).trim() : null;

  if (!code || !nom || !isRhAgentType(typeAgent)) {
    return NextResponse.json(
      { erreur: "Code, nom et type (agent / fonctionnaire) requis." },
      { status: 400 }
    );
  }

  try {
    const res = await query(
      `INSERT INTO rh_agents (code, nom, type_agent, matricule, telephone)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, code, nom, type_agent, matricule, telephone, actif`,
      [code, nom, typeAgent, matricule, telephone]
    );
    await query(
      `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
       VALUES ($1, 'creation', 'rh_agent', $2, $3::jsonb)`,
      [user.id, res.rows[0].id, JSON.stringify({ code, nom, typeAgent })]
    );
    return NextResponse.json({ agent: res.rows[0] }, { status: 201 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    if (/unique|duplicate/i.test(msg)) {
      return NextResponse.json({ erreur: "Code agent déjà utilisé." }, { status: 409 });
    }
    return NextResponse.json({ erreur: msg }, { status: 400 });
  }
}
