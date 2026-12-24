import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteRh } from "@/lib/roles";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import {
  buildSmigFromParams,
  estSousSmig,
  isSmigDefined,
  roundCoeff,
  salairesDepuisCoeff,
} from "@/lib/rh-smig";

async function loadSmig() {
  const res = await query<{
    cle: string;
    valeur_num: string | null;
    devise: string;
    notes: string | null;
    modifie_le: string;
  }>(
    `SELECT cle, valeur_num::text, devise, notes, modifie_le::text
     FROM rh_parametres
     WHERE cle IN ('smig_mois', 'smig_jour')`
  );
  return buildSmigFromParams(res.rows);
}

const BAREME_RETURNING = `id, classification, echelon, libelle,
            coeff_smig::text, salaire_base_jour::text, salaire_base_mois::text, actif`;

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureSycebnlSchema();
  const res = await query(
    `SELECT ${BAREME_RETURNING}
     FROM rh_bareme
     WHERE actif = TRUE
     ORDER BY classification, echelon`
  );
  return NextResponse.json({ bareme: res.rows });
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
  const smig = await loadSmig();
  if (!isSmigDefined(smig)) {
    return NextResponse.json(
      {
        erreur:
          "SMIG non défini. Enregistrez d’abord le SMIG mensuel (ou journalier) avant de saisir le barème.",
      },
      { status: 400 }
    );
  }

  const body = await req.json().catch(() => null);
  const classification = String(body?.classification || "").trim().toUpperCase();
  const echelon = String(body?.echelon || "").trim();
  const libelle = body?.libelle ? String(body.libelle).trim() : null;
  const forcerSousSmig = !!body?.forcerSousSmig || !!body?.force_sous_smig;

  let coeff =
    body?.coeffSmig != null || body?.coeff_smig != null
      ? Number(body?.coeffSmig ?? body?.coeff_smig)
      : NaN;

  // Compat : anciens clients envoyant des montants absolus → dériver le coeff.
  if (!(coeff > 0)) {
    const salaireBaseJour =
      body?.salaireBaseJour != null || body?.salaire_base_jour != null
        ? Number(body?.salaireBaseJour ?? body?.salaire_base_jour)
        : null;
    const salaireBaseMois =
      body?.salaireBaseMois != null || body?.salaire_base_mois != null
        ? Number(body?.salaireBaseMois ?? body?.salaire_base_mois)
        : null;
    if (salaireBaseMois && salaireBaseMois > 0 && smig.montantMois) {
      coeff = roundCoeff(salaireBaseMois / smig.montantMois);
    } else if (
      salaireBaseJour &&
      salaireBaseJour > 0 &&
      smig.montantJourEffectif
    ) {
      coeff = roundCoeff(salaireBaseJour / smig.montantJourEffectif);
    }
  }

  if (!classification || !echelon) {
    return NextResponse.json(
      { erreur: "Classification et échelon requis." },
      { status: 400 }
    );
  }
  if (!(coeff > 0)) {
    return NextResponse.json(
      {
        erreur:
          "Indiquer un coefficient SMIG > 0 (ex. 1 = SMIG, 1,5 = 1,5× SMIG).",
      },
      { status: 400 }
    );
  }
  coeff = roundCoeff(coeff);
  const { baseJour, baseMois } = salairesDepuisCoeff(coeff, smig);
  if (
    !forcerSousSmig &&
    estSousSmig({ coeffSmig: coeff, baseJour, baseMois, smig })
  ) {
    return NextResponse.json(
      {
        erreur:
          "Échelon sous le SMIG (coefficient < 1). Corrigez le coefficient ou cochez l’exception RH explicitement.",
        code: "SOUS_SMIG",
      },
      { status: 400 }
    );
  }

  try {
    const res = await query(
      `INSERT INTO rh_bareme (
         classification, echelon, libelle, coeff_smig,
         salaire_base_jour, salaire_base_mois
       ) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (livre, classification, echelon) DO UPDATE SET
         libelle = EXCLUDED.libelle,
         coeff_smig = EXCLUDED.coeff_smig,
         salaire_base_jour = EXCLUDED.salaire_base_jour,
         salaire_base_mois = EXCLUDED.salaire_base_mois,
         actif = TRUE,
         modifie_le = NOW()
       RETURNING ${BAREME_RETURNING}`,
      [
        classification,
        echelon,
        libelle || `${classification}${echelon}`,
        coeff,
        baseJour,
        baseMois,
      ]
    );
    return NextResponse.json({ echelon: res.rows[0], smig }, { status: 201 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    return NextResponse.json({ erreur: msg }, { status: 400 });
  }
}
