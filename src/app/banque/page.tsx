import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { canWriteBanque } from "@/lib/roles";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import {
  idsProjetsRestriction,
  sqlLigneProjetAutorise,
} from "@/lib/droits-projets";
import { BanqueClient } from "./BanqueClient";

export default async function BanquePage({
  searchParams,
}: {
  searchParams: Promise<{ compte?: string }>;
}) {
  const user = await getCurrentUser();
  await ensureSycebnlSchema();
  const sp = await searchParams;
  const selectedBanqueId = sp.compte || "";

  const [comptesBanque, comptesCompta] = await Promise.all([
    query<{
      id: string;
      code: string;
      libelle: string;
      iban: string | null;
      compte_id: string | null;
      compte_numero: string | null;
      compte_libelle: string | null;
    }>(
      `SELECT b.id, b.code, b.libelle, b.iban, b.compte_id,
              c.numero AS compte_numero, c.libelle AS compte_libelle
       FROM comptes_bancaires b
       LEFT JOIN comptes c ON c.id = b.compte_id
       ORDER BY b.code`
    ),
    query<{ id: string; numero: string; libelle: string }>(
      `SELECT id, numero, libelle FROM comptes
       WHERE actif = TRUE AND (numero LIKE '5%' OR classe = 5)
       ORDER BY numero`
    ),
  ]);

  const banque =
    comptesBanque.rows.find((b) => b.id === selectedBanqueId) ||
    comptesBanque.rows[0];
  const banqueId = selectedBanqueId || banque?.id || "";

  let lignes: Array<{
    ligne_id: string;
    ecriture_id: string;
    date_ecriture: string;
    journal_code: string;
    numero_ecriture: number;
    libelle: string;
    debit: string;
    credit: string;
    devise: string;
    pointe: boolean;
  }> = [];
  let releves: Array<{
    id: string;
    date_operation: string;
    libelle: string;
    montant: string;
    pointe: boolean;
  }> = [];

  if (banque?.compte_id) {
    const mouv = await query<{
      ligne_id: string;
      ecriture_id: string;
      date_ecriture: string;
      journal_code: string;
      numero_ecriture: number;
      libelle: string;
      debit: string;
      credit: string;
      devise: string;
      pointe: boolean;
    }>(
      `SELECT l.id AS ligne_id, e.id AS ecriture_id, e.date_ecriture::text,
              j.code AS journal_code, e.numero AS numero_ecriture,
              COALESCE(l.libelle, e.libelle) AS libelle,
              l.debit::text, l.credit::text,
              COALESCE(NULLIF(l.devise, ''), COALESCE(c.devise, 'CDF'), 'CDF') AS devise,
              COALESCE(l.pointe, FALSE) AS pointe
       FROM lignes_ecriture l
       JOIN ecritures e ON e.id = l.ecriture_id
       JOIN journaux j ON j.id = e.journal_id
       JOIN comptes c ON c.id = l.compte_id
       WHERE l.compte_id = $1
         AND ${sqlLigneProjetAutorise("l", 2)}
       ORDER BY l.pointe ASC, e.date_ecriture DESC, e.numero DESC
       LIMIT 200`,
      [banque.compte_id, await idsProjetsRestriction()]
    );
    lignes = mouv.rows;
  }

  if (banqueId) {
    const rel = await query<{
      id: string;
      date_operation: string;
      libelle: string;
      montant: string;
      devise: string | null;
      pointe: boolean;
    }>(
      `SELECT id, date_operation::text, libelle, montant::text, devise, pointe
       FROM releves_bancaires
       WHERE compte_bancaire_id = $1
       ORDER BY date_operation DESC
       LIMIT 100`,
      [banqueId]
    );
    releves = rel.rows;
  }

  return (
    <AppFrame>
      <h1>Rapprochement bancaire</h1>
      <p className="page-sub">
        Pointage des écritures banque, import de relevé CSV et rapprochement
        automatique. Une proposition n’est pointée qu’après validation.
      </p>
      <p className="no-print">
        <BoutonImprimer label="Imprimer le rapprochement" />
      </p>
      <BanqueClient
        comptesBanque={comptesBanque.rows}
        comptesCompta={comptesCompta.rows}
        selectedBanqueId={banqueId}
        lignes={lignes}
        releves={releves}
        canWrite={user ? canWriteBanque(user.role) : false}
      />
    </AppFrame>
  );
}
