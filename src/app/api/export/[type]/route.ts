import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getBalanceConsultation, getEtatParClasses, toCsv } from "@/lib/accounting";
import {
  exportBilanCsv,
  exportBilanCsvComplet,
  exportBilanCsvLegal,
  getBilanSycebnl,
} from "@/lib/bilan";
import { getTauxDirectionUsd } from "@/lib/taux-change";
import { formatCsvMontant } from "@/lib/currency";
import { ensureBudgetSeed } from "@/lib/budget";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import {
  getCompteExploitation,
  getEmploisRessources,
  getExecutionBudgetaire,
  getRecoTresorerie,
} from "@/lib/etats-sycebnl";
import { getExercicePourPeriode } from "@/lib/exercice";
import { getControlesEtats } from "@/lib/etats-controles";
import { query } from "@/lib/db";
import { journalLibelleAvecCode } from "@/lib/saisie-journal";
import {
  idsProjetsRestriction,
  projetAutorise,
  sqlLigneProjetAutorise,
} from "@/lib/droits-projets";
import { csvRapportExecutionCloture } from "@/lib/cloture-projet";
import { lireRapportClotureProjet } from "@/lib/cloture-projet-db";

const EXPORTS_ETATS_BLOQUANTS = new Set([
  "bilan",
  "emplois-ressources",
  "compte-exploitation",
  "reco-tresorerie",
  "execution-budgetaire",
  "cdr",
  "balance",
]);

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
  const projet = sp.get("projet") || undefined;
  const fonds = sp.get("fonds") || undefined;
  const bailleur = sp.get("bailleur") || undefined;
  await ensureSycebnlSchema();
  const exercice = await getExercicePourPeriode(debut, fin);
  if (exercice?.id) await ensureBudgetSeed(exercice.id);
  const periodSyce = {
    dateDebut: debut || exercice?.dateDebut,
    dateFin: fin || exercice?.dateFin,
    exerciceId: exercice?.id,
    axeProjetId: projet,
    axeFondsId: fonds,
    axeBailleurId: bailleur,
    strictDates: true as const,
  };

  if (EXPORTS_ETATS_BLOQUANTS.has(type)) {
    const controles = await getControlesEtats(periodSyce);
    if (!controles.toutOk) {
      return NextResponse.json(
        {
          erreur:
            "État non validable : les contrôles de recoupement ne sont pas alignés. Corrigez les écarts avant export ou clôture.",
          controles,
        },
        { status: 409 }
      );
    }
  }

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
    const projetsAutorises = await idsProjetsRestriction();
    const res = await query<{
      date_ecriture: string;
      journal: string;
      numero: number;
      piece: string | null;
      libelle: string;
      compte: string;
      debit: string;
      credit: string;
      devise: string | null;
    }>(
      `SELECT e.date_ecriture::text, j.code AS journal, e.numero, e.piece, e.libelle,
              c.numero AS compte, l.debit::text, l.credit::text,
              COALESCE(NULLIF(l.devise, ''), c.devise, 'CDF') AS devise
       FROM lignes_ecriture l
       JOIN ecritures e ON e.id = l.ecriture_id
       JOIN journaux j ON j.id = e.journal_id
       JOIN comptes c ON c.id = l.compte_id
       WHERE ($1::date IS NULL OR e.date_ecriture >= $1::date)
         AND ($2::date IS NULL OR e.date_ecriture <= $2::date)
         AND ($3::uuid IS NULL OR e.exercice_id = $3)
         AND ${sqlLigneProjetAutorise("l", 4)}
       ORDER BY e.date_ecriture, j.code, e.numero, l.id`,
      [debut || null, fin || null, exercice?.id || null, projetsAutorises]
    );
    csv = toCsv(
      ["date", "journal", "numero", "piece", "libelle", "compte", "debit", "credit", "devise"],
      res.rows.map((r) => [
        r.date_ecriture,
        journalLibelleAvecCode(r.journal),
        r.numero,
        r.piece,
        r.libelle,
        r.compte,
        formatCsvMontant(r.debit),
        formatCsvMontant(r.credit),
        String(r.devise || "CDF").toUpperCase() === "USD" ? "USD" : "CDF",
      ])
    );
    filename = "ecritures.csv";
  } else if (type === "bilan") {
    const bilan = await getBilanSycebnl({
      dateDebut: debut || exercice?.dateDebut,
      dateFin: fin || exercice?.dateFin,
      exerciceId: exercice?.id,
      axeProjetId: projet,
      axeFondsId: fonds,
      axeBailleurId: bailleur,
      strictDates: true,
    });
    const forme = String(sp.get("forme") || "natifs").toLowerCase();
    const deviseExport = String(sp.get("devise") || "CDF").toUpperCase();
    if (forme === "legal") {
      csv = exportBilanCsvLegal(bilan);
      filename = "bilan-legal-francs.csv";
    } else if (forme === "complet") {
      const dateTaux = fin || exercice?.dateFin || new Date().toISOString().slice(0, 10);
      const taux = await getTauxDirectionUsd(dateTaux);
      try {
        csv = exportBilanCsvComplet(bilan, {
          devise: deviseExport === "USD" || deviseExport === "DEUX" ? deviseExport : "CDF",
          tauxFcParUsd: taux,
        });
      } catch (e) {
        const code = e instanceof Error ? e.message : "";
        if (code === "TAUX_EXPORT_BILAN_REQUIS") {
          return NextResponse.json(
            {
              erreur:
                "Le bilan complet en USD exige le cours du jour (FC pour 1 USD).",
            },
            { status: 400 }
          );
        }
        throw e;
      }
      filename =
        deviseExport === "USD"
          ? "bilan-complet-usd.csv"
          : deviseExport === "DEUX"
            ? "bilan-complet-usd-cdf.csv"
            : "bilan-complet-cdf.csv";
    } else {
      csv = exportBilanCsv(bilan);
      filename = "bilan-sycebnl.csv";
    }
  } else if (type === "emplois-ressources") {
    const er = await getEmploisRessources({ ...periodSyce, strictDates: true });
    const rows: Array<Array<string | number>> = [
      ["cote", "numero", "libelle", "nature", "usd_natif", "cdf_natif"],
      ["total_ressources", "", "", "", formatCsvMontant(er.ressourcesUsd), formatCsvMontant(er.ressourcesCdf)],
      ["total_emplois", "", "", "", formatCsvMontant(er.emploisUsd), formatCsvMontant(er.emploisCdf)],
      ["solde", "", "", "", formatCsvMontant(er.soldeUsd), formatCsvMontant(er.soldeCdf)],
    ];
    for (const l of er.lignesRessources) {
      rows.push([
        "ressource",
        l.numero,
        l.libelle,
        l.nature || "",
        formatCsvMontant(l.montantUsd),
        formatCsvMontant(l.montantCdf),
      ]);
    }
    for (const l of er.lignesEmplois) {
      rows.push([
        "emploi",
        l.numero,
        l.libelle,
        l.nature || "",
        formatCsvMontant(l.montantUsd),
        formatCsvMontant(l.montantCdf),
      ]);
    }
    csv = toCsv(rows[0] as string[], rows.slice(1));
    filename = "emplois-ressources-sycebnl.csv";
  } else if (type === "compte-exploitation") {
    const ce = await getCompteExploitation({ ...periodSyce, strictDates: true });
    const rows: Array<Array<string | number>> = [
      ["cote", "numero", "libelle", "usd_natif", "cdf_natif"],
      ["total_charges", "", "", formatCsvMontant(ce.totalChargesUsd), formatCsvMontant(ce.totalChargesCdf)],
      ["total_ressources", "", "", formatCsvMontant(ce.totalRessourcesUsd), formatCsvMontant(ce.totalRessourcesCdf)],
      ["solde_operations", "", "", formatCsvMontant(ce.soldeOperationsUsd), formatCsvMontant(ce.soldeOperationsCdf)],
      ["equilibre", "", "", ce.equilibre ? "oui" : "non", ""],
    ];
    for (const l of ce.lignesCharges) {
      rows.push(["charge", l.numero, l.libelle, formatCsvMontant(l.montantUsd), formatCsvMontant(l.montantCdf)]);
    }
    for (const l of ce.lignesRessources) {
      rows.push(["ressource", l.numero, l.libelle, formatCsvMontant(l.montantUsd), formatCsvMontant(l.montantCdf)]);
    }
    for (const l of ce.lignesRessourcesHorsSolde || []) {
      rows.push([
        "ressource_hors_solde_legacy",
        l.numero,
        l.libelle,
        formatCsvMontant(l.montantUsd),
        formatCsvMontant(l.montantCdf),
      ]);
    }
    for (const l of ce.lignesChargesExclues) {
      rows.push([
        "exclu_amort_deprec",
        l.numero,
        l.libelle,
        formatCsvMontant(l.montantUsd),
        formatCsvMontant(l.montantCdf),
      ]);
    }
    csv = toCsv(rows[0] as string[], rows.slice(1));
    filename = "compte-exploitation-sycebnl.csv";
  } else if (type === "reco-tresorerie") {
    const rt = await getRecoTresorerie({ ...periodSyce, strictDates: true });
    csv = toCsv(
      [
        "numero",
        "libelle",
        "famille",
        "ouverture_usd",
        "ouverture_cdf",
        "debits_usd",
        "debits_cdf",
        "credits_usd",
        "credits_cdf",
        "cloture_usd",
        "cloture_cdf",
      ],
      rt.lignes.map((l) => [
        l.numero,
        l.libelle,
        l.famille,
        formatCsvMontant(l.ouvertureUsd),
        formatCsvMontant(l.ouvertureCdf),
        formatCsvMontant(l.debitsUsd),
        formatCsvMontant(l.debitsCdf),
        formatCsvMontant(l.creditsUsd),
        formatCsvMontant(l.creditsCdf),
        formatCsvMontant(l.clotureUsd),
        formatCsvMontant(l.clotureCdf),
      ])
    );
    filename = "reco-tresorerie-sycebnl.csv";
  } else if (type === "execution-budgetaire") {
    const eb = await getExecutionBudgetaire({
      ...periodSyce,
      strictDates: true,
    });
    csv = toCsv(
      [
        "code",
        "libelle",
        "projet",
        "compte_prefixe",
        "type",
        "budget_usd",
        "budget_cdf",
        "decaissement_usd",
        "decaissement_cdf",
        "engagement_usd",
        "engagement_cdf",
        "realisation_usd",
        "realisation_cdf",
        "disponible_usd",
        "disponible_cdf",
        "taux_usd_pct",
        "taux_cdf_pct",
      ],
      eb.lignes.map((l) => [
        l.code,
        l.libelle,
        l.axe_code || "",
        l.compte_prefixe,
        l.type_ligne === "ressource"
          ? "Ressource"
          : l.type_ligne === "depense"
            ? "Dépense"
            : "Type à préciser",
        formatCsvMontant(l.previsionnelUsd),
        formatCsvMontant(l.previsionnel),
        formatCsvMontant(l.decaissementUsd),
        formatCsvMontant(l.decaissementCdf),
        formatCsvMontant(l.engagementUsd),
        formatCsvMontant(l.engagementCdf ?? l.engagement),
        formatCsvMontant(l.realisationUsd),
        formatCsvMontant(l.realisationCdf),
        formatCsvMontant(l.disponibleUsd),
        formatCsvMontant(l.disponible),
        l.tauxExecutionUsd == null ? "" : l.tauxExecutionUsd,
        l.tauxExecution == null ? "" : l.tauxExecution,
      ])
    );
    filename = "execution-budgetaire-sycebnl.csv";
  } else if (type === "cdr") {
    const etat = await getEtatParClasses({
      classes: [6, 7],
      dateDebut: debut || exercice?.dateDebut,
      dateFin: fin || exercice?.dateFin,
      exerciceId: exercice?.id,
      axeProjetId: projet,
      axeFondsId: fonds,
      axeBailleurId: bailleur,
      strictDates: true,
    });
    const lignes = etat.rows;
    const estUsd = (r: { devise?: string }) =>
      String(r.devise || "CDF").toUpperCase() === "USD";
    const chargesCdf = lignes
      .filter((r) => Number(r.classe) === 6 && !estUsd(r))
      .reduce(
        (s, r) => s + (Number(r.total_debit) - Number(r.total_credit)),
        0
      );
    const chargesUsd = lignes
      .filter((r) => Number(r.classe) === 6 && estUsd(r))
      .reduce(
        (s, r) => s + (Number(r.total_debit) - Number(r.total_credit)),
        0
      );
    const produitsCdf = lignes
      .filter((r) => Number(r.classe) === 7 && !estUsd(r))
      .reduce(
        (s, r) => s + (Number(r.total_credit) - Number(r.total_debit)),
        0
      );
    const produitsUsd = lignes
      .filter((r) => Number(r.classe) === 7 && estUsd(r))
      .reduce(
        (s, r) => s + (Number(r.total_credit) - Number(r.total_debit)),
        0
      );
    const resultatCdf = Math.round((produitsCdf - chargesCdf) * 100) / 100;
    const resultatUsd = Math.round((produitsUsd - chargesUsd) * 100) / 100;
    const lines = [
      "etat;cote;numero;libelle;devise;montant",
      `cdr;charges;;;USD;${formatCsvMontant(chargesUsd)}`,
      `cdr;charges;;;CDF;${formatCsvMontant(chargesCdf)}`,
      `cdr;produits;;;USD;${formatCsvMontant(produitsUsd)}`,
      `cdr;produits;;;CDF;${formatCsvMontant(produitsCdf)}`,
      `cdr;resultat_produits_moins_charges;;;USD;${formatCsvMontant(resultatUsd)}`,
      `cdr;resultat_produits_moins_charges;;;CDF;${formatCsvMontant(resultatCdf)}`,
    ];
    for (const r of lignes) {
      const cote = Number(r.classe) === 6 ? "charges" : "produits";
      const devise = estUsd(r) ? "USD" : "CDF";
      const montant =
        Number(r.classe) === 6
          ? Number(r.total_debit) - Number(r.total_credit)
          : Number(r.total_credit) - Number(r.total_debit);
      lines.push(
        `cdr;${cote};${r.numero};${r.libelle};${devise};${formatCsvMontant(montant)}`
      );
    }
    csv = lines.join("\n");
    filename = "cdr-compte-de-resultat.csv";
  } else if (type === "balance") {
    const bal = await getBalanceConsultation({
      dateDebut: debut || exercice?.dateDebut,
      dateFin: fin || exercice?.dateFin,
      exerciceId: exercice?.id,
      axeProjetId: projet,
      axeFondsId: fonds,
      axeBailleurId: bailleur,
    });
    const parCompte = new Map<
      string,
      {
        numero: string;
        libelle: string;
        ouvCdf: number;
        debitCdf: number;
        creditCdf: number;
        clotureCdf: number;
        ouvUsd: number;
        debitUsd: number;
        creditUsd: number;
        clotureUsd: number;
      }
    >();
    for (const r of bal.rows) {
      const actuel = parCompte.get(r.compte_id) || {
        numero: r.numero,
        libelle: r.libelle,
        ouvCdf: 0,
        debitCdf: 0,
        creditCdf: 0,
        clotureCdf: 0,
        ouvUsd: 0,
        debitUsd: 0,
        creditUsd: 0,
        clotureUsd: 0,
      };
      const ouv = Number(r.ouv_debit || 0) - Number(r.ouv_credit || 0);
      const debit = Number(r.mvt_debit || 0);
      const credit = Number(r.mvt_credit || 0);
      const cloture = ouv + debit - credit;
      if (String(r.devise || "CDF").toUpperCase() === "USD") {
        actuel.ouvUsd += ouv;
        actuel.debitUsd += debit;
        actuel.creditUsd += credit;
        actuel.clotureUsd += cloture;
      } else {
        actuel.ouvCdf += ouv;
        actuel.debitCdf += debit;
        actuel.creditCdf += credit;
        actuel.clotureCdf += cloture;
      }
      parCompte.set(r.compte_id, actuel);
    }
    csv = toCsv(
      [
        "compte",
        "libelle",
        "ouverture_usd",
        "debit_usd",
        "credit_usd",
        "cloture_usd",
        "ouverture_cdf",
        "debit_cdf",
        "credit_cdf",
        "cloture_cdf",
      ],
      [...parCompte.values()].map((r) => [
        r.numero,
        r.libelle,
        formatCsvMontant(r.ouvUsd),
        formatCsvMontant(r.debitUsd),
        formatCsvMontant(r.creditUsd),
        formatCsvMontant(r.clotureUsd),
        formatCsvMontant(r.ouvCdf),
        formatCsvMontant(r.debitCdf),
        formatCsvMontant(r.creditCdf),
        formatCsvMontant(r.clotureCdf),
      ])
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
  } else if (type === "cloture-projet-rapport") {
    const ids = await idsProjetsRestriction();
    if (!projet || !projetAutorise(ids, projet)) {
      return NextResponse.json(
        { erreur: "Projet non autorisé pour ce compte." },
        { status: 403 }
      );
    }
    const rapport = await lireRapportClotureProjet(projet, fin || debut);
    if (!rapport) {
      return NextResponse.json(
        { erreur: "Rapport de clôture introuvable." },
        { status: 404 }
      );
    }
    csv = csvRapportExecutionCloture(rapport);
    filename = `cloture-${rapport.projetCode}-execution.csv`;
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
