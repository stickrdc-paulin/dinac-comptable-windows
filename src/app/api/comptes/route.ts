import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteComptes } from "@/lib/roles";
import { query, withTransaction } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { parseDeviseCompte } from "@/lib/currency";
import { numerosSousComptesSuggeres } from "@/lib/compte-hierarchie";
import { numeroLibre } from "@/lib/compte-hierarchie-db";
import {
  compteOfficielExact,
  MESSAGE_COMPTE_OFFICIEL_DEFAUT,
  validerCompteArbreOfficiel,
} from "@/lib/sycebnl-plan-lock";
import { assurerComptesOfficielsRemplacement } from "@/lib/sycebnl-plan-ensure";
import { assurerPlanOfficiel } from "@/lib/sycebnl-plan-install";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureSycebnlSchema();
  await assurerPlanOfficiel();
  await assurerComptesOfficielsRemplacement();
  const res = await query(
    `SELECT id, numero, libelle, classe, type_compte, sens_solde, actif,
            devise, parent_id,
            COALESCE(autorise_saisie, TRUE) AS autorise_saisie,
            COALESCE(referentiel, 'SYCEBNL') AS referentiel
     FROM comptes
     ORDER BY numero`
  );
  return NextResponse.json({
    comptes: res.rows.map((c) => ({
      ...c,
      officiel: Boolean(compteOfficielExact(c.numero)),
    })),
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteComptes(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  await ensureSycebnlSchema();
  const body = await req.json().catch(() => null);
  const numero = String(body?.numero || "").trim();
  const libelle = String(body?.libelle || "").trim();
  const classe = Number(body?.classe);
  const typeCompte = String(body?.type_compte || "");
  const sensSolde = String(body?.sens_solde || "");
  const mode = String(body?.mode || "").trim().toLowerCase();
  /** Même numéro, 2 soldes CDF+USD (modèle Stick trésorerie). */
  const tresoMulti =
    mode === "treso_multi" ||
    mode === "multi_solde" ||
    body?.treso_multi === true;
  /** Parent + 2 sous-comptes numéros distincts (optionnel PCU). */
  const biDevise =
    mode === "bi_devise" ||
    mode === "sous_comptes" ||
    body?.bi_devise === true;

  if (!numero || !libelle || !classe || !typeCompte || !sensSolde) {
    return NextResponse.json({ erreur: "Champs incomplets." }, { status: 400 });
  }
  const arbre = validerCompteArbreOfficiel({ numero, classe });
  if (!arbre.ok) {
    return NextResponse.json({ erreur: arbre.erreur }, { status: 400 });
  }
  if (compteOfficielExact(numero)) {
    return NextResponse.json(
      { erreur: MESSAGE_COMPTE_OFFICIEL_DEFAUT },
      { status: 400 }
    );
  }

  try {
    if (tresoMulti) {
      if (classe !== 5) {
        return NextResponse.json(
          {
            erreur:
              "Soldes multi-devises sur un même compte : réservé à la trésorerie (classe 5 — caisse, banque, mobile money).",
          },
          { status: 400 }
        );
      }
      const res = await query(
        `INSERT INTO comptes (
           numero, libelle, classe, type_compte, sens_solde, cree_par,
           referentiel, autorise_saisie, devise, parent_id
         )
         VALUES ($1, $2, $3, $4, $5, $6, 'SYCEBNL', TRUE, NULL, NULL)
         RETURNING id, numero, libelle, classe, type_compte, sens_solde, actif,
                   referentiel, autorise_saisie, devise, parent_id`,
        [numero, libelle, classe, typeCompte, sensSolde, user.id]
      );
      await query(
        `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
         VALUES ($1, 'creation', 'compte', $2, $3::jsonb)`,
        [
          user.id,
          res.rows[0].id,
          JSON.stringify({
            mode: "treso_multi",
            numero,
            libelle,
            note: "Même compte — soldes USD et CDF séparés",
          }),
        ]
      );
      return NextResponse.json({ compte: res.rows[0] }, { status: 201 });
    }

    if (biDevise) {
      const sugg = numerosSousComptesSuggeres(numero);
      const numCdf = String(
        body?.sous_comptes?.numero_cdf || sugg.cdf
      ).trim();
      const numUsd = String(
        body?.sous_comptes?.numero_usd || sugg.usd
      ).trim();
      if (!numCdf || !numUsd || numCdf === numUsd || numCdf === numero || numUsd === numero) {
        return NextResponse.json(
          {
            erreur:
              "Sous-comptes CDF/USD : numéros distincts obligatoires (différents du parent).",
          },
          { status: 400 }
        );
      }
      const arbreCdf = validerCompteArbreOfficiel({ numero: numCdf, classe });
      const arbreUsd = validerCompteArbreOfficiel({ numero: numUsd, classe });
      if (!arbreCdf.ok) {
        return NextResponse.json({ erreur: arbreCdf.erreur }, { status: 400 });
      }
      if (!arbreUsd.ok) {
        return NextResponse.json({ erreur: arbreUsd.erreur }, { status: 400 });
      }

      const created = await withTransaction(async (q) => {
        const parent = await q<{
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
          referentiel: string;
        }>(
          `INSERT INTO comptes (
             numero, libelle, classe, type_compte, sens_solde, cree_par,
             referentiel, autorise_saisie, devise, parent_id
           )
           VALUES ($1, $2, $3, $4, $5, $6, 'SYCEBNL', FALSE, NULL, NULL)
           RETURNING id, numero, libelle, classe, type_compte, sens_solde, actif,
                     devise, parent_id, autorise_saisie, referentiel`,
          [numero, libelle, classe, typeCompte, sensSolde, user.id]
        );
        const p = parent.rows[0];
        const libreCdf = await numeroLibre(numCdf);
        let libreUsd = await numeroLibre(numUsd);
        if (libreUsd === libreCdf) {
          libreUsd = await numeroLibre(`${numUsd}U`);
        }
        if (libreCdf === libreUsd) {
          throw new Error("NUMERO_SOUS_COMPTE_OCCUPE");
        }
        const libCdf =
          String(body?.sous_comptes?.libelle_cdf || "").trim() ||
          `${libelle} — CDF`;
        const libUsd =
          String(body?.sous_comptes?.libelle_usd || "").trim() ||
          `${libelle} — USD`;

        const enfantCdf = await q<typeof p>(
          `INSERT INTO comptes (
             numero, libelle, classe, type_compte, sens_solde, cree_par,
             referentiel, autorise_saisie, devise, parent_id
           )
           VALUES ($1, $2, $3, $4, $5, $6, 'SYCEBNL', TRUE, 'CDF', $7)
           RETURNING id, numero, libelle, classe, type_compte, sens_solde, actif,
                     devise, parent_id, autorise_saisie, referentiel`,
          [libreCdf, libCdf, classe, typeCompte, sensSolde, user.id, p.id]
        );
        const enfantUsd = await q<typeof p>(
          `INSERT INTO comptes (
             numero, libelle, classe, type_compte, sens_solde, cree_par,
             referentiel, autorise_saisie, devise, parent_id
           )
           VALUES ($1, $2, $3, $4, $5, $6, 'SYCEBNL', TRUE, 'USD', $7)
           RETURNING id, numero, libelle, classe, type_compte, sens_solde, actif,
                     devise, parent_id, autorise_saisie, referentiel`,
          [libreUsd, libUsd, classe, typeCompte, sensSolde, user.id, p.id]
        );

        await q(
          `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
           VALUES ($1, 'creation', 'compte', $2, $3::jsonb)`,
          [
            user.id,
            p.id,
            JSON.stringify({
              mode: "bi_devise",
              numero,
              libelle,
              sous: [enfantCdf.rows[0].numero, enfantUsd.rows[0].numero],
            }),
          ]
        );

        return {
          compte: p,
          sous_comptes: [enfantCdf.rows[0], enfantUsd.rows[0]],
        };
      });

      return NextResponse.json(created, { status: 201 });
    }

    const devise =
      body?.devise === undefined ? null : parseDeviseCompte(body.devise);
    const parentIdRaw = body?.parent_id ? String(body.parent_id).trim() : "";
    let parentId: string | null = null;
    if (parentIdRaw) {
      const p = await query<{ id: string; devise: string | null }>(
        `SELECT id, devise FROM comptes WHERE id = $1`,
        [parentIdRaw]
      );
      if (!p.rows[0]) {
        return NextResponse.json({ erreur: "Parent introuvable." }, { status: 400 });
      }
      if (p.rows[0].devise != null) {
        return NextResponse.json(
          {
            erreur:
              "Le parent doit être un compte sans devise (regroupement bi-devises).",
          },
          { status: 400 }
        );
      }
      parentId = p.rows[0].id;
    }

    const res = await query(
      `INSERT INTO comptes (
         numero, libelle, classe, type_compte, sens_solde, cree_par,
         referentiel, autorise_saisie, devise, parent_id
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'SYCEBNL', TRUE, $7, $8)
       RETURNING id, numero, libelle, classe, type_compte, sens_solde, actif,
                 referentiel, autorise_saisie, devise, parent_id`,
      [numero, libelle, classe, typeCompte, sensSolde, user.id, devise, parentId]
    );
    await query(
      `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
       VALUES ($1, 'creation', 'compte', $2, $3::jsonb)`,
      [
        user.id,
        res.rows[0].id,
        JSON.stringify({ numero, libelle, devise, parent_id: parentId }),
      ]
    );
    return NextResponse.json({ compte: res.rows[0] }, { status: 201 });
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
