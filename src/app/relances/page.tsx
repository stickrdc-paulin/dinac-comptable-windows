import Link from "next/link";
import { AppFrame } from "@/components/AppFrame";
import { query } from "@/lib/db";
import { dateDuJourLubumbashi } from "@/lib/saisie-assistee";
import { formatMontantDevise } from "@/lib/currency";
import { soldesRelance } from "@/lib/relances-tiers";

export const dynamic = "force-dynamic";

export default async function RelancesPage() {
  const aujourdhui = dateDuJourLubumbashi();
  const [tiers, mouvements] = await Promise.all([
    query<{ id: string; code: string; nom: string; type_tiers: string }>(
      `SELECT id, code, nom, type_tiers FROM tiers WHERE actif = TRUE ORDER BY code`
    ),
    query<{
      tiers_id: string;
      date_ecriture: string;
      debit: string;
      credit: string;
      devise: string;
      lettrage: string | null;
    }>(
      `SELECT l.tiers_id::text, e.date_ecriture::text, l.debit::text, l.credit::text,
              COALESCE(NULLIF(l.devise, ''), 'CDF') AS devise, l.lettrage
       FROM lignes_ecriture l
       JOIN ecritures e ON e.id = l.ecriture_id
       WHERE l.tiers_id IS NOT NULL
         AND COALESCE(l.lettrage, '') = ''`
    ),
  ]);

  const soldes = soldesRelance(
    mouvements.rows.map((m) => ({
      tiersId: m.tiers_id,
      date: m.date_ecriture,
      debit: Number(m.debit || 0),
      credit: Number(m.credit || 0),
      devise: m.devise,
      lettrage: m.lettrage,
    })),
    aujourdhui
  );
  const parId = new Map(tiers.rows.map((t) => [t.id, t]));

  return (
    <AppFrame>
      <h1>Relances</h1>
      <p className="page-sub">
        Soldes encore ouverts des tiers, d’après les mouvements non lettrés.
        CDF et USD restent séparés. Cet écran ne lettre rien et n’écrit aucune
        pièce. Au {aujourdhui}.
      </p>
      <table className="table">
        <thead>
          <tr>
            <th>Tiers</th>
            <th>Type</th>
            <th>Devise</th>
            <th>Solde ouvert</th>
            <th>Plus ancienne</th>
            <th>Jours</th>
            <th>Relance</th>
          </tr>
        </thead>
        <tbody>
          {soldes.length === 0 ? (
            <tr>
              <td colSpan={7}>Aucun solde de tiers à relancer. Les mouvements sans tiers ne figurent pas ici.</td>
            </tr>
          ) : (
            soldes.map((s) => {
              const t = parId.get(s.tiersId);
              return (
                <tr key={`${s.tiersId}-${s.devise}`}>
                  <td>
                    {t ? (
                      <Link href={`/auxiliaire?tiersId=${t.id}`}>
                        {t.code} — {t.nom}
                      </Link>
                    ) : (
                      s.tiersId
                    )}
                  </td>
                  <td>{t?.type_tiers || "—"}</td>
                  <td>{s.devise}</td>
                  <td>
                    {formatMontantDevise(s.solde, s.devise)}
                  </td>
                  <td>{s.plusAncienne}</td>
                  <td>{s.jours}</td>
                  <td>
                    {s.jours >= 30
                      ? "Relance à préparer"
                      : "Suivi en cours"}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </AppFrame>
  );
}
