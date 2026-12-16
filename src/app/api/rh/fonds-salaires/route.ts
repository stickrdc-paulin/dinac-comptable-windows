import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { buildRhComptesFromParams } from "@/lib/rh-comptes";
import { isCompteTresorerieDisponible } from "@/lib/fonds-prealables";
import { roundMoney } from "@/lib/currency";

/** Solde disponible du compte trésorerie salaires (paramètre RH). */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureSycebnlSchema();

  const url = new URL(req.url);
  const totalNet = Number(url.searchParams.get("totalNet") || 0);

  const params = await query<{ cle: string; valeur_texte: string | null }>(
    `SELECT cle, valeur_texte FROM rh_parametres
     WHERE cle = 'compte_tresorerie_salaires'`
  );
  const comptes = buildRhComptesFromParams(params.rows);
  const compteId = comptes.compteTresorerieSalairesId;

  if (!compteId) {
    return NextResponse.json({
      configure: false,
      fondsOk: false,
      message:
        "Compte trésorerie salaires non configuré — Paramètres RH.",
      solde: null,
      totalNet: totalNet > 0 ? roundMoney(totalNet) : null,
      manque: null,
      compte: null,
    });
  }

  const exercice = await query<{ id: string }>(
    `SELECT id FROM exercices WHERE cloture = FALSE ORDER BY date_debut DESC LIMIT 1`
  );
  const exerciceId = exercice.rows[0]?.id || null;

  const res = await query<{
    id: string;
    numero: string;
    libelle: string;
    classe: number;
    sens_solde: string;
    solde: string;
  }>(
    `SELECT c.id, c.numero, c.libelle, c.classe,
            COALESCE(c.sens_solde, 'debiteur') AS sens_solde,
            (
              CASE
                WHEN LOWER(COALESCE(c.sens_solde, 'debiteur')) = 'crediteur'
                THEN COALESCE(SUM(CASE WHEN e.id IS NULL THEN 0 ELSE l.credit END), 0)
                   - COALESCE(SUM(CASE WHEN e.id IS NULL THEN 0 ELSE l.debit END), 0)
                ELSE COALESCE(SUM(CASE WHEN e.id IS NULL THEN 0 ELSE l.debit END), 0)
                   - COALESCE(SUM(CASE WHEN e.id IS NULL THEN 0 ELSE l.credit END), 0)
              END
            )::text AS solde
     FROM comptes c
     LEFT JOIN lignes_ecriture l ON l.compte_id = c.id
     LEFT JOIN ecritures e
       ON e.id = l.ecriture_id
      AND ($2::uuid IS NULL OR e.exercice_id = $2)
     WHERE c.id = $1 AND c.actif = TRUE
     GROUP BY c.id, c.numero, c.libelle, c.classe, c.sens_solde`,
    [compteId, exerciceId]
  );

  if (!res.rows[0]) {
    return NextResponse.json({
      configure: true,
      fondsOk: false,
      message: "Compte trésorerie salaires introuvable ou inactif.",
      solde: 0,
      totalNet: totalNet > 0 ? roundMoney(totalNet) : null,
      manque: totalNet > 0 ? roundMoney(totalNet) : null,
      compte: null,
    });
  }

  const c = res.rows[0];
  if (
    !isCompteTresorerieDisponible({
      id: c.id,
      numero: c.numero,
      classe: Number(c.classe),
      sens_solde: c.sens_solde,
    })
  ) {
    return NextResponse.json({
      configure: true,
      fondsOk: false,
      message:
        "Le compte paramétré n’est pas une trésorerie (classe 5) — corrigez Paramètres RH.",
      solde: Number(c.solde || 0),
      totalNet: totalNet > 0 ? roundMoney(totalNet) : null,
      manque: null,
      compte: { id: c.id, numero: c.numero, libelle: c.libelle },
    });
  }

  const solde = roundMoney(Number(c.solde || 0));
  const besoin = totalNet > 0 ? roundMoney(totalNet) : null;
  const fondsOk = besoin == null ? solde >= 0 : solde + 0.009 >= besoin;
  const manque =
    besoin != null && !fondsOk ? roundMoney(besoin - solde) : null;

  return NextResponse.json({
    configure: true,
    fondsOk,
    message: fondsOk
      ? besoin != null
        ? `Fonds disponibles : ${solde.toFixed(2)} ≥ total net ${besoin.toFixed(2)}.`
        : `Solde trésorerie salaires : ${solde.toFixed(2)}.`
      : `Fonds insuffisants : disponible ${solde.toFixed(2)}, besoin ${besoin?.toFixed(2)} (manque ${manque?.toFixed(2)}).`,
    solde,
    totalNet: besoin,
    manque,
    compte: { id: c.id, numero: c.numero, libelle: c.libelle },
  });
}
