import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteRh } from "@/lib/roles";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import {
  RH_COMPTE_CLES,
  RH_COMPTE_LABELS,
  buildRhComptesFromParams,
  isRhCompteCle,
  type RhCompteCle,
} from "@/lib/rh-comptes";
import { isCompteTresorerieDisponible } from "@/lib/fonds-prealables";

async function loadComptesParams() {
  const res = await query<{
    cle: string;
    libelle: string;
    valeur_texte: string | null;
    notes: string | null;
  }>(
    `SELECT cle, libelle, valeur_texte, notes
     FROM rh_parametres
     WHERE cle = ANY($1::text[])`,
    [RH_COMPTE_CLES as unknown as string[]]
  );
  return {
    rows: res.rows,
    comptes: buildRhComptesFromParams(res.rows),
  };
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureSycebnlSchema();
  const data = await loadComptesParams();
  return NextResponse.json(data);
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

  const updates: { cle: RhCompteCle; compteId: string | null }[] = [];
  for (const cle of RH_COMPTE_CLES) {
    const camel =
      cle === "compte_tresorerie_salaires"
        ? "compteTresorerieSalairesId"
        : cle === "compte_charge_salaires"
          ? "compteChargeSalairesId"
          : "compteSalairesAPayerId";
    if (body?.[camel] !== undefined || body?.[cle] !== undefined) {
      const raw = body?.[camel] ?? body?.[cle];
      const compteId =
        raw == null || String(raw).trim() === ""
          ? null
          : String(raw).trim();
      updates.push({ cle, compteId });
    }
  }

  if (!updates.length) {
    return NextResponse.json(
      { erreur: "Aucun compte RH à enregistrer." },
      { status: 400 }
    );
  }

  for (const u of updates) {
    if (!isRhCompteCle(u.cle)) continue;
    if (u.compteId) {
      const c = await query<{
        id: string;
        numero: string;
        libelle: string;
        classe: number;
        sens_solde: string | null;
        actif: boolean;
      }>(
        `SELECT id, numero, libelle, classe, sens_solde, actif
         FROM comptes WHERE id = $1`,
        [u.compteId]
      );
      if (!c.rows[0] || !c.rows[0].actif) {
        return NextResponse.json(
          { erreur: `Compte introuvable ou inactif pour « ${RH_COMPTE_LABELS[u.cle]} ».` },
          { status: 400 }
        );
      }
      if (u.cle === "compte_tresorerie_salaires") {
        const ok = isCompteTresorerieDisponible({
          id: c.rows[0].id,
          numero: c.rows[0].numero,
          classe: Number(c.rows[0].classe),
          sens_solde: c.rows[0].sens_solde || "debiteur",
        });
        if (!ok) {
          return NextResponse.json(
            {
              erreur:
                "Le compte trésorerie salaires doit être un compte de trésorerie (classe 5).",
            },
            { status: 400 }
          );
        }
      }
      if (u.cle === "compte_charge_salaires" && !c.rows[0].numero.startsWith("6")) {
        return NextResponse.json(
          {
            erreur:
              "Le compte de charge salaires doit être un compte de charge (classe 6).",
          },
          { status: 400 }
        );
      }
    }

    await query(
      `INSERT INTO rh_parametres (cle, libelle, valeur_texte, devise, notes, modifie_le)
       VALUES ($1, $2, $3, 'CDF', $4, NOW())
       ON CONFLICT (cle) DO UPDATE SET
         valeur_texte = EXCLUDED.valeur_texte,
         modifie_le = NOW()`,
      [
        u.cle,
        RH_COMPTE_LABELS[u.cle],
        u.compteId,
        u.cle === "compte_tresorerie_salaires"
          ? "Compte de trésorerie destinée aux salaires — contrôle des fonds avant ordre masse."
          : u.cle === "compte_charge_salaires"
            ? "Compte de charge proposé à la comptabilisation des salaires."
            : "Compte salaires à payer / règlement proposé à la comptabilisation.",
      ]
    );
  }

  const data = await loadComptesParams();
  return NextResponse.json(data);
}
