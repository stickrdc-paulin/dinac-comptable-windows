import Link from "next/link";
import { AppFrame } from "@/components/AppFrame";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { dateDuJourLubumbashi } from "@/lib/saisie-assistee";
import { formatMontantDevise } from "@/lib/currency";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import { journalLibelleAvecCode } from "@/lib/saisie-journal";
import {
  balanceAgee,
  balanceDesTiers,
  echeancierDesTiers,
  grandLivreDesTiers,
  justificatifDeSolde,
  rattacherEcheances,
  soldesParAxe,
  soldesParProjet,
  type MouvementSuivi,
} from "@/lib/etats-suivi";

export const dynamic = "force-dynamic";

const VUES = [
  { id: "grand-livre-tiers", label: "Grand livre des tiers" },
  { id: "balance-tiers", label: "Balance des tiers" },
  { id: "balance-agee", label: "Balance âgée" },
  { id: "echeancier", label: "Échéancier" },
  { id: "justificatif", label: "Justificatif de solde" },
  { id: "analytique", label: "Soldes analytiques" },
] as const;

type VueId = (typeof VUES)[number]["id"];

function vueValide(value: string | undefined): VueId {
  return VUES.some((v) => v.id === value) ? (value as VueId) : "balance-tiers";
}

export default async function EtatsSuiviPage({
  searchParams,
}: {
  searchParams: Promise<{ vue?: string; tiersId?: string }>;
}) {
  const sp = await searchParams;
  const vue = vueValide(sp.vue);
  const tiersId = String(sp.tiersId || "").trim();
  const aujourdhui = dateDuJourLubumbashi();
  await ensureSycebnlSchema();

  const [tiers, mouvementsBruts, projets, mouvementsProjet, axesFonds, mouvementsFonds, axesBailleur, mouvementsBailleur, echeances] = await Promise.all([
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
      journal_code: string;
      numero: number;
      libelle: string;
      piece: string | null;
      compte_numero: string;
      ligne_id: string;
      ecriture_id: string;
    }>(
      `SELECT t.id::text AS tiers_id, e.date_ecriture::text,
              l.debit::text, l.credit::text,
              COALESCE(NULLIF(l.devise, ''), 'CDF') AS devise, l.lettrage,
              j.code AS journal_code, e.numero,
              COALESCE(l.libelle, e.libelle) AS libelle, e.piece,
              c.numero AS compte_numero, l.id::text AS ligne_id,
              e.id::text AS ecriture_id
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
       JOIN journaux j ON j.id = e.journal_id
       JOIN comptes c ON c.id = l.compte_id
       WHERE t.actif = TRUE
       ORDER BY t.code, e.date_ecriture, e.numero, l.id`
    ),
    query<{ id: string; code: string; libelle: string }>(
      `SELECT id, code, libelle FROM axes_analytiques
       WHERE type_axe = 'projet' AND actif = TRUE
       ORDER BY code`
    ),
    query<{
      projet_id: string | null;
      debit: string;
      credit: string;
      devise: string;
    }>(
      `SELECT l.axe_projet_id::text AS projet_id, l.debit::text, l.credit::text,
              COALESCE(NULLIF(l.devise, ''), 'CDF') AS devise
       FROM lignes_ecriture l`
    ),
    query<{ id: string; code: string; libelle: string }>(
      `SELECT id, code, libelle FROM axes_analytiques
       WHERE type_axe = 'fonds' AND actif = TRUE
       ORDER BY code`
    ),
    query<{
      axe_id: string | null;
      debit: string;
      credit: string;
      devise: string;
    }>(
      `SELECT l.axe_fonds_id::text AS axe_id, l.debit::text, l.credit::text,
              COALESCE(NULLIF(l.devise, ''), 'CDF') AS devise
       FROM lignes_ecriture l`
    ),
    query<{ id: string; code: string; libelle: string }>(
      `SELECT id, code, libelle FROM axes_analytiques
       WHERE type_axe = 'bailleur' AND actif = TRUE
       ORDER BY code`
    ),
    query<{
      axe_id: string | null;
      debit: string;
      credit: string;
      devise: string;
    }>(
      `SELECT l.axe_bailleur_id::text AS axe_id, l.debit::text, l.credit::text,
              COALESCE(NULLIF(l.devise, ''), 'CDF') AS devise
       FROM lignes_ecriture l`
    ),
    query<{
      id: string;
      libelle: string;
      devise: string;
      montant_principal: string;
      date_echeance: string;
      regle: boolean;
      ecriture_constatation_id: string | null;
    }>(
      `SELECT id, libelle, devise, montant_principal::text, date_echeance::text, regle,
              ecriture_constatation_id::text
       FROM echeances
       ORDER BY date_echeance, cree_le`
    ),
  ]);

  const mouvements: MouvementSuivi[] = rattacherEcheances(
    mouvementsBruts.rows.map((m) => ({
      tiersId: m.tiers_id,
      date: m.date_ecriture,
      debit: Number(m.debit || 0),
      credit: Number(m.credit || 0),
      devise: m.devise,
      lettrage: m.lettrage,
      journal: m.journal_code,
      numero: Number(m.numero || 0),
      libelle: m.libelle,
      piece: m.piece,
      compte: m.compte_numero,
      ligneId: m.ligne_id,
      ecritureId: m.ecriture_id,
    })),
    echeances.rows.map((e) => ({
      ecritureId: e.ecriture_constatation_id,
      dateEcheance: e.date_echeance,
      regle: e.regle,
    }))
  );
  const parId = new Map(tiers.rows.map((t) => [t.id, t]));
  const nomTiers = (id: string) => {
    const t = parId.get(id);
    return t ? `${t.code} — ${t.nom}` : id;
  };
  const projetNom = new Map(projets.rows.map((p) => [p.id, `${p.code} — ${p.libelle}`]));
  const fondsNom = new Map(axesFonds.rows.map((p) => [p.id, `${p.code} — ${p.libelle}`]));
  const bailleurNom = new Map(axesBailleur.rows.map((p) => [p.id, `${p.code} — ${p.libelle}`]));

  return (
    <AppFrame>
      <h1>États de suivi</h1>
      <p className="page-sub">
        Grand livre et balance des tiers, balance âgée, échéancier,
        justificatif de solde et soldes analytiques par projet, fonds et
        bailleur. Les mouvements du tiers
        ou de son compte collectif sont repris, lorsque ce compte n’est
        utilisé que par ce tiers. CDF et USD restent séparés.
        Cet écran n’écrit aucune pièce. Au {aujourdhui}.
        L’âge part de la date d’échéance lorsqu’une échéance ouverte est liée
        à l’écriture, sinon de la date d’écriture. Les remises à zéro de
        trésorerie restent hors de la balance âgée et de l’échéancier.
      </p>
      <p className="no-print">
        <BoutonImprimer label="Imprimer l’état de suivi" />
      </p>
      <p className="page-sub">
        {VUES.map((v, i) => (
          <span key={v.id}>
            {i > 0 ? " · " : null}
            <Link href={v.id === "justificatif" && tiersId ? `/etats-suivi?vue=${v.id}&tiersId=${tiersId}` : `/etats-suivi?vue=${v.id}`}>
              {v.label}
            </Link>
          </span>
        ))}
      </p>

      {vue === "balance-tiers" ? (
        <TableBalance
          lignes={balanceDesTiers(mouvements)}
          nomTiers={nomTiers}
        />
      ) : null}

      {vue === "balance-agee" ? (
        <TableAgee lignes={balanceAgee(mouvements, aujourdhui)} nomTiers={nomTiers} />
      ) : null}

      {vue === "echeancier" ? (
        <>
          <h2>Mouvements de tiers encore ouverts</h2>
          <p className="page-sub">
            L’âge suit la date d’échéance liée, sinon la date d’écriture.
            Les remises à zéro de trésorerie n’apparaissent pas ici.
          </p>
          <TableEcheancier lignes={echeancierDesTiers(mouvements, aujourdhui)} nomTiers={nomTiers} />
          <h2>Échéances programmées</h2>
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Libellé</th>
                <th>Devise</th>
                <th>Montant</th>
                <th>Situation</th>
              </tr>
            </thead>
            <tbody>
              {echeances.rows.length === 0 ? (
                <tr>
                  <td colSpan={5}>Aucune échéance programmée.</td>
                </tr>
              ) : (
                echeances.rows.map((e) => (
                  <tr key={e.id}>
                    <td>{e.date_echeance}</td>
                    <td>{e.libelle}</td>
                    <td>{e.devise}</td>
                    <td>{formatMontantDevise(Number(e.montant_principal || 0), e.devise === "USD" ? "USD" : "CDF")}</td>
                    <td>{e.regle ? "Réglée" : "Ouverte"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </>
      ) : null}

      {vue === "grand-livre-tiers" ? (
        <GrandLivre groupes={grandLivreDesTiers(mouvements)} nomTiers={nomTiers} />
      ) : null}

      {vue === "justificatif" ? (
        <>
          <form method="get">
            <input type="hidden" name="vue" value="justificatif" />
            <label>
              Tiers{" "}
              <select name="tiersId" defaultValue={tiersId}>
                <option value="">Choisir un tiers</option>
                {tiers.rows.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code} — {t.nom}
                  </option>
                ))}
              </select>
            </label>{" "}
            <button type="submit">Afficher</button>
          </form>
          {tiersId ? (
            <Justificatif
              nom={nomTiers(tiersId)}
              lignes={justificatifDeSolde(mouvements.filter((m) => m.tiersId === tiersId))}
            />
          ) : (
            <p>Choisissez un tiers pour voir le justificatif de son solde.</p>
          )}
        </>
      ) : null}

      {vue === "analytique" ? (
        <>
          <h2>Soldes par projet</h2>
          <TableProjets
            lignes={soldesParProjet(
              mouvementsProjet.rows.map((m) => ({
                projetId: m.projet_id || "",
                debit: Number(m.debit || 0),
                credit: Number(m.credit || 0),
                devise: m.devise,
              }))
            )}
            projetNom={projetNom}
            colonne="Projet"
            sansLibelle="Sans projet"
          />
          <h2>Soldes par fonds</h2>
          <TableProjets
            lignes={soldesParAxe(
              mouvementsFonds.rows.map((m) => ({
                axeId: m.axe_id || "",
                debit: Number(m.debit || 0),
                credit: Number(m.credit || 0),
                devise: m.devise,
              }))
            )}
            projetNom={fondsNom}
            colonne="Fonds"
            sansLibelle="Sans fonds"
          />
          <h2>Soldes par bailleur</h2>
          <TableProjets
            lignes={soldesParAxe(
              mouvementsBailleur.rows.map((m) => ({
                axeId: m.axe_id || "",
                debit: Number(m.debit || 0),
                credit: Number(m.credit || 0),
                devise: m.devise,
              }))
            )}
            projetNom={bailleurNom}
            colonne="Bailleur"
            sansLibelle="Sans bailleur"
          />
        </>
      ) : null}
    </AppFrame>
  );
}

function TableBalance({
  lignes,
  nomTiers,
}: {
  lignes: ReturnType<typeof balanceDesTiers>;
  nomTiers: (id: string) => string;
}) {
  return (
    <table className="table">
      <thead>
        <tr>
          <th>Tiers</th>
          <th>Devise</th>
          <th>Débit</th>
          <th>Crédit</th>
          <th>Solde</th>
        </tr>
      </thead>
      <tbody>
        {lignes.length === 0 ? (
          <tr>
            <td colSpan={5}>Aucun mouvement de tiers.</td>
          </tr>
        ) : (
          lignes.map((l) => (
            <tr key={`${l.tiersId}-${l.devise}`}>
              <td>
                <Link href={`/etats-suivi?vue=justificatif&tiersId=${l.tiersId}`}>{nomTiers(l.tiersId)}</Link>
              </td>
              <td>{l.devise}</td>
              <td>{formatMontantDevise(l.debit, l.devise)}</td>
              <td>{formatMontantDevise(l.credit, l.devise)}</td>
              <td>{formatMontantDevise(l.solde, l.devise)}</td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}

function TableAgee({
  lignes,
  nomTiers,
}: {
  lignes: ReturnType<typeof balanceAgee>;
  nomTiers: (id: string) => string;
}) {
  return (
    <>
      <p className="page-sub">
        Montants encore ouverts, rangés selon l’âge de la date d’échéance
        lorsqu’une échéance ouverte est liée à l’écriture, sinon selon la
        date d’écriture. Une ligne déjà lettrée n’apparaît pas. Les remises
        à zéro de trésorerie n’entrent pas dans ce classement.
      </p>
      <table className="table">
        <thead>
          <tr>
            <th>Tiers</th>
            <th>Devise</th>
            <th>0 à 30 jours</th>
            <th>31 à 60</th>
            <th>61 à 90</th>
            <th>Plus de 90</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {lignes.length === 0 ? (
            <tr>
              <td colSpan={7}>Aucun solde ouvert à classer.</td>
            </tr>
          ) : (
            lignes.map((l) => (
              <tr key={`${l.tiersId}-${l.devise}`}>
                <td>{nomTiers(l.tiersId)}</td>
                <td>{l.devise}</td>
                <td>{formatMontantDevise(l["0-30"], l.devise)}</td>
                <td>{formatMontantDevise(l["31-60"], l.devise)}</td>
                <td>{formatMontantDevise(l["61-90"], l.devise)}</td>
                <td>{formatMontantDevise(l["90+"], l.devise)}</td>
                <td>{formatMontantDevise(l.total, l.devise)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </>
  );
}

function TableEcheancier({
  lignes,
  nomTiers,
}: {
  lignes: ReturnType<typeof echeancierDesTiers>;
  nomTiers: (id: string) => string;
}) {
  return (
    <table className="table">
      <thead>
        <tr>
                <th>Date d’écriture</th>
                <th>Échéance</th>
                <th>Âge depuis</th>
                <th>Jours</th>
                <th>Tiers</th>
                <th>Journal</th>
                <th>Pièce</th>
                <th>Libellé</th>
                <th>Devise</th>
                <th>Montant ouvert</th>
        </tr>
      </thead>
      <tbody>
        {lignes.length === 0 ? (
          <tr>
                  <td colSpan={10}>Aucun mouvement de tiers encore ouvert.</td>
          </tr>
        ) : (
          lignes.map((l, i) => (
            <tr key={`${l.tiersId}-${l.date}-${l.numero}-${i}`}>
              <td>{l.date}</td>
              <td>{l.dateEcheance || "—"}</td>
              <td>{l.origineAge === "échéance" ? "échéance" : "date d’écriture"}</td>
              <td>{l.jours}</td>
              <td>{nomTiers(l.tiersId)}</td>
              <td>{journalLibelleAvecCode(l.journal)}</td>
              <td>{l.piece || "—"}</td>
              <td>{l.libelle}</td>
              <td>{l.devise}</td>
              <td>{formatMontantDevise(l.soldeLigne, l.devise)}</td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}

function GrandLivre({
  groupes,
  nomTiers,
}: {
  groupes: ReturnType<typeof grandLivreDesTiers>;
  nomTiers: (id: string) => string;
}) {
  if (groupes.length === 0) return <p>Aucun mouvement de tiers.</p>;
  return (
    <>
      {groupes.map((g) => (
        <section key={`${g.tiersId}-${g.devise}`}>
          <h2>
            {nomTiers(g.tiersId)} · {g.devise} · solde {formatMontantDevise(g.solde, g.devise)}
          </h2>
          <Justificatif nom="" lignes={g.lignes} />
        </section>
      ))}
    </>
  );
}

function Justificatif({
  nom,
  lignes,
}: {
  nom: string;
  lignes: ReturnType<typeof justificatifDeSolde>;
}) {
  return (
    <>
      {nom ? <h2>{nom}</h2> : null}
      <table className="table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Journal</th>
            <th>N°</th>
            <th>Compte</th>
            <th>Pièce</th>
            <th>Libellé</th>
            <th>Devise</th>
            <th>Débit</th>
            <th>Crédit</th>
            <th>Solde</th>
            <th>Lettrage</th>
          </tr>
        </thead>
        <tbody>
          {lignes.length === 0 ? (
            <tr>
              <td colSpan={11}>Aucun mouvement pour ce tiers.</td>
            </tr>
          ) : (
            lignes.map((l, i) => (
              <tr key={`${l.date}-${l.numero}-${i}`}>
                <td>{l.date}</td>
                <td>{journalLibelleAvecCode(l.journal)}</td>
                <td>{l.numero}</td>
                <td>{l.compte}</td>
                <td>{l.piece || "—"}</td>
                <td>{l.libelle}</td>
                <td>{l.devise}</td>
                <td>{formatMontantDevise(l.debit, l.devise)}</td>
                <td>{formatMontantDevise(l.credit, l.devise)}</td>
                <td>{formatMontantDevise(l.solde, l.devise)}</td>
                <td>{l.lettrage || "—"}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </>
  );
}

function TableProjets({
  lignes,
  projetNom,
  colonne = "Projet",
  sansLibelle = "Sans projet",
}: {
  lignes: ReturnType<typeof soldesParProjet>;
  projetNom: Map<string, string>;
  colonne?: string;
  sansLibelle?: string;
}) {
  return (
    <table className="table">
      <thead>
        <tr>
          <th>{colonne}</th>
          <th>Devise</th>
          <th>Débit</th>
          <th>Crédit</th>
          <th>Solde</th>
        </tr>
      </thead>
      <tbody>
        {lignes.length === 0 ? (
          <tr>
            <td colSpan={5}>Aucun mouvement.</td>
          </tr>
        ) : (
          lignes.map((l) => (
            <tr key={`${l.projetId}-${l.devise}`}>
              <td>{l.projetId === "sans-projet" || l.projetId === "sans-axe" ? sansLibelle : projetNom.get(l.projetId) || l.projetId}</td>
              <td>{l.devise}</td>
              <td>{formatMontantDevise(l.debit, l.devise)}</td>
              <td>{formatMontantDevise(l.credit, l.devise)}</td>
              <td>{formatMontantDevise(l.solde, l.devise)}</td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}
