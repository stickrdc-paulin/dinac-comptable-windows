import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteComptes } from "@/lib/roles";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { normalizeDevise, parseDeviseCompte } from "@/lib/currency";
import { isCompteParent } from "@/lib/compte-hierarchie";
import {
  compteOfficielExact,
  correspondanceCompteEcarte,
  MESSAGE_COMPTE_OFFICIEL_DEFAUT,
  MESSAGE_COMPTE_OFFICIEL_VERROUILLE,
  validerCompteArbreOfficiel,
} from "@/lib/sycebnl-plan-lock";

type Ctx = { params: Promise<{ id: string }> };

const TYPES_COMPTE = new Set([
  "actif",
  "passif",
  "charge",
  "produit",
  "hors_bilan",
]);
const SENS_SOLDE = new Set(["debiteur", "crediteur"]);

export async function PUT(req: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteComptes(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  await ensureSycebnlSchema();
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);

  const existing = await query<{
    id: string;
    numero: string;
    libelle: string;
    classe: number;
    type_compte: string;
    sens_solde: string;
    actif: boolean;
    devise: string | null;
    parent_id: string | null;
    autorise_saisie: boolean;
  }>(
    `SELECT id, numero, libelle, classe, type_compte, sens_solde, actif,
            devise, parent_id,
            COALESCE(autorise_saisie, TRUE) AS autorise_saisie
     FROM comptes WHERE id = $1`,
    [id]
  );
  const current = existing.rows[0];
  if (!current) {
    return NextResponse.json({ erreur: "Compte introuvable." }, { status: 404 });
  }
  if (compteOfficielExact(current.numero)) {
    return NextResponse.json(
      { erreur: MESSAGE_COMPTE_OFFICIEL_VERROUILLE },
      { status: 403 }
    );
  }

  const numero =
    body?.numero !== undefined
      ? String(body.numero || "").trim()
      : current.numero;
  const libelle =
    body?.libelle !== undefined
      ? String(body.libelle || "").trim()
      : current.libelle;
  const classe =
    body?.classe !== undefined ? Number(body.classe) : Number(current.classe);
  const typeCompte =
    body?.type_compte !== undefined
      ? String(body.type_compte || "").trim()
      : current.type_compte;
  const sensSolde =
    body?.sens_solde !== undefined
      ? String(body.sens_solde || "").trim()
      : current.sens_solde;
  const resteParent = isCompteParent(current);
  let devise: string | null =
    body?.devise !== undefined
      ? parseDeviseCompte(body.devise)
      : current.devise == null
        ? null
        : normalizeDevise(current.devise);
  const actif =
    body?.actif !== undefined ? Boolean(body.actif) : Boolean(current.actif);
  let autoriseSaisie =
    body?.autorise_saisie !== undefined
      ? Boolean(body.autorise_saisie)
      : Boolean(current.autorise_saisie);

  // Parent de regroupement : pas de saisie. Compte saisissable : USD + CDF (devise NULL).
  if (resteParent) {
    devise = null;
    autoriseSaisie = false;
  } else if (devise === null) {
    devise = null;
    if (body?.autorise_saisie === undefined) {
      autoriseSaisie = true;
    }
  } else {
    devise = normalizeDevise(devise);
    if (body?.autorise_saisie === undefined && current.parent_id) {
      autoriseSaisie = true;
    }
  }

  if (!numero || !libelle) {
    return NextResponse.json(
      { erreur: "Numéro et libellé sont obligatoires." },
      { status: 400 }
    );
  }
  if (!Number.isInteger(classe) || classe < 1 || classe > 9) {
    return NextResponse.json(
      { erreur: "Classe invalide (1 à 9)." },
      { status: 400 }
    );
  }
  const historiqueEcarte = correspondanceCompteEcarte(current);
  const numeroChange = numero !== current.numero;
  if (numeroChange && compteOfficielExact(numero)) {
    return NextResponse.json(
      { erreur: MESSAGE_COMPTE_OFFICIEL_DEFAUT },
      { status: 400 }
    );
  }
  if (numeroChange || !historiqueEcarte) {
    const arbre = validerCompteArbreOfficiel({ numero, classe });
    if (!arbre.ok) {
      return NextResponse.json({ erreur: arbre.erreur }, { status: 400 });
    }
  }
  if (!TYPES_COMPTE.has(typeCompte)) {
    return NextResponse.json({ erreur: "Type de compte invalide." }, { status: 400 });
  }
  if (!SENS_SOLDE.has(sensSolde)) {
    return NextResponse.json({ erreur: "Sens de solde invalide." }, { status: 400 });
  }

  if (!actif) {
    const solde = await query<{ solde: string }>(
      `SELECT ROUND(COALESCE(SUM(debit - credit), 0)::numeric, 2)::text AS solde
       FROM lignes_ecriture WHERE compte_id = $1`,
      [id]
    );
    if (Math.abs(Number(solde.rows[0]?.solde || 0)) >= 0.02) {
      return NextResponse.json(
        {
          erreur:
            "Impossible de désactiver un compte avec un solde non nul — cela déséquilibrerait le bilan. Soldez le compte d’abord.",
        },
        { status: 400 }
      );
    }
  }

  try {
    const res = await query(
      `UPDATE comptes
       SET numero = $1,
           libelle = $2,
           classe = $3,
           type_compte = $4,
           sens_solde = $5,
           devise = $6,
           actif = $7,
           autorise_saisie = $8,
           modifie_le = NOW()
       WHERE id = $9
       RETURNING id, numero, libelle, classe, type_compte, sens_solde, actif,
                 referentiel, autorise_saisie, devise, parent_id`,
      [
        numero,
        libelle,
        classe,
        typeCompte,
        sensSolde,
        devise,
        actif,
        autoriseSaisie,
        id,
      ]
    );
    await query(
      `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
       VALUES ($1, 'modification', 'compte', $2, $3::jsonb)`,
      [
        user.id,
        id,
        JSON.stringify({
          numero,
          libelle,
          classe,
          type_compte: typeCompte,
          sens_solde: sensSolde,
          devise,
          actif,
          autorise_saisie: autoriseSaisie,
        }),
      ]
    );
    return NextResponse.json({ compte: res.rows[0] });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    if (msg.includes("unique") || msg.includes("duplicate")) {
      return NextResponse.json(
        { erreur: "Numéro de compte déjà utilisé." },
        { status: 409 }
      );
    }
    return NextResponse.json({ erreur: msg }, { status: 400 });
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteComptes(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  const { id } = await ctx.params;
  const existing = await query<{ numero: string }>(
    `SELECT numero FROM comptes WHERE id = $1`,
    [id]
  );
  if (!existing.rows[0]) {
    return NextResponse.json({ erreur: "Compte introuvable." }, { status: 404 });
  }
  if (compteOfficielExact(existing.rows[0].numero)) {
    return NextResponse.json(
      { erreur: MESSAGE_COMPTE_OFFICIEL_VERROUILLE },
      { status: 403 }
    );
  }
  const used = await query(
    `SELECT 1 FROM lignes_ecriture WHERE compte_id = $1 LIMIT 1`,
    [id]
  );
  if (used.rows[0]) {
    const solde = await query<{ solde: string }>(
      `SELECT ROUND(COALESCE(SUM(debit - credit), 0)::numeric, 2)::text AS solde
       FROM lignes_ecriture WHERE compte_id = $1`,
      [id]
    );
    if (Math.abs(Number(solde.rows[0]?.solde || 0)) >= 0.02) {
      return NextResponse.json(
        {
          erreur:
            "Impossible de désactiver ce compte : solde non nul. Une désactivation exclurait le compte du bilan et créerait un écart actif/passif.",
        },
        { status: 400 }
      );
    }
    await query(
      `UPDATE comptes SET actif = FALSE, modifie_le = NOW() WHERE id = $1`,
      [id]
    );
    return NextResponse.json({
      ok: true,
      message:
        "Compte désactivé (mouvements soldés à zéro — historique conservé).",
    });
  }
  await query(`DELETE FROM comptes WHERE id = $1`, [id]);
  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id)
     VALUES ($1, 'suppression', 'compte', $2)`,
    [user.id, id]
  );
  return NextResponse.json({ ok: true });
}
