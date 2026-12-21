import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  deleteAxeProjet,
  listAxesProjetAll,
  upsertAxeProjet,
} from "@/lib/axes";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { canWriteAxes } from "@/lib/roles";
import {
  filtrerAxesProjet,
  idsProjetsRestriction,
} from "@/lib/droits-projets";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureSycebnlSchema();
  const url = new URL(req.url);
  const type = url.searchParams.get("type") || "projet";
  const actifs = url.searchParams.get("actifs") === "1";

  const restriction = await idsProjetsRestriction();

  if (type === "projet") {
    const projets = actifs
      ? (
          await query<{ id: string; type_axe: string }>(
            `SELECT id, code, libelle, type_axe, actif, cree_le
             FROM axes_analytiques
             WHERE type_axe = 'projet' AND actif = TRUE
             ORDER BY code`
          )
        ).rows
      : await listAxesProjetAll();
    return NextResponse.json({
      axes: filtrerAxesProjet(projets, restriction),
    });
  }

  const res = await query<{ id: string; type_axe: string }>(
    `SELECT id, code, libelle, type_axe, actif, cree_le
     FROM axes_analytiques
     WHERE ($1::text IS NULL OR type_axe = $1)
       AND ($2::boolean IS FALSE OR actif = TRUE)
     ORDER BY type_axe, code`,
    [type === "tous" ? null : type, actifs]
  );
  return NextResponse.json({
    axes: filtrerAxesProjet(res.rows, restriction),
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteAxes(user.role)) {
    return NextResponse.json(
      { erreur: "Droits insuffisants pour gérer les projets." },
      { status: 403 }
    );
  }
  await ensureSycebnlSchema();
  const body = await req.json().catch(() => null);
  const action = String(body?.action || "upsert");

  try {
    if (action === "delete") {
      const id = String(body?.id || "");
      if (!id) {
        return NextResponse.json(
          { erreur: "Identifiant requis." },
          { status: 400 }
        );
      }
      const result = await deleteAxeProjet(id);
      await query(
        `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
         VALUES ($1, $2, 'axe_analytique', $3, $4::jsonb)`,
        [
          user.id,
          result.mode === "supprime" ? "suppression" : "desactivation",
          result.axe.id,
          JSON.stringify({
            code: result.axe.code,
            libelle: result.axe.libelle,
            mode: result.mode,
          }),
        ]
      );
      const axes = await listAxesProjetAll();
      return NextResponse.json({
        ok: true,
        mode: result.mode,
        axe: result.axe,
        axes,
      });
    }

    const axe = await upsertAxeProjet({
      id: body?.id ? String(body.id) : undefined,
      code: String(body?.code || ""),
      libelle: String(body?.libelle || ""),
      actif: body?.actif !== false && body?.actif !== "false",
    });
    await query(
      `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
       VALUES ($1, $2, 'axe_analytique', $3, $4::jsonb)`,
      [
        user.id,
        body?.id ? "modification" : "creation",
        axe.id,
        JSON.stringify({ code: axe.code, libelle: axe.libelle, actif: axe.actif }),
      ]
    );
    const axes = await listAxesProjetAll();
    return NextResponse.json({ ok: true, axe, axes }, { status: 201 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    const map: Record<string, string> = {
      CODE_LIBELLE_REQUIS: "Code et libellé sont obligatoires.",
      CODE_TROP_LONG: "Code trop long (40 caractères max).",
      AXE_INTROUVABLE: "Projet introuvable.",
      SEED_CODE_IMMUTABLE:
        "Le code PRJ-DN03 est réservé (projet DINAC) et ne peut pas être renommé.",
    };
    if (msg.includes("unique") || msg.includes("duplicate")) {
      return NextResponse.json(
        { erreur: "Ce code projet existe déjà." },
        { status: 409 }
      );
    }
    return NextResponse.json({ erreur: map[msg] || msg }, { status: 400 });
  }
}
