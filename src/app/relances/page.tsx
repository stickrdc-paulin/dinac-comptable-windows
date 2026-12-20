import { AppFrame } from "@/components/AppFrame";
import { query } from "@/lib/db";
import { dateDuJourLubumbashi } from "@/lib/saisie-assistee";
import { formatMontantDevise } from "@/lib/currency";
import { soldesRelance, texteRelance } from "@/lib/relances-tiers";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import { RelancesClient } from "./RelancesClient";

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
      `SELECT t.id::text AS tiers_id, e.date_ecriture::text, l.debit::text, l.credit::text,
              COALESCE(NULLIF(l.devise, ''), 'CDF') AS devise, l.lettrage
       FROM tiers t
       JOIN lignes_ecriture l
         ON l.tiers_id = t.id
         OR (
              t.compte_id IS NOT NULL
              AND l.compte_id = t.compte_id
              AND l.tiers_id IS NULL
              AND NOT EXISTS (
                SELECT 1 FROM tiers autre
                WHERE autre.actif = TRUE
                  AND autre.compte_id = t.compte_id
                  AND autre.id <> t.id
              )
            )
       JOIN ecritures e ON e.id = l.ecriture_id
       WHERE t.actif = TRUE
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
        Soldes encore ouverts des tiers, d’après les mouvements non lettrés
        du tiers ou de son compte collectif, lorsque ce compte n’est utilisé
        que par ce tiers. CDF et USD restent séparés. Cet
        écran prépare un texte de relance. Il n’envoie rien, ne lettre rien
        et n’écrit aucune pièce. Au {aujourdhui}.
      </p>
      <p className="no-print">
        <BoutonImprimer label="Imprimer les relances" />
      </p>
      <RelancesClient
        lignes={soldes.map((s) => {
          const t = parId.get(s.tiersId);
          return {
            tiersId: s.tiersId,
            href: t ? `/auxiliaire?tiersId=${t.id}` : null,
            nom: t ? `${t.code} — ${t.nom}` : s.tiersId,
            type: t?.type_tiers || "",
            devise: s.devise,
            solde: formatMontantDevise(s.solde, s.devise),
            plusAncienne: s.plusAncienne,
            jours: s.jours,
            relance: s.jours >= 30 ? "Relance à préparer" : "Suivi en cours",
            texte: t
              ? texteRelance({
                  code: t.code,
                  nom: t.nom,
                  devise: s.devise,
                  solde: s.solde,
                  plusAncienne: s.plusAncienne,
                  jours: s.jours,
                  aujourdhui,
                })
              : null,
          };
        })}
      />
    </AppFrame>
  );
}
