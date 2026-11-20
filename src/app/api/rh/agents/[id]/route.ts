import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteRh } from "@/lib/roles";
import { isRhAgentType } from "@/lib/rh";
import { query } from "@/lib/db";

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
  const actif = typeof body?.actif === "boolean" ? body.actif : undefined;

  if (typeAgent != null && !isRhAgentType(typeAgent)) {
    return NextResponse.json({ erreur: "Type agent invalide." }, { status: 400 });
  }

  const res = await query(
    `UPDATE rh_agents
     SET nom = COALESCE($2, nom),
         type_agent = COALESCE($3, type_agent),
         matricule = CASE WHEN $4::boolean THEN $5 ELSE matricule END,
         telephone = CASE WHEN $6::boolean THEN $7 ELSE telephone END,
         actif = COALESCE($8, actif),
         modifie_le = NOW()
     WHERE id = $1
     RETURNING id, code, nom, type_agent, matricule, telephone, actif`,
    [
      id,
      nom,
      typeAgent,
      matricule !== undefined,
      matricule ?? null,
      telephone !== undefined,
      telephone ?? null,
      actif ?? null,
    ]
  );
  if (!res.rows[0]) {
    return NextResponse.json({ erreur: "Agent introuvable." }, { status: 404 });
  }
  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id)
     VALUES ($1, 'modification', 'rh_agent', $2)`,
    [user.id, id]
  );
  return NextResponse.json({ agent: res.rows[0] });
}
