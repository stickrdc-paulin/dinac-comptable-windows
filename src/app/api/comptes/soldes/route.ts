import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { normalizeDevise } from "@/lib/currency";
import {
  idsProjetsRestriction,
  sqlLigneProjetAutorise,
} from "@/lib/droits-projets";

/** Soldes actuels des comptes saisissables, **par devise native**. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }

  const exercice = await query<{ id: string }>(
    `SELECT id FROM exercices_livre WHERE cloture = FALSE ORDER BY date_debut DESC LIMIT 1`
  );
  const exerciceId = exercice.rows[0]?.id || null;
  const projetsAutorises = await idsProjetsRestriction();

  const res = await query<{
    id: string;
    numero: string;
    libelle: string;
    classe: number;
    sens_solde: string;
    devise_ligne: string;
    solde: string;
  }>(
    `SELECT c.id, c.numero, c.libelle, c.classe,
            COALESCE(c.sens_solde, 'debiteur') AS sens_solde,
            COALESCE(NULLIF(l.devise, ''), 'CDF') AS devise_ligne,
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
     LEFT JOIN lignes_ecriture l
       ON l.compte_id = c.id
      AND ${sqlLigneProjetAutorise("l", 2)}
     LEFT JOIN ecritures e
       ON e.id = l.ecriture_id
      AND ($1::uuid IS NULL OR e.exercice_id = $1)
      AND (
        c.classe <> 5
        OR COALESCE(e.piece, '') NOT LIKE 'REEVAL-%'
      )
     WHERE c.actif = TRUE
       AND COALESCE(c.autorise_saisie, TRUE) = TRUE
     GROUP BY c.id, c.numero, c.libelle, c.classe, c.sens_solde,
              COALESCE(NULLIF(l.devise, ''), 'CDF')
     ORDER BY c.numero`,
    [exerciceId, projetsAutorises]
  );

  const historiques = await query<{
    id: string;
    usd: string;
    cv: string;
  }>(
    `SELECT c.id,
            COALESCE(SUM(CASE
              WHEN e.id IS NULL THEN 0
              WHEN UPPER(COALESCE(NULLIF(l.devise, ''), 'CDF')) = 'USD'
              THEN l.debit - l.credit ELSE 0 END), 0)::text AS usd,
            COALESCE(SUM(CASE WHEN e.id IS NULL THEN 0
              ELSE (l.debit - l.credit) * COALESCE(NULLIF(l.taux_cdf, 0), 1) END), 0)::text AS cv
     FROM comptes c
     LEFT JOIN lignes_ecriture l
       ON l.compte_id = c.id
      AND ${sqlLigneProjetAutorise("l", 2)}
     LEFT JOIN ecritures e
       ON e.id = l.ecriture_id
      AND ($1::uuid IS NULL OR e.exercice_id = $1)
      AND COALESCE(e.piece, '') NOT LIKE 'REEVAL-%'
     WHERE c.actif = TRUE
       AND COALESCE(c.autorise_saisie, TRUE) = TRUE
     GROUP BY c.id`,
    [exerciceId, projetsAutorises]
  );
  const historiqueParId = new Map(
    historiques.rows.map((r) => [
      r.id,
      {
        usdDebitMoinsCredit: Number(r.usd || 0),
        contrevaleurDebitMoinsCredit: Number(r.cv || 0),
      },
    ])
  );

  const byId = new Map<
    string,
    {
      compteId: string;
      numero: string;
      libelle: string;
      devise: string;
      solde: number;
      soldeCdf: number;
      soldeUsd: number;
      sensSolde: string;
      usdDebitMoinsCredit: number;
      contrevaleurDebitMoinsCredit: number;
    }
  >();

  for (const c of res.rows) {
    const hist = historiqueParId.get(c.id);
    const cur = byId.get(c.id) || {
      compteId: c.id,
      numero: c.numero,
      libelle: c.libelle,
      devise: "MULTI",
      solde: 0,
      soldeCdf: 0,
      soldeUsd: 0,
      sensSolde: c.sens_solde,
      usdDebitMoinsCredit: hist?.usdDebitMoinsCredit || 0,
      contrevaleurDebitMoinsCredit: hist?.contrevaleurDebitMoinsCredit || 0,
    };
    const d = normalizeDevise(c.devise_ligne);
    const s = Number(c.solde || 0);
    if (d === "USD") cur.soldeUsd = s;
    else cur.soldeCdf = s;
    byId.set(c.id, cur);
  }

  const soldes = [...byId.values()].map((c) => ({
    ...c,
    // Compat : ancien champ = solde CDF (ne plus mélanger les devises).
    solde: c.soldeCdf,
  }));

  return NextResponse.json({ soldes });
}
