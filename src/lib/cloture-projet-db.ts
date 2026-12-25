import { query, withTransaction } from "./db";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";
import { createEcritureEquilibree } from "./accounting";
import { CANAL_JOURNAL } from "./canal-journal";
import { getAxeById, listAxesProjetAll } from "./axes";
import { idsProjetsRestriction, projetAutorise } from "./droits-projets";
import {
  dateIsoValide,
  dateJourLubumbashi,
  messageDatesProjet,
} from "./projet-periode";
import { getExecutionBudgetaire } from "./etats-sycebnl";
import { roundMoney } from "./currency";
import {
  COMPTES_FONDS_CLOTURE,
  construirePiecesChoixFonds,
  construireRapportExecutionCloture,
  isChoixFondsCloture,
  lignesRapportDepuisSoldes,
  normaliserRapportExecutionCloture,
  messageConfirmationClotureProjet,
  refusProjetCibleTransfert,
  reliquatDepuisFonds,
  validerChoixFondsCloture,
  type ClotureEnregistree,
  type EtatClotureProjet,
  type LigneRapportClotureBrute,
  type PieceProposeeCloture,
  type ProjetCibleCloture,
  type RapportExecutionCloture,
  type SoldeClotureProjet,
  type TresorerieCloture,
} from "./cloture-projet";

export type {
  EtatClotureProjet,
  PieceProposeeCloture,
  SoldeClotureProjet,
  RapportExecutionCloture,
};

const RELIQUAT_VIDE = { usd: 0, cdf: 0, aReliquat: false };

export async function listProjetsCloture() {
  await ensureSycebnlSchema();
  const axes = await listAxesProjetAll();
  const ids = await idsProjetsRestriction();
  return axes.filter((a) => projetAutorise(ids, a.id));
}

async function lireClotureEnregistree(
  axeProjetId: string
): Promise<(ClotureEnregistree & { rapport: RapportExecutionCloture | null }) | null> {
  const res = await query<{
    date_cloture: string;
    choix_fonds: string | null;
    accord_bailleur: string | null;
    projet_cible_id: string | null;
    pieces: unknown;
    rapport: unknown;
  }>(
    `SELECT date_cloture::text, choix_fonds, accord_bailleur,
            projet_cible_id::text, pieces, rapport
     FROM projet_clotures
     WHERE axe_projet_id = $1
       AND EXISTS (
         SELECT 1 FROM axes_analytiques a
         WHERE a.id = projet_clotures.axe_projet_id
           AND a.livre = NULLIF(current_setting('dinac.livre', true), '')
       )
     ORDER BY cree_le DESC
     LIMIT 1`,
    [axeProjetId]
  );
  const row = res.rows[0];
  if (!row) return null;
  const pieces = Array.isArray(row.pieces)
    ? (row.pieces as { devise: string; piece: string; montant: number }[])
    : [];
  const rapport =
    row.rapport && typeof row.rapport === "object"
      ? normaliserRapportExecutionCloture(row.rapport as RapportExecutionCloture)
      : null;
  return {
    dateCloture: row.date_cloture,
    choixFonds: isChoixFondsCloture(row.choix_fonds) ? row.choix_fonds : null,
    accordBailleur: row.accord_bailleur,
    projetCibleId: row.projet_cible_id,
    pieces,
    rapport,
  };
}

async function lireTresorerieProjet(
  axeProjetId: string,
  date: string | null
): Promise<TresorerieCloture[]> {
  const res = await query<{
    numero: string;
    libelle: string;
    devise: string;
    solde: string;
  }>(
    `SELECT c.numero, c.libelle,
            CASE WHEN UPPER(COALESCE(NULLIF(TRIM(l.devise), ''), 'CDF')) = 'USD'
                 THEN 'USD' ELSE 'CDF' END AS devise,
            COALESCE(SUM(l.debit - l.credit), 0)::text AS solde
     FROM lignes_ecriture l
     JOIN ecritures e ON e.id = l.ecriture_id
     JOIN comptes c ON c.id = l.compte_id
     WHERE l.axe_projet_id = $1
       AND e.livre = NULLIF(current_setting('dinac.livre', true), '')
       AND l.livre = NULLIF(current_setting('dinac.livre', true), '')
       AND c.classe = 5
       AND ($2::date IS NULL OR e.date_ecriture <= $2::date)
     GROUP BY c.numero, c.libelle, 3
     ORDER BY c.numero, 3 DESC`,
    [axeProjetId, date || null]
  );
  const map = new Map<string, TresorerieCloture>();
  for (const r of res.rows) {
    const actuel = map.get(r.numero) || {
      numero: r.numero,
      libelle: r.libelle,
      usd: 0,
      cdf: 0,
    };
    const solde = roundMoney(Math.max(0, Number(r.solde || 0)));
    if (r.devise === "USD") actuel.usd = solde;
    else actuel.cdf = solde;
    map.set(r.numero, actuel);
  }
  return [...map.values()];
}

