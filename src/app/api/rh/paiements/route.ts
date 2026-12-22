import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteRh } from "@/lib/roles";
import { isPeriodeRh, isRhElementType } from "@/lib/rh";
import { query } from "@/lib/db";
import { periodeEstClose, recalculerBulletinPrepare } from "@/lib/rh-paie-db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { idsProjetsRestriction } from "@/lib/droits-projets";
import { personnelVisible } from "@/lib/rh-personnel";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  const url = new URL(req.url);
  const periode = url.searchParams.get("periode") || "";
  const statut = url.searchParams.get("statut") || "";
  const res = await query<{ axe_projet_id: string | null }>(
    `SELECT p.id, p.agent_id, p.periode, p.type_element, p.libelle,
            p.montant::text, p.statut, p.date_prevue::text, p.date_paiement::text,
            p.notes, p.ecriture_id,
            a.code AS agent_code, a.nom AS agent_nom, a.type_agent,
            a.axe_projet_id::text AS axe_projet_id,
            COALESCE(x.code || ' — ' || x.libelle, '') AS projet_libelle
     FROM rh_paiements p
     JOIN rh_agents a ON a.id = p.agent_id
     LEFT JOIN axes_analytiques x ON x.id = a.axe_projet_id
     WHERE ($1 = '' OR p.periode = $1)
       AND ($2 = '' OR p.statut = $2)
     ORDER BY p.periode DESC, a.code, p.cree_le DESC`,
    [periode, statut]
  );
  const ids = await idsProjetsRestriction();
  return NextResponse.json({
    paiements: res.rows.filter((p) => personnelVisible(ids, p.axe_projet_id)),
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
  const body = await req.json().catch(() => null);
  const agentId = String(body?.agentId || body?.agent_id || "").trim();
  const periode = String(body?.periode || "").trim();
  const typeElement = String(body?.typeElement || body?.type_element || "salaire");
  const libelle = String(body?.libelle || "").trim();
  const montant = Number(body?.montant || 0);
  const datePrevue = body?.datePrevue || body?.date_prevue
    ? String(body?.datePrevue || body?.date_prevue)
    : null;
  const notes = body?.notes ? String(body.notes).trim() : null;

  if (!agentId || !isPeriodeRh(periode) || !isRhElementType(typeElement)) {
    return NextResponse.json(
      { erreur: "Personnel, période (AAAA-MM) et type d’élément requis." },
      { status: 400 }
    );
  }
  if (!libelle || !(montant > 0)) {
    return NextResponse.json(
      { erreur: "Libellé et montant (> 0) requis." },
      { status: 400 }
    );
  }
  if (typeElement === "salaire") {
    return NextResponse.json(
      {
        erreur:
          "Un salaire se prépare depuis le mois de paie : le montant est le net du bulletin, pas une saisie libre.",
      },
      { status: 400 }
    );
  }

  await ensureSycebnlSchema();
  if (await periodeEstClose(periode)) {
    return NextResponse.json(
      { erreur: `Le mois de paie ${periode} est clôturé.` },
      { status: 400 }
    );
  }
  const bulletin = await query<{ statut: string }>(
    `SELECT statut FROM rh_bulletins WHERE agent_id = $1 AND periode = $2`,
    [agentId, periode]
  );
  if (bulletin.rows[0] && bulletin.rows[0].statut !== "prepare") {
    return NextResponse.json(
      {
        erreur:
          "Le bulletin de ce mois est déjà validé. Un acompte, un rappel ou une prime ne peut plus modifier le net figé.",
      },
      { status: 400 }
    );
  }

  const agent = await query<{ id: string; axe_projet_id: string | null }>(
    `SELECT id, axe_projet_id::text AS axe_projet_id
     FROM rh_agents WHERE id = $1 AND actif`,
    [agentId]
  );
  if (!agent.rows[0]) {
    return NextResponse.json(
      { erreur: "Personnel introuvable ou inactif." },
      { status: 404 }
    );
  }
  const ids = await idsProjetsRestriction();
  if (!personnelVisible(ids, agent.rows[0].axe_projet_id)) {
    return NextResponse.json(
      { erreur: "Ce personnel n’est pas visible pour ce compte." },
      { status: 403 }
    );
  }

  const res = await query(
    `INSERT INTO rh_paiements (
       agent_id, periode, type_element, libelle, montant, date_prevue, notes, cree_par,
       axe_projet_id
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id, agent_id, periode, type_element, libelle, montant::text, statut`,
    [
      agentId,
      periode,
      typeElement,
      libelle,
      montant,
      datePrevue,
      notes,
      user.id,
      agent.rows[0].axe_projet_id,
    ]
  );
  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
     VALUES ($1, 'creation', 'rh_paiement', $2, $3::jsonb)`,
    [
      user.id,
      res.rows[0].id,
      JSON.stringify({ periode, typeElement, montant, agentId }),
    ]
  );
  await recalculerBulletinPrepare(agentId, periode);
  return NextResponse.json({ paiement: res.rows[0] }, { status: 201 });
}
