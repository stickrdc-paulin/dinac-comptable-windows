import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteBanque } from "@/lib/roles";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { proposerRapprochementBancaire } from "@/lib/rapprochement-bancaire";

async function charger(compteBancaireId: string) {
  await ensureSycebnlSchema();
  const banque = await query<{ id: string; compte_id: string | null }>(
    `SELECT id, compte_id FROM comptes_bancaires WHERE id = $1`,
    [compteBancaireId]
  );
  if (!banque.rows[0]?.compte_id) {
    return { releves: [], lignes: [] };
  }
  const [releves, lignes] = await Promise.all([
    query<{
      id: string;
      date_operation: string;
      libelle: string;
      montant: string;
      devise: string | null;
      pointe: boolean;
    }>(
      `SELECT id, date_operation::text, libelle, montant::text, devise, COALESCE(pointe, FALSE) AS pointe
       FROM releves_bancaires
       WHERE compte_bancaire_id = $1
       ORDER BY date_operation, id`,
      [compteBancaireId]
    ),
    query<{
      id: string;
      date_ecriture: string;
      libelle: string;
      debit: string;
      credit: string;
      devise: string;
      pointe: boolean;
    }>(
      `SELECT l.id, e.date_ecriture::text, COALESCE(l.libelle, e.libelle) AS libelle,
              l.debit::text, l.credit::text,
              COALESCE(NULLIF(l.devise, ''), 'CDF') AS devise,
              COALESCE(l.pointe, FALSE) AS pointe
       FROM lignes_ecriture l
       JOIN ecritures e ON e.id = l.ecriture_id
       WHERE l.compte_id = $1`,
      [banque.rows[0].compte_id]
    ),
  ]);
  return {
    releves: releves.rows.map((r) => ({
      id: r.id,
      date: r.date_operation,
      libelle: r.libelle,
      montant: Number(r.montant || 0),
      devise: r.devise,
      pointe: r.pointe,
    })),
    lignes: lignes.rows.map((l) => ({
      id: l.id,
      date: l.date_ecriture,
      libelle: l.libelle,
      debit: Number(l.debit || 0),
      credit: Number(l.credit || 0),
      devise: l.devise,
      pointe: l.pointe,
    })),
  };
}

export async function GET(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  const compte = String(new URL(req.url).searchParams.get("compte") || "").trim();
  if (!compte) {
    return NextResponse.json({ erreur: "Compte bancaire manquant." }, { status: 400 });
  }
  const data = await charger(compte);
  const propositions = proposerRapprochementBancaire(data.releves, data.lignes);
  return NextResponse.json({
    propositions,
    rienPointe: true,
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteBanque(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  const body = (await req.json().catch(() => null)) as {
    compte?: string;
    propositions?: { releveId?: string; ligneId?: string }[];
  } | null;
  const compte = String(body?.compte || "").trim();
  const demandees = Array.isArray(body?.propositions) ? body.propositions : [];
  if (!compte || demandees.length === 0) {
    return NextResponse.json({ erreur: "Aucun rapprochement à pointer." }, { status: 400 });
  }
  const data = await charger(compte);
  const encore = proposerRapprochementBancaire(data.releves, data.lignes);
  const ok = new Set(encore.map((p) => `${p.releveId}|${p.ligneId}`));
  const retenues = demandees.filter((p) =>
    ok.has(`${String(p.releveId || "")}|${String(p.ligneId || "")}`)
  );
  if (retenues.length === 0) {
    return NextResponse.json(
      { erreur: "Ces rapprochements ne sont plus proposés." },
      { status: 400 }
    );
  }
  for (const p of retenues) {
    await query(`UPDATE lignes_ecriture SET pointe = TRUE WHERE id = $1`, [
      String(p.ligneId),
    ]);
    await query(
      `UPDATE releves_bancaires
       SET pointe = TRUE, ligne_ecriture_id = $2
       WHERE id = $1`,
      [String(p.releveId), String(p.ligneId)]
    );
  }
  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, detail)
     VALUES ($1, 'rapprochement_auto', 'banque', $2::jsonb)`,
    [user.id, JSON.stringify({ compte, retenues })]
  );
  return NextResponse.json({ ok: true, pointees: retenues.length });
}