async function construireRapportProjet(opts: {
  axeId: string;
  code: string;
  libelle: string;
  dateCloture: string;
  dateOuverture: string | null;
  soldes: SoldeClotureProjet[];
  reliquatUsd: number;
  reliquatCdf: number;
}): Promise<RapportExecutionCloture> {
  let depenses: LigneRapportClotureBrute[] = [];
  let produits: LigneRapportClotureBrute[] = [];
  try {
    const exec = await getExecutionBudgetaire({
      axeProjetId: opts.axeId,
      dateDebut: opts.dateOuverture || undefined,
      dateFin: opts.dateCloture || undefined,
      strictDates: true,
    });
    for (const l of exec.lignes) {
      const ligne: LigneRapportClotureBrute = {
        code: l.code,
        libelle: l.libelle,
        nature: l.type_ligne === "ressource" ? "produit" : "depense",
        budgetUsd: roundMoney(Number(l.previsionnelUsd || 0)),
        budgetCdf: roundMoney(Number(l.previsionnel || 0)),
        realiseUsd: roundMoney(Number(l.realisationUsd || 0)),
        realiseCdf: roundMoney(Number(l.realisationCdf || 0)),
      };
      if (ligne.nature === "produit") produits.push(ligne);
      else depenses.push(ligne);
    }
  } catch {
    depenses = [];
    produits = [];
  }
  if (depenses.length === 0 && produits.length === 0) {
    const depuisSoldes = lignesRapportDepuisSoldes(opts.soldes);
    depenses = depuisSoldes.depenses;
    produits = depuisSoldes.produits;
  }
  return construireRapportExecutionCloture({
    projetCode: opts.code,
    projetLibelle: opts.libelle,
    dateCloture: opts.dateCloture,
    depenses,
    produits,
    fondsNonUtilisesUsd: opts.reliquatUsd,
    fondsNonUtilisesCdf: opts.reliquatCdf,
  });
}

