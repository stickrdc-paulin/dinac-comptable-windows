import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { isCompteTresorerieDisponible } from "@/lib/fonds-prealables";

/** Soldes disponibles des comptes de trésorerie (pour UX saisie). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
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
    devise: string;
    solde: string;
  }>(
    `SELECT c.id, c.numero, c.libelle, c.classe,
            COALESCE(c.sens_solde, 'debiteur') AS sens_solde,
            COALESCE(c.devise, 'CDF') AS devise,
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
      AND ($1::uuid IS NULL OR e.exercice_id = $1)
     WHERE c.actif = TRUE AND c.classe = 5
     GROUP BY c.id, c.numero, c.libelle, c.classe, c.sens_solde, c.devise
     ORDER BY c.numero`,
    [exerciceId]
  );

  const soldes = res.rows
    .filter((c) =>
      isCompteTresorerieDisponible({
        id: c.id,
        numero: c.numero,
        classe: Number(c.classe),
        sens_solde: c.sens_solde,
      })
    )
    .map((c) => ({
      compteId: c.id,
      numero: c.numero,
      libelle: c.libelle,
      devise: c.devise,
      solde: Number(c.solde || 0),
    }));

  return NextResponse.json({ soldes });
}
