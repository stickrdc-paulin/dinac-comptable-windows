import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  deleteAxeBailleur,
  deleteAxeProjet,
  listAxesBailleurAll,
  listAxesProjetAll,
  upsertAxeBailleur,
  upsertAxeProjet,
} from "@/lib/axes";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { canWriteAxes } from "@/lib/roles";
import {
  filtrerAxesProjet,
  idsProjetsRestriction,
} from "@/lib/droits-projets";
import {
  listProjetBailleurs,
  remplacerBailleursProjet,
} from "@/lib/projet-bailleurs";
import { messageErreurPeriode } from "@/lib/projet-periode";

function messageErreur(msg: string) {
  const map: Record<string, string> = {
    CODE_LIBELLE_REQUIS: "Code et libellé sont obligatoires.",
    CODE_TROP_LONG: "Code trop long (40 caractères max).",
    AXE_INTROUVABLE: "Projet introuvable.",
    BAILLEUR_INTROUVABLE: "Bailleur introuvable.",
    SEED_CODE_IMMUTABLE:
      "Le code PRJ-DN03 est réservé (projet DINAC) et ne peut pas être renommé.",
    BAILLEUR_CODE_IMMUTABLE:
      "Les codes BAIL-UNESCO et BAIL-DINAC sont réservés et ne peuvent pas être renommés.",
    PROJET_SANS_BAILLEUR:
      "Un projet sans bailleur n’est pas opérationnel. Rattachez au moins un bailleur.",
    DATE_FIN_PAR_PROROGATION:
      "La date de fin déjà enregistrée ne se change que par une prorogation, avant la fin.",
  };
  if (map[msg]) return map[msg];
  if (msg.includes(":")) return messageErreurPeriode(msg);
  return msg;
}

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
  const liens = await listProjetBailleurs();

  if (type === "projet") {
    const projets = actifs
      ? (
          await query<{ id: string; type_axe: string }>(
            `SELECT id, code, libelle, type_axe, actif, cree_le,
                    date_ouverture::text, date_debut_preparation::text,
                    date_debut_execution::text, date_fin::text,
                    COALESCE(clos, FALSE) AS clos, date_cloture::text
             FROM axes_analytiques
             WHERE type_axe = 'projet' AND actif = TRUE
             ORDER BY code`
          )
        ).rows
      : await listAxesProjetAll();
    return NextResponse.json({
      axes: filtrerAxesProjet(projets, restriction),
      projet_bailleurs: liens,
    });
  }

  if (type === "bailleur") {
    const bailleurs = actifs
      ? (
          await query(
            `SELECT id, code, libelle, type_axe, actif, cree_le
             FROM axes_analytiques
             WHERE type_axe = 'bailleur' AND actif = TRUE
             ORDER BY code`
          )
        ).rows
      : await listAxesBailleurAll();
    return NextResponse.json({ axes: bailleurs, projet_bailleurs: liens });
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
    projet_bailleurs: liens,
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteAxes(user.role)) {
    return NextResponse.json(
      { erreur: "Droits insuffisants pour gérer les projets et les bailleurs." },
      { status: 403 }
    );
  }
  await ensureSycebnlSchema();
  const body = await req.json().catch(() => null);
  const action = String(body?.action || "upsert");
  const typeAxe = String(body?.typeAxe || body?.type_axe || "projet");

  try {
    if (action === "delete") {
      const id = String(body?.id || "");
      if (!id) {
        return NextResponse.json(
          { erreur: "Identifiant requis." },
          { status: 400 }
        );
      }
      const result =
        typeAxe === "bailleur"
          ? await deleteAxeBailleur(id)
          : await deleteAxeProjet(id);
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
            type_axe: result.axe.type_axe,
            mode: result.mode,
          }),
        ]
      );
      if (typeAxe === "bailleur") {
        return NextResponse.json({
          ok: true,
          mode: result.mode,
          axe: result.axe,
          axes: await listAxesBailleurAll(),
          projet_bailleurs: await listProjetBailleurs(),
        });
      }
      return NextResponse.json({
        ok: true,
        mode: result.mode,
        axe: result.axe,
        axes: await listAxesProjetAll(),
        projet_bailleurs: await listProjetBailleurs(),
      });
    }

    if (typeAxe === "bailleur") {
      const axe = await upsertAxeBailleur({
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
          JSON.stringify({
            code: axe.code,
            libelle: axe.libelle,
            actif: axe.actif,
            type_axe: "bailleur",
          }),
        ]
      );
      return NextResponse.json(
        {
          ok: true,
          axe,
          axes: await listAxesBailleurAll(),
          projet_bailleurs: await listProjetBailleurs(),
        },
        { status: 201 }
      );
    }

    const bailleurIds = Array.isArray(body?.bailleurIds)
      ? body.bailleurIds.map((id: unknown) => String(id || ""))
      : [];
    const actif = body?.actif !== false && body?.actif !== "false";
    if (actif && bailleurIds.filter(Boolean).length === 0) {
      return NextResponse.json(
        {
          erreur:
            "Un projet sans bailleur n’est pas opérationnel. Rattachez au moins un bailleur.",
        },
        { status: 400 }
      );
    }

    const axe = await upsertAxeProjet({
      id: body?.id ? String(body.id) : undefined,
      code: String(body?.code || ""),
      libelle: String(body?.libelle || ""),
      actif,
      dateOuverture: body?.dateOuverture || body?.date_ouverture || null,
      dateDebutPreparation:
        body?.dateDebutPreparation || body?.date_debut_preparation || null,
      dateDebutExecution:
        body?.dateDebutExecution || body?.date_debut_execution || null,
      dateFin: body?.dateFin || body?.date_fin || null,
    });
    if (actif || bailleurIds.filter(Boolean).length) {
      await remplacerBailleursProjet(axe.id, bailleurIds);
    }
    await query(
      `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
       VALUES ($1, $2, 'axe_analytique', $3, $4::jsonb)`,
      [
        user.id,
        body?.id ? "modification" : "creation",
        axe.id,
        JSON.stringify({
          code: axe.code,
          libelle: axe.libelle,
          actif: axe.actif,
          bailleurIds,
        }),
      ]
    );
    return NextResponse.json(
      {
        ok: true,
        axe,
        axes: await listAxesProjetAll(),
        projet_bailleurs: await listProjetBailleurs(),
      },
      { status: 201 }
    );
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    if (msg.includes("unique") || msg.includes("duplicate")) {
      return NextResponse.json(
        {
          erreur:
            typeAxe === "bailleur"
              ? "Ce code bailleur existe déjà."
              : "Ce code projet existe déjà.",
        },
        { status: 409 }
      );
    }
    return NextResponse.json({ erreur: messageErreur(msg) }, { status: 400 });
  }
}