export async function lireEtatClotureProjet(
  axeProjetId: string | null | undefined,
  dateCloture?: string | null
): Promise<EtatClotureProjet> {
  await ensureSycebnlSchema();
  const vide: EtatClotureProjet = {
    projet: null,
    soldes: [],
    fondsNonConsommes: [],
    engagements: { usd: 0, cdf: 0 },
    piecesProposees: [],
    alertes: [],
    rapport: null,
    reliquat: RELIQUAT_VIDE,
    tresorerie: [],
    projetsCibles: [],
    clotureEnregistree: null,
  };
  const id = String(axeProjetId || "").trim();
  if (!id) return vide;
  const idsLecture = await idsProjetsRestriction();
  if (!projetAutorise(idsLecture, id)) return vide;
  const axe = await getAxeById(id);
  if (!axe || axe.type_axe !== "projet") return vide;

  const date = dateIsoValide(dateCloture || "")
    ? String(dateCloture)
    : String(axe.date_cloture || axe.date_fin || "");

  const soldesRes = await query<{
    numero: string;
    libelle: string;
    devise: string;
    debit: string;
    credit: string;
  }>(
    `SELECT c.numero, c.libelle,
            CASE WHEN UPPER(COALESCE(NULLIF(TRIM(l.devise), ''), 'CDF')) = 'USD'
                 THEN 'USD' ELSE 'CDF' END AS devise,
            COALESCE(SUM(l.debit), 0)::text AS debit,
            COALESCE(SUM(l.credit), 0)::text AS credit
     FROM lignes_ecriture l
     JOIN ecritures e ON e.id = l.ecriture_id
     JOIN comptes c ON c.id = l.compte_id
     WHERE l.axe_projet_id = $1
       AND e.livre = NULLIF(current_setting('dinac.livre', true), '')
       AND l.livre = NULLIF(current_setting('dinac.livre', true), '')
       AND ($2::date IS NULL OR e.date_ecriture <= $2::date)
     GROUP BY c.numero, c.libelle, 3
     ORDER BY c.numero, 3 DESC`,
    [id, date || null]
  );

  const soldes: SoldeClotureProjet[] = soldesRes.rows.map((r) => {
    const debit = roundMoney(Number(r.debit || 0));
    const credit = roundMoney(Number(r.credit || 0));
    return {
      numero: r.numero,
      libelle: r.libelle,
      devise: r.devise === "USD" ? "USD" : "CDF",
      debit,
      credit,
      solde: roundMoney(debit - credit),
    };
  });

  const fondsNonConsommes = COMPTES_FONDS_CLOTURE.map((compte) => {
    const usd = soldes.find((s) => s.numero === compte && s.devise === "USD");
    const cdf = soldes.find((s) => s.numero === compte && s.devise === "CDF");
    return {
      compte,
      usd: roundMoney(Math.max(0, (usd?.credit || 0) - (usd?.debit || 0))),
      cdf: roundMoney(Math.max(0, (cdf?.credit || 0) - (cdf?.debit || 0))),
    };
  });
  const reliquat = reliquatDepuisFonds(fondsNonConsommes);

  const eng = await query<{ cdf: string; usd: string }>(
    `SELECT COALESCE(SUM(COALESCE(montant_engagement, 0)), 0)::text AS cdf,
            COALESCE(SUM(COALESCE(montant_engagement_usd, 0)), 0)::text AS usd
     FROM budget_lignes
     WHERE axe_projet_id = $1 AND actif = TRUE
       AND livre = NULLIF(current_setting('dinac.livre', true), '')`,
    [id]
  );
  const engagements = {
    usd: roundMoney(Number(eng.rows[0]?.usd || 0)),
    cdf: roundMoney(Number(eng.rows[0]?.cdf || 0)),
  };

  const tresorerie = await lireTresorerieProjet(id, date || null);
  const aujourdhui = dateJourLubumbashi();
  const projetsCibles: ProjetCibleCloture[] = (await listAxesProjetAll())
    .filter((a) => {
      if (a.id === id || !projetAutorise(idsLecture, a.id)) return false;
      return (
        refusProjetCibleTransfert({
          projet: {
            code: a.code,
            dateOuverture: a.date_ouverture,
            dateDebutPreparation: a.date_debut_preparation,
            dateDebutExecution: a.date_debut_execution,
            dateFin: a.date_fin,
            clos: Boolean(a.clos),
          },
          dateCloture: date,
          aujourdhui,
        }) == null
      );
    })
    .map((a) => ({ id: a.id, code: a.code, libelle: a.libelle }));

  const enregistree = axe.clos ? await lireClotureEnregistree(id) : null;
  const rapport =
    enregistree?.rapport ||
    (await construireRapportProjet({
      axeId: id,
      code: axe.code,
      libelle: axe.libelle,
      dateCloture: date,
      dateOuverture: axe.date_ouverture || null,
      soldes,
      reliquatUsd: reliquat.usd,
      reliquatCdf: reliquat.cdf,
    }));

  const alertes: string[] = [];
  const manque = messageDatesProjet({
    code: axe.code,
    dateOuverture: axe.date_ouverture,
    dateDebutPreparation: axe.date_debut_preparation,
    dateDebutExecution: axe.date_debut_execution,
    dateFin: axe.date_fin,
  });
  if (manque) alertes.push("Les dates du projet doivent être renseignées avant la clôture.");
  if (axe.clos) alertes.push("Ce projet est déjà clos.");
  if (date && axe.date_ouverture && date < axe.date_ouverture) {
    alertes.push("La date de clôture ne peut pas précéder l’ouverture.");
  }
  if (date && axe.date_fin && date > axe.date_fin) {
    alertes.push("La date de clôture ne peut pas dépasser la date de fin en vigueur.");
  }
  if (dateCloture && !dateIsoValide(dateCloture)) {
    alertes.push("La date de clôture est invalide.");
  }

  return {
    projet: {
      id: axe.id,
      code: axe.code,
      libelle: axe.libelle,
      dateOuverture: axe.date_ouverture || null,
      dateDebutPreparation: axe.date_debut_preparation || null,
      dateDebutExecution: axe.date_debut_execution || null,
      dateFin: axe.date_fin || null,
      clos: Boolean(axe.clos),
      dateCloture: axe.date_cloture || null,
    },
    soldes,
    fondsNonConsommes,
    engagements,
    piecesProposees: [],
    alertes,
    rapport,
    reliquat,
    tresorerie,
    projetsCibles,
    clotureEnregistree: enregistree
      ? {
          dateCloture: enregistree.dateCloture,
          choixFonds: enregistree.choixFonds,
          accordBailleur: enregistree.accordBailleur,
          projetCibleId: enregistree.projetCibleId,
          pieces: enregistree.pieces,
        }
      : null,
  };
}

