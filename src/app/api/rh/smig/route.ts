import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteRh } from "@/lib/roles";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { normalizeDevise } from "@/lib/currency";
import {
  coeffDepuisMontantsAbsolus,
  isSmigDefined,
  salairesDepuisCoeff,
} from "@/lib/rh-smig";
import {
  loadSmigFromDb,
  upgradeAgentsSousSmig,
} from "@/lib/rh-smig-upgrade";

/**
 * Convertit les échelons en montants absolus (sans coeff) vers coeff × SMIG,
 * puis recalcule les bases. Les échelons déjà en coeff sont seulement
 * recalculés si le SMIG change.
 */
async function migrerOuRecalculerBareme() {
  const smig = await loadSmigFromDb();
  if (!isSmigDefined(smig)) {
    return { convertis: 0, recalcules: 0, details: [] as string[] };
  }
  const rows = await query<{
    id: string;
    classification: string;
    echelon: string;
    coeff_smig: string | null;
    salaire_base_jour: string | null;
    salaire_base_mois: string | null;
  }>(
    `SELECT id, classification, echelon, coeff_smig::text,
            salaire_base_jour::text, salaire_base_mois::text
     FROM rh_bareme WHERE actif = TRUE`
  );

  let convertis = 0;
  let recalcules = 0;
  const details: string[] = [];

  for (const r of rows.rows) {
    let coeff =
      r.coeff_smig != null && Number(r.coeff_smig) > 0
        ? Number(r.coeff_smig)
        : null;
    const label = `${r.classification}${r.echelon}`;
    if (coeff == null) {
      coeff = coeffDepuisMontantsAbsolus({
        baseJour: r.salaire_base_jour ? Number(r.salaire_base_jour) : null,
        baseMois: r.salaire_base_mois ? Number(r.salaire_base_mois) : null,
        smig,
      });
      if (coeff == null) continue;
      // Plancher coeff ≥ 1
      if (coeff + 0.0001 < 1) coeff = 1;
      convertis += 1;
      details.push(`${label}: absolu → coeff ${coeff}`);
    } else {
      if (coeff + 0.0001 < 1) {
        coeff = 1;
        details.push(`${label}: coeff remonté à 1× SMIG`);
      }
      recalcules += 1;
    }
    const { baseJour, baseMois } = salairesDepuisCoeff(coeff, smig);
    await query(
      `UPDATE rh_bareme
       SET coeff_smig = $2,
           salaire_base_jour = $3,
           salaire_base_mois = $4,
           modifie_le = NOW()
       WHERE id = $1`,
      [r.id, coeff, baseJour, baseMois]
    );
  }
  return { convertis, recalcules, details };
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureSycebnlSchema();
  const smig = await loadSmigFromDb();
  return NextResponse.json({ smig });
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
  const devise = normalizeDevise(body?.devise || "CDF");
  const notes = body?.notes != null ? String(body.notes).trim() : null;
  const convertirBareme =
    body?.convertirBareme !== false && body?.convertir_bareme !== false;
  const upgradeAgents =
    body?.upgradeAgents !== false && body?.upgrade_agents !== false;

  const hasMois =
    body?.montantMois !== undefined || body?.montant_mois !== undefined;
  const hasJour =
    body?.montantJour !== undefined || body?.montant_jour !== undefined;
  const hasHeure =
    body?.montantHeure !== undefined || body?.montant_heure !== undefined;

  const montantMois = hasMois
    ? Number(body?.montantMois ?? body?.montant_mois)
    : undefined;
  const montantJour = hasJour
    ? Number(body?.montantJour ?? body?.montant_jour)
    : undefined;
  const montantHeure = hasHeure
    ? Number(body?.montantHeure ?? body?.montant_heure)
    : undefined;

  if (!hasMois && !hasJour && !hasHeure) {
    return NextResponse.json(
      { erreur: "Indiquer le SMIG mensuel, journalier et/ou horaire." },
      { status: 400 }
    );
  }
  if (hasMois && montantMois != null && !(montantMois >= 0)) {
    return NextResponse.json(
      { erreur: "SMIG mensuel invalide." },
      { status: 400 }
    );
  }
  if (hasJour && montantJour != null && !(montantJour >= 0)) {
    return NextResponse.json(
      { erreur: "SMIG journalier invalide." },
      { status: 400 }
    );
  }
  if (hasHeure && montantHeure != null && !(montantHeure >= 0)) {
    return NextResponse.json(
      { erreur: "SMIG horaire invalide." },
      { status: 400 }
    );
  }

  try {
    if (hasMois) {
      const val = montantMois != null && montantMois > 0 ? montantMois : null;
      await query(
        `INSERT INTO rh_parametres (cle, libelle, valeur_num, devise, notes, modifie_le)
         VALUES ('smig_mois', 'SMIG mensuel', $1, $2, $3, NOW())
         ON CONFLICT (cle) DO UPDATE SET
           valeur_num = EXCLUDED.valeur_num,
           devise = EXCLUDED.devise,
           notes = COALESCE(EXCLUDED.notes, rh_parametres.notes),
           modifie_le = NOW()`,
        [val, devise, notes]
      );
    }
    if (hasJour) {
      const val = montantJour != null && montantJour > 0 ? montantJour : null;
      await query(
        `INSERT INTO rh_parametres (cle, libelle, valeur_num, devise, notes, modifie_le)
         VALUES ('smig_jour', 'SMIG journalier', $1, $2, $3, NOW())
         ON CONFLICT (cle) DO UPDATE SET
           valeur_num = EXCLUDED.valeur_num,
           devise = EXCLUDED.devise,
           notes = COALESCE(EXCLUDED.notes, rh_parametres.notes),
           modifie_le = NOW()`,
        [val, devise, notes]
      );
    }
    if (hasHeure) {
      const val = montantHeure != null && montantHeure > 0 ? montantHeure : null;
      await query(
        `INSERT INTO rh_parametres (cle, libelle, valeur_num, devise, notes, modifie_le)
         VALUES ('smig_heure', 'SMIG horaire', $1, $2, $3, NOW())
         ON CONFLICT (cle) DO UPDATE SET
           valeur_num = EXCLUDED.valeur_num,
           devise = EXCLUDED.devise,
           notes = COALESCE(EXCLUDED.notes, rh_parametres.notes),
           modifie_le = NOW()`,
        [val, devise, notes]
      );
    }

    const smig = await loadSmigFromDb();
    let migration = { convertis: 0, recalcules: 0, details: [] as string[] };
    if (convertirBareme && isSmigDefined(smig)) {
      migration = await migrerOuRecalculerBareme();
    }
    let agentsUpgrade = { corriges: 0, details: [] as unknown[] };
    if (upgradeAgents && isSmigDefined(smig)) {
      agentsUpgrade = await upgradeAgentsSousSmig(smig);
    }
    return NextResponse.json(
      {
        smig,
        migration,
        agentsUpgrade: {
          corriges: agentsUpgrade.corriges,
          details: agentsUpgrade.details,
        },
      },
      { status: 200 }
    );
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    return NextResponse.json({ erreur: msg }, { status: 400 });
  }
}
