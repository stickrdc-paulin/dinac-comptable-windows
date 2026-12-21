import Link from "next/link";
import { AppFrame } from "@/components/AppFrame";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { dateDuJourLubumbashi } from "@/lib/saisie-assistee";
import { formatMontantDevise } from "@/lib/currency";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import { journalLibelleAvecCode } from "@/lib/saisie-journal";
import { SuiviTableClient } from "./SuiviTableClient";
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
import {
  idsProjetsRestriction,
  projetAutorise,
  sqlLigneProjetAutorise,
} from "@/lib/droits-projets";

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
  const projetsAutorises = await idsProjetsRestriction();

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
         AND ${sqlLigneProjetAutorise("l", 1)}
       ORDER BY t.code, e.date_ecriture, e.numero, l.id`,
      [projetsAutorises]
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
       FROM lignes_ecriture l
       WHERE ${sqlLigneProjetAutorise("l", 1)}`,
      [projetsAutorises]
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
       FROM lignes_ecriture l
       WHERE ${sqlLigneProjetAutorise("l", 1)}`,
      [projetsAutorises]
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
       FROM lignes_ecriture l
       WHERE ${sqlLigneProjetAutorise("l", 1)}`,
      [projetsAutorises]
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
  const projetsVisibles =
    projetsAutorises == null
      ? projets.rows
      : projets.rows.filter((p) => projetAutorise(projetsAutorises, p.id));
  const projetNom = new Map(
    projetsVisibles.map((p) => [p.id, `${p.code} — ${p.libelle}`])
  );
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
        <SuiviTableClient
          placeholder="Tiers, devise ou solde"
          csvLabel="Exporter l’état de suivi CSV"
          csvFichier="balance-tiers.csv"
          entetes={["Tiers", "Devise", "Débit", "Crédit", "Solde"]}
          vide="Aucun mouvement de tiers."
          lignes={balanceDesTiers(mouvements).map((l) => [
            {
              texte: nomTiers(l.tiersId),
              href: `/etats-suivi?vue=justificatif&tiersId=${l.tiersId}`,
            },
            { texte: l.devise },
            { texte: formatMontantDevise(l.debit, l.devise) },
            { texte: formatMontantDevise(l.credit, l.devise) },
            { texte: formatMontantDevise(l.solde, l.devise) },
          ])}
        />
      ) : null}

      {vue === "balance-agee" ? (
        <>
          <p className="page-sub">
            Montants encore ouverts, rangés selon l’âge de la date d’échéance
            lorsqu’une échéance ouverte est liée à l’écriture, sinon selon la
            date d’écriture. Une ligne déjà lettrée n’apparaît pas. Les remises
            à zéro de trésorerie n’entrent pas dans ce classement.
          </p>
          <SuiviTableClient
            placeholder="Tiers ou devise"
            csvLabel="Exporter la balance âgée CSV"
            csvFichier="balance-agee.csv"
            entetes={["Tiers", "Devise", "0 à 30 jours", "31 à 60", "61 à 90", "Plus de 90", "Total"]}
            vide="Aucun solde ouvert à classer."
            lignes={balanceAgee(mouvements, aujourdhui).map((l) => [
              { texte: nomTiers(l.tiersId) },
              { texte: l.devise },
              { texte: formatMontantDevise(l["0-30"], l.devise) },
              { texte: formatMontantDevise(l["31-60"], l.devise) },
              { texte: formatMontantDevise(l["61-90"], l.devise) },
              { texte: formatMontantDevise(l["90+"], l.devise) },
              { texte: formatMontantDevise(l.total, l.devise) },
            ])}
          />
        </>
      ) : null}

      {vue === "echeancier" ? (
        <>
          <h2>Mouvements de tiers encore ouverts</h2>
          <p className="page-sub">
            L’âge suit la date d’échéance liée, sinon la date d’écriture.
            Les remises à zéro de trésorerie n’apparaissent pas ici.
          </p>
          <SuiviTableClient
            placeholder="Tiers, pièce, libellé ou journal"
            csvLabel="Exporter l’échéancier CSV"
            csvFichier="echeancier-tiers.csv"
            entetes={[
              "Date d’écriture",
              "Échéance",
              "Âge depuis",
              "Jours",
              "Tiers",
              "Journal",
              "Pièce",
              "Libellé",
              "Devise",
              "Montant ouvert",
            ]}
            vide="Aucun mouvement de tiers encore ouvert."
            lignes={echeancierDesTiers(mouvements, aujourdhui).map((l) => [
              { texte: l.date },
              { texte: l.dateEcheance || "—" },
              { texte: l.origineAge === "échéance" ? "échéance" : "date d’écriture" },
              { texte: String(l.jours) },
              { texte: nomTiers(l.tiersId) },
              { texte: journalLibelleAvecCode(l.journal) },
              { texte: l.piece || "—" },
              { texte: l.libelle },
              { texte: l.devise },
              { texte: formatMontantDevise(l.soldeLigne, l.devise) },
            ])}
          />
          <h2>Échéances programmées</h2>
          <SuiviTableClient
            placeholder="Libellé, devise ou situation"
            csvLabel="Exporter les échéances programmées CSV"
            csvFichier="echeances-programmees.csv"
            entetes={["Date", "Libellé", "Devise", "Montant", "Situation"]}
            vide="Aucune échéance programmée."
            lignes={echeances.rows.map((e) => [
              { texte: e.date_echeance },
              { texte: e.libelle },
              { texte: e.devise },
              {
                texte: formatMontantDevise(
                  Number(e.montant_principal || 0),
                  e.devise === "USD" ? "USD" : "CDF"
                ),
              },
              { texte: e.regle ? "Réglée" : "Ouverte" },
            ])}
          />
        </>
      ) : null}

      {vue === "grand-livre-tiers" ? (
        <SuiviTableClient
          placeholder="Tiers, pièce, libellé ou compte"
          csvLabel="Exporter le grand livre des tiers CSV"
          csvFichier="grand-livre-tiers.csv"
          entetes={[
            "Tiers",
            "Devise",
            "Date",
            "Journal",
            "N°",
            "Compte",
            "Pièce",
            "Libellé",
            "Débit",
            "Crédit",
            "Solde",
            "Lettrage",
          ]}
          vide="Aucun mouvement de tiers."
          lignes={grandLivreDesTiers(mouvements).flatMap((g) =>
            g.lignes.map((l) => [
              { texte: nomTiers(g.tiersId) },
              { texte: g.devise },
              { texte: l.date },
              { texte: journalLibelleAvecCode(l.journal) },
              { texte: String(l.numero) },
              { texte: l.compte },
              { texte: l.piece || "—" },
              { texte: l.libelle },
              { texte: formatMontantDevise(l.debit, l.devise) },
              { texte: formatMontantDevise(l.credit, l.devise) },
              { texte: formatMontantDevise(l.solde, l.devise) },
              { texte: l.lettrage || "—" },
            ])
          )}
        />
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
            <>
              <h2>{nomTiers(tiersId)}</h2>
              <SuiviTableClient
                placeholder="Pièce, libellé, compte ou lettrage"
                csvLabel="Exporter le justificatif CSV"
                csvFichier="justificatif-solde.csv"
                entetes={[
                  "Date",
                  "Journal",
                  "N°",
                  "Compte",
                  "Pièce",
                  "Libellé",
                  "Devise",
                  "Débit",
                  "Crédit",
                  "Solde",
                  "Lettrage",
                ]}
                vide="Aucun mouvement pour ce tiers."
                lignes={justificatifDeSolde(
                  mouvements.filter((m) => m.tiersId === tiersId)
                ).map((l) => [
                  { texte: l.date },
                  { texte: journalLibelleAvecCode(l.journal) },
                  { texte: String(l.numero) },
                  { texte: l.compte },
                  { texte: l.piece || "—" },
                  { texte: l.libelle },
                  { texte: l.devise },
                  { texte: formatMontantDevise(l.debit, l.devise) },
                  { texte: formatMontantDevise(l.credit, l.devise) },
                  { texte: formatMontantDevise(l.solde, l.devise) },
                  { texte: l.lettrage || "—" },
                ])}
              />
            </>
          ) : (
            <p>Choisissez un tiers pour voir le justificatif de son solde.</p>
          )}
        </>
      ) : null}

      {vue === "analytique" ? (
        <>
          <h2>Soldes par projet</h2>
          <SuiviTableClient
            placeholder="Projet ou devise"
            csvLabel="Exporter les soldes par projet CSV"
            csvFichier="soldes-projet.csv"
            entetes={["Projet", "Devise", "Débit", "Crédit", "Solde"]}
            vide="Aucun mouvement."
            lignes={soldesParProjet(
              mouvementsProjet.rows.map((m) => ({
                projetId: m.projet_id || "",
                debit: Number(m.debit || 0),
                credit: Number(m.credit || 0),
                devise: m.devise,
              }))
            ).map((l) => [
              {
                texte:
                  l.projetId === "sans-projet" || l.projetId === "sans-axe"
                    ? "Sans projet"
                    : projetNom.get(l.projetId) || l.projetId,
              },
              { texte: l.devise },
              { texte: formatMontantDevise(l.debit, l.devise) },
              { texte: formatMontantDevise(l.credit, l.devise) },
              { texte: formatMontantDevise(l.solde, l.devise) },
            ])}
          />
          <h2>Soldes par fonds</h2>
          <SuiviTableClient
            placeholder="Fonds ou devise"
            csvLabel="Exporter les soldes par fonds CSV"
            csvFichier="soldes-fonds.csv"
            entetes={["Fonds", "Devise", "Débit", "Crédit", "Solde"]}
            vide="Aucun mouvement."
            lignes={soldesParAxe(
              mouvementsFonds.rows.map((m) => ({
                axeId: m.axe_id || "",
                debit: Number(m.debit || 0),
                credit: Number(m.credit || 0),
                devise: m.devise,
              }))
            ).map((l) => [
              {
                texte:
                  l.projetId === "sans-projet" || l.projetId === "sans-axe"
                    ? "Sans fonds"
                    : fondsNom.get(l.projetId) || l.projetId,
              },
              { texte: l.devise },
              { texte: formatMontantDevise(l.debit, l.devise) },
              { texte: formatMontantDevise(l.credit, l.devise) },
              { texte: formatMontantDevise(l.solde, l.devise) },
            ])}
          />
          <h2>Soldes par bailleur</h2>
          <SuiviTableClient
            placeholder="Bailleur ou devise"
            csvLabel="Exporter les soldes par bailleur CSV"
            csvFichier="soldes-bailleur.csv"
            entetes={["Bailleur", "Devise", "Débit", "Crédit", "Solde"]}
            vide="Aucun mouvement."
            lignes={soldesParAxe(
              mouvementsBailleur.rows.map((m) => ({
                axeId: m.axe_id || "",
                debit: Number(m.debit || 0),
                credit: Number(m.credit || 0),
                devise: m.devise,
              }))
            ).map((l) => [
              {
                texte:
                  l.projetId === "sans-projet" || l.projetId === "sans-axe"
                    ? "Sans bailleur"
                    : bailleurNom.get(l.projetId) || l.projetId,
              },
              { texte: l.devise },
              { texte: formatMontantDevise(l.debit, l.devise) },
              { texte: formatMontantDevise(l.credit, l.devise) },
              { texte: formatMontantDevise(l.solde, l.devise) },
            ])}
          />
        </>
      ) : null}
    </AppFrame>
  );
}