async function compteId(numero: string) {
  const res = await query<{ id: string }>(
    `SELECT id FROM comptes WHERE numero = $1 AND actif = TRUE LIMIT 1`,
    [numero]
  );
  return res.rows[0]?.id || null;
}

async function ecrirePieceCloture(opts: {
  piece: PieceProposeeCloture;
  dateCloture: string;
  utilisateurId: string;
  projetSourceId: string;
  projetSourceCode: string;
  clotureProjet: boolean;
  rang: number;
}) {
  const debitId = await compteId(opts.piece.debitNumero);
  const creditId = await compteId(opts.piece.creditNumero);
  if (!debitId || !creditId) throw new Error("COMPTE_HORS_PLAN");
  const axe = opts.piece.axeProjetId || opts.projetSourceId;
  const suffixe = opts.piece.piece === "cible" ? "CIBLE" : opts.piece.debitNumero;
  const ref = `CP-${opts.projetSourceCode}-${suffixe}-${opts.piece.creditNumero}-${opts.piece.devise}-${opts.rang}`;
  await createEcritureEquilibree({
    canal: CANAL_JOURNAL,
    journalCode: "OD",
    dateEcriture: opts.dateCloture,
    piece: ref,
    libelle: opts.piece.libelle,
    utilisateurId: opts.utilisateurId,
    axeProjetId: axe,
    clotureProjet: opts.clotureProjet,
    horsBudget: true,
    skipAutoNeutralisation: true,
    pieceJustifieeAbsence: true,
    motifAbsencePiece: "Clôture de projet — sort des fonds non utilisés",
    lignes: [
      {
        compteId: debitId,
        debit: opts.piece.montant,
        credit: 0,
        devise: opts.piece.devise,
        axeProjetId: axe,
      },
      {
        compteId: creditId,
        debit: 0,
        credit: opts.piece.montant,
        devise: opts.piece.devise,
        axeProjetId: axe,
      },
    ],
  });
  return { devise: opts.piece.devise, piece: ref, montant: opts.piece.montant };
}

