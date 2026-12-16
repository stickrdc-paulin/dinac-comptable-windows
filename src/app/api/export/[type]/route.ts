import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getBalance, getEtatParClasses, toCsv } from "@/lib/accounting";
import { exportBilanCsv, getBilanSycebnl } from "@/lib/bilan";
import { getExerciceCourant } from "@/lib/exercice";
import { query } from "@/lib/db";

export async function GET(
  req: Request,
  ctx: { params: Promise<{ type: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  const { type } = await ctx.params;
  const sp = new URL(req.url).searchParams;
  const debut = sp.get("debut") || undefined;
  const fin = sp.get("fin") || undefined;
  const exercice = await getExerciceCourant();

  let filename = "export.csv";
  let csv = "";

  if (type === "comptes") {
    const res = await query<{
      numero: string;
      libelle: string;
      classe: number;
      type_compte: string;
      sens_solde: string;
      actif: boolean;
    }>(`SELECT numero, libelle, classe, type_compte, sens_solde, actif FROM comptes ORDER BY numero`);
    csv = toCsv(
      ["numero", "libelle", "classe", "type", "sens", "actif"],
      res.rows.map((r) => [
        r.numero,
        r.libelle,
        r.classe,
        r.type_compte,
        r.sens_solde,
        r.actif ? "oui" : "non",
      ])
    );
    filename = "comptes.csv";
  } else if (type === "ecritures") {
    const res = await query<{
      date_ecriture: string;
      journal: string;
      numero: number;
      piece: string | null;
      libelle: string;
      compte: string;
      debit: string;
      credit: string;
    }>(
      `SELECT e.date_ecriture::text, j.code AS journal, e.numero, e.piece, e.libelle,
              c.numero AS compte, l.debit::text, l.credit::text
       FROM lignes_ecriture l
       JOIN ecritures e ON e.id = l.ecriture_id
       JOIN journaux j ON j.id = e.journal_id
       JOIN comptes c ON c.id = l.compte_id
       WHERE ($1::date IS NULL OR e.date_ecriture >= $1::date)
         AND ($2::date IS NULL OR e.date_ecriture <= $2::date)
         AND ($3::uuid IS NULL OR e.exercice_id = $3)
       ORDER BY e.date_ecriture, j.code, e.numero, l.id`,
      [debut || null, fin || null, exercice?.id || null]
    );
    csv = toCsv(
      ["date", "journal", "numero", "piece", "libelle", "compte", "debit", "credit"],
      res.rows.map((r) => [
        r.date_ecriture,
        r.journal,
        r.numero,
        r.piece,
        r.libelle,
        r.compte,
        r.debit,
        r.credit,
      ])
    );
    filename = "ecritures.csv";
  } else if (type === "bilan") {
    const bilan = await getBilanSycebnl({
      dateDebut: debut || exercice?.dateDebut,
      dateFin: fin || exercice?.dateFin,
      exerciceId: exercice?.id,
    });
    csv = exportBilanCsv(bilan);
    filename = "bilan-sycebnl.csv";
  } else if (type === "cdr" || type === "emplois-ressources") {
    const etat = await getEtatParClasses({
      classes: [6, 7],
      dateDebut: debut || exercice?.dateDebut,
      dateFin: fin || exercice?.dateFin,
      exerciceId: exercice?.id,
    });
    const lignes = etat.rows;
    const charges = lignes
      .filter((r) => Number(r.classe) === 6)
      .reduce(
        (s, r) => s + (Number(r.total_debit) - Number(r.total_credit)),
        0
      );
    const produits = lignes
      .filter((r) => Number(r.classe) === 7)
      .reduce(
        (s, r) => s + (Number(r.total_credit) - Number(r.total_debit)),
        0
      );
    const resultat = Math.round((produits - charges) * 100) / 100;
    const labelEmplois =
      type === "emplois-ressources" ? "emplois" : "charges";
    const labelRessources =
      type === "emplois-ressources" ? "ressources" : "produits";
    const labelSolde =
      type === "emplois-ressources"
        ? "solde_ressources_moins_emplois"
        : "resultat_produits_moins_charges";
    const lines = [
      "etat;cote;numero;libelle;montant",
      `${type};${labelEmplois};;;${Math.round(charges * 100) / 100}`,
      `${type};${labelRessources};;;${Math.round(produits * 100) / 100}`,
      `${type};${labelSolde};;;${resultat}`,
    ];
    for (const r of lignes) {
      const cote = Number(r.classe) === 6 ? labelEmplois : labelRessources;
      const montant =
        Number(r.classe) === 6
          ? Number(r.total_debit) - Number(r.total_credit)
          : Number(r.total_credit) - Number(r.total_debit);
      lines.push(
        `${type};${cote};${r.numero};${r.libelle};${Math.round(montant * 100) / 100}`
      );
    }
    csv = lines.join("\n");
    filename =
      type === "emplois-ressources"
        ? "emplois-ressources-sycebnl.csv"
        : "cdr-compte-de-resultat.csv";
  } else if (type === "balance") {
    const bal = await getBalance({
      dateDebut: debut || exercice?.dateDebut,
      dateFin: fin || exercice?.dateFin,
      exerciceId: exercice?.id,
    });
    csv = toCsv(
      [
        "compte",
        "libelle",
        "debit",
        "credit",
        "solde_debiteur",
        "solde_crediteur",
      ],
      bal.rows.map((r) => {
        const d = Number(r.total_debit);
        const c = Number(r.total_credit);
        const sd = d - c;
        const sc = c - d;
        return [
          r.numero,
          r.libelle,
          r.total_debit,
          r.total_credit,
          sd > 0 ? sd.toFixed(2) : "0.00",
          sc > 0 ? sc.toFixed(2) : "0.00",
        ];
      })
    );
    filename = "balance.csv";
  } else if (type === "tiers") {
    const res = await query<{
      code: string;
      nom: string;
      type_tiers: string;
      compte: string | null;
      actif: boolean;
    }>(
      `SELECT t.code, t.nom, t.type_tiers, c.numero AS compte, t.actif
       FROM tiers t
       LEFT JOIN comptes c ON c.id = t.compte_id
       ORDER BY t.code`
    );
    csv = toCsv(
      ["code", "nom", "type", "compte_collectif", "actif"],
      res.rows.map((r) => [
        r.code,
        r.nom,
        r.type_tiers,
        r.compte,
        r.actif ? "oui" : "non",
      ])
    );
    filename = "tiers.csv";
  } else if (type === "audit") {
    const res = await query<{
      cree_le: string;
      login: string | null;
      action: string;
      entite: string;
      entite_id: string | null;
    }>(
      `SELECT a.cree_le::text, u.login, a.action, a.entite, a.entite_id
       FROM journal_audit a
       LEFT JOIN utilisateurs u ON u.id = a.utilisateur_id
       ORDER BY a.id DESC
       LIMIT 2000`
    );
    csv = toCsv(
      ["date", "utilisateur", "action", "entite", "entite_id"],
      res.rows.map((r) => [
        r.cree_le,
        r.login,
        r.action,
        r.entite,
        r.entite_id,
      ])
    );
    filename = "audit.csv";
  } else {
    return NextResponse.json({ erreur: "Type d'export inconnu." }, { status: 404 });
  }

  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, detail)
     VALUES ($1, 'export', $2, $3::jsonb)`,
    [user.id, type, JSON.stringify({ filename })]
  );

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
