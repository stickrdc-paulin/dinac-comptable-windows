import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canValiderPaie, canWriteRh } from "@/lib/roles";
import { query } from "@/lib/db";
import { refusLiaisonSalaire, refusPieceSalaireUsd } from "@/lib/rh-paie-rdc";
import { assertProjetEcritureAutorise } from "@/lib/droits-projets";
import { refusPaiementsMelanges } from "@/lib/rh-personnel";

/**
 * Rattache des paiements RH validés à une écriture déjà saisie
 * dans le journal unique. Ne crée aucune pièce.
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteRh(user.role) || !canValiderPaie(user.role)) {
    return NextResponse.json(
      {
        erreur:
          "Lier l’écriture et marquer le salaire payé est réservé à l’ordonnateur et au validateur.",
      },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  const ids: string[] = Array.isArray(body?.paiementIds)
    ? body.paiementIds.map((x: unknown) => String(x))
    : [];
  const ecritureId = String(body?.ecritureId || "").trim();
  if (!ids.length || !ecritureId) {
    return NextResponse.json(
      { erreur: "Paiements et identifiant d’écriture requis." },
      { status: 400 }
    );
  }

  const piece = await query<{
    id: string;
    numero: number;
    date_ecriture: string;
    total_debit: string;
    total_641: string;
    total_421: string;
  }>(
    `SELECT e.id, e.numero, e.date_ecriture::text,
            COALESCE(SUM(l.debit), 0)::text AS total_debit,
            COALESCE(SUM(
              CASE WHEN c.numero LIKE '641%' THEN l.debit - l.credit ELSE 0 END
            ), 0)::text AS total_641,
            COALESCE(SUM(
              CASE WHEN c.numero LIKE '421%' THEN l.debit ELSE 0 END
            ), 0)::text AS total_421
     FROM ecritures e
     LEFT JOIN lignes_ecriture l ON l.ecriture_id = e.id
     LEFT JOIN comptes c ON c.id = l.compte_id
     WHERE e.id = $1
     GROUP BY e.id`,
    [ecritureId]
  );
  if (!piece.rows[0]) {
    return NextResponse.json(
      { erreur: "Écriture introuvable. Saisissez-la d’abord dans le journal." },
      { status: 404 }
    );
  }

  const lignesPiece = await query<{
    numero: string;
    classe: number;
    devise: string;
    debit: string;
    credit: string;
    axe_projet_id: string | null;
    budget_ligne_id: string | null;
  }>(
    `SELECT c.numero, c.classe, COALESCE(NULLIF(TRIM(l.devise), ''), 'CDF') AS devise,
            l.debit::text, l.credit::text,
            l.axe_projet_id::text, l.budget_ligne_id::text
     FROM lignes_ecriture l
     JOIN comptes c ON c.id = l.compte_id
     WHERE l.ecriture_id = $1`,
    [ecritureId]
  );
  const rows = await query<{
    id: string;
    libelle: string;
    montant: string;
    statut: string;
    ecriture_id: string | null;
    periode: string;
    type_element: string;
    devise: string;
    axe_projet_id: string | null;
  }>(
    `SELECT p.id, p.libelle, p.montant::text, p.statut, p.ecriture_id, p.periode, p.type_element,
            COALESCE(p.devise, a.devise, 'CDF') AS devise,
            a.axe_projet_id::text AS axe_projet_id
     FROM rh_paiements p
     JOIN rh_agents a ON a.id = p.agent_id
     WHERE p.id = ANY($1::uuid[])`,
    [ids]
  );
  if (rows.rows.length !== ids.length) {
    return NextResponse.json(
      { erreur: "Un paiement est introuvable." },
      { status: 404 }
    );
  }
  const refusMelange = refusPaiementsMelanges(
    rows.rows.map((r) => r.axe_projet_id)
  );
  if (refusMelange) {
    return NextResponse.json({ erreur: refusMelange }, { status: 400 });
  }
  if (rows.rows.some((r) => r.axe_projet_id)) {
    try {
      await assertProjetEcritureAutorise(
        user.id,
        lignesPiece.rows.map((l) => l.axe_projet_id)
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Projet non autorisé pour ce compte.";
      return NextResponse.json({ erreur: msg }, { status: 403 });
    }
  }
  for (const r of rows.rows) {
    if (r.statut !== "valide") {
      return NextResponse.json(
        { erreur: `Le paiement « ${r.libelle} » n’est pas au statut Validé.` },
        { status: 400 }
      );
    }
    if (r.type_element === "salaire") {
      const b = await query<{
        statut: string;
        net_a_payer: string;
        snapshot: {
          netPaiementUsd?: number | null;
          residuPaiementCdf?: number | null;
        } | null;
      }>(
        `SELECT statut, net_a_payer::text, snapshot FROM rh_bulletins
         WHERE paiement_id = $1 OR (agent_id = (SELECT agent_id FROM rh_paiements WHERE id = $1) AND periode = $2)
         ORDER BY valide_le DESC NULLS LAST LIMIT 1`,
        [r.id, r.periode]
      );
      if (!b.rows[0] || (b.rows[0].statut !== "valide" && b.rows[0].statut !== "paye")) {
        return NextResponse.json(
          { erreur: `Bulletin du salaire « ${r.libelle} » non validé.` },
          { status: 400 }
        );
      }
      const netAttendu =
        r.devise === "USD" && b.rows[0].snapshot?.netPaiementUsd != null
          ? Number(b.rows[0].snapshot.netPaiementUsd)
          : Number(b.rows[0].net_a_payer);
      if (Math.abs(netAttendu - Number(r.montant)) > 0.009) {
        return NextResponse.json(
          {
            erreur: `Le montant du paiement « ${r.libelle} » ne correspond pas au net du bulletin.`,
          },
          { status: 400 }
        );
      }
    }
    if (r.ecriture_id) {
      return NextResponse.json(
        { erreur: `Le paiement « ${r.libelle} » est déjà lié à une écriture.` },
        { status: 400 }
      );
    }
    const refus = refusLiaisonSalaire({
      devisePaiement: r.devise,
      projetFiche: r.axe_projet_id,
      lignes: lignesPiece.rows.map((l) => ({
        numero: l.numero,
        classe: Number(l.classe || 0),
        devise: l.devise,
        axeProjetId: l.axe_projet_id,
        budgetLigneId: l.budget_ligne_id,
      })),
    });
    if (refus) {
      return NextResponse.json({ erreur: refus }, { status: 400 });
    }
  }

  const total = rows.rows.reduce((s, r) => s + Number(r.montant), 0);
  const salairesUsd = rows.rows.filter(
    (r) => r.type_element === "salaire" && r.devise === "USD"
  );
  if (salairesUsd.length === rows.rows.length && salairesUsd.length > 0) {
    let netCdf = 0;
    let montantUsd = 0;
    let residuCdf = 0;
    for (const r of salairesUsd) {
      const b = await query<{
        net_a_payer: string;
        snapshot: {
          netPaiementUsd?: number | null;
          residuPaiementCdf?: number | null;
        } | null;
      }>(
        `SELECT net_a_payer::text, snapshot FROM rh_bulletins
         WHERE paiement_id = $1 OR (agent_id = (SELECT agent_id FROM rh_paiements WHERE id = $1) AND periode = $2)
         ORDER BY valide_le DESC NULLS LAST LIMIT 1`,
        [r.id, r.periode]
      );
      netCdf += Number(b.rows[0]?.net_a_payer || 0);
      montantUsd += Number(r.montant || 0);
      residuCdf += Number(b.rows[0]?.snapshot?.residuPaiementCdf || 0);
    }
    const debit421Cdf = lignesPiece.rows
      .filter(
        (l) =>
          String(l.numero || "").startsWith("421") &&
          String(l.devise || "CDF").toUpperCase() !== "USD"
      )
      .reduce((s, l) => s + Number(l.debit || 0), 0);
    const sortie = (devise: "USD" | "CDF") =>
      lignesPiece.rows
        .filter(
          (l) =>
            (Number(l.classe) === 5 || String(l.numero || "").startsWith("5")) &&
            (String(l.devise || "CDF").toUpperCase() === "USD" ? "USD" : "CDF") ===
              devise
        )
        .reduce((s, l) => s + Number(l.credit || 0), 0);
    const refusPiece = refusPieceSalaireUsd({
      netCdf,
      montantUsd,
      residuCdf,
      debit421Cdf,
      sortieTresoUsd: sortie("USD"),
      sortieTresoCdf: sortie("CDF"),
    });
    if (refusPiece) {
      return NextResponse.json({ erreur: refusPiece }, { status: 400 });
    }
  } else {
    const charge = Number(piece.rows[0].total_641);
    const netDu = Number(piece.rows[0].total_421);
    const debit = Number(piece.rows[0].total_debit);
    const montantPiece =
      Math.abs(netDu) > 0.009
        ? netDu
        : Math.abs(charge) > 0.009
          ? charge
          : debit;
    if (Math.abs(montantPiece - total) > 0.009) {
      return NextResponse.json(
        {
          erreur: `Le montant de l’écriture (${montantPiece}) ne correspond pas au total des nets (${total}).`,
        },
        { status: 400 }
      );
    }
  }

  await query(
    `UPDATE rh_paiements
     SET statut = 'paye',
         ecriture_id = $2,
         date_paiement = $3::date,
         modifie_le = NOW()
     WHERE id = ANY($1::uuid[])`,
    [ids, piece.rows[0].id, piece.rows[0].date_ecriture]
  );
  await query(
    `UPDATE rh_bulletins SET statut = 'paye', modifie_le = NOW()
     WHERE paiement_id = ANY($1::uuid[]) AND statut = 'valide'`,
    [ids]
  );

  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
     VALUES ($1, 'liaison', 'rh_paiement', $2, $3::jsonb)`,
    [
      user.id,
      piece.rows[0].id,
      JSON.stringify({
        paiementIds: ids,
        total,
        periode: rows.rows[0].periode,
        numero: piece.rows[0].numero,
      }),
    ]
  );

  return NextResponse.json({
    ecriture: { id: piece.rows[0].id, numero: piece.rows[0].numero },
    total,
    paiements: ids.length,
  });
}