export async function cloturerProjet(opts: {
  axeProjetId: string;
  dateCloture: string;
  confirmation: string;
  utilisateurId: string;
  motif?: string;
  choixFonds?: string | null;
  accordBailleur?: string | null;
  projetCibleId?: string | null;
}) {
  const etat = await lireEtatClotureProjet(opts.axeProjetId, opts.dateCloture);
  if (!etat.projet) throw new Error("AXE_INTROUVABLE");
  if (etat.projet.clos) throw new Error(`PROJET_CLOS:${etat.projet.code}`);
  if (!dateIsoValide(opts.dateCloture)) throw new Error("DATE_INVALIDE");
  if (etat.alertes.length) throw new Error(etat.alertes[0]);
  const attendu = messageConfirmationClotureProjet(etat.projet.code);
  if (String(opts.confirmation || "").trim() !== attendu) {
    throw new Error("CONFIRMATION_CLOTURE_PROJET");
  }
  if (!etat.rapport) throw new Error("RAPPORT_CLOTURE_ABSENT");

  const validation = validerChoixFondsCloture({
    reliquat: etat.reliquat,
    choix: opts.choixFonds,
    accordBailleur: opts.accordBailleur,
    projetCibleId: opts.projetCibleId,
    projetSourceId: etat.projet.id,
    projetsCiblesIds: etat.projetsCibles.map((p) => p.id),
  });
  if (!validation.ok) throw new Error(validation.erreur);

  const construites = construirePiecesChoixFonds({
    choix: validation.choix,
    fondsNonConsommes: etat.fondsNonConsommes,
    tresorerie: etat.tresorerie,
    projetSourceId: etat.projet.id,
    projetCibleId: opts.projetCibleId,
  });
  if (construites.erreur) throw new Error(construites.erreur);

  if (validation.choix === "transfert_projet") {
    const cibleId = String(opts.projetCibleId || "").trim();
    const ids = await idsProjetsRestriction();
    if (!projetAutorise(ids, cibleId)) throw new Error("PROJET_CIBLE_INVALIDE");
    const cible = await getAxeById(cibleId);
    const refusCible = refusProjetCibleTransfert({
      projet: cible
        ? {
            code: cible.code,
            dateOuverture: cible.date_ouverture,
            dateDebutPreparation: cible.date_debut_preparation,
            dateDebutExecution: cible.date_debut_execution,
            dateFin: cible.date_fin,
            clos: Boolean(cible.clos),
          }
        : null,
      dateCloture: opts.dateCloture,
    });
    if (refusCible) throw new Error("PROJET_CIBLE_INVALIDE");
  }

  await withTransaction(async () => {
    const ecrites: { devise: string; piece: string; montant: number }[] = [];
    let rang = 1;
    for (const piece of construites.pieces) {
      const cible = piece.piece === "cible";
      ecrites.push(
        await ecrirePieceCloture({
          piece,
          dateCloture: opts.dateCloture,
          utilisateurId: opts.utilisateurId,
          projetSourceId: etat.projet!.id,
          projetSourceCode: etat.projet!.code,
          clotureProjet: !cible,
          rang,
        })
      );
      rang += 1;
    }

    await query(
      `UPDATE axes_analytiques
       SET clos = TRUE, date_cloture = $2::date
       WHERE id = $1 AND type_axe = 'projet'
         AND livre = NULLIF(current_setting('dinac.livre', true), '')`,
      [etat.projet!.id, opts.dateCloture]
    );
    await query(
      `INSERT INTO projet_clotures
         (axe_projet_id, date_cloture, utilisateur_id, motif, pieces,
          rapport, choix_fonds, accord_bailleur, projet_cible_id)
       VALUES ($1, $2::date, $3, $4, $5::jsonb, $6::jsonb, $7, $8, $9)`,
      [
        etat.projet!.id,
        opts.dateCloture,
        opts.utilisateurId,
        String(opts.motif || "").trim() || null,
        JSON.stringify(ecrites),
        JSON.stringify(etat.rapport),
        validation.choix,
        validation.choix === "fonds_propres"
          ? String(opts.accordBailleur || "").trim()
          : null,
        validation.choix === "transfert_projet"
          ? String(opts.projetCibleId || "").trim()
          : null,
      ]
    );
    await query(
      `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
       VALUES ($1, 'cloture_projet', 'axe_analytique', $2, $3::jsonb)`,
      [
        opts.utilisateurId,
        etat.projet!.id,
        JSON.stringify({
          code: etat.projet!.code,
          date_cloture: opts.dateCloture,
          choix_fonds: validation.choix,
          pieces: ecrites,
        }),
      ]
    );
    return ecrites;
  });
  return lireEtatClotureProjet(etat.projet.id, opts.dateCloture);
}

export async function lireRapportClotureProjet(
  axeProjetId: string | null | undefined,
  dateCloture?: string | null
) {
  const etat = await lireEtatClotureProjet(axeProjetId, dateCloture);
  return etat.rapport;
}
