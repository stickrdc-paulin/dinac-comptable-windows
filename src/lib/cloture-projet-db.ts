import { query } from "./db";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";
import { createEcritureEquilibree } from "./accounting";
import { CANAL_JOURNAL } from "./canal-journal";
import { getAxeById, listAxesProjetAll } from "./axes";
import { idsProjetsRestriction, projetAutorise } from "./droits-projets";
import { dateIsoValide, messageDatesProjet } from "./projet-periode";
import type {
  EtatClotureProjet,
  PieceProposeeCloture,
  SoldeClotureProjet,
} from "./cloture-projet";

export type { EtatClotureProjet, PieceProposeeCloture, SoldeClotureProjet };

function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

export async function listProjetsCloture() {
  await ensureSycebnlSchema();
  const axes = await listAxesProjetAll();
  const ids = await idsProjetsRestriction();
  return axes.filter((a) => projetAutorise(ids, a.id));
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
  };
  const id = String(axeProjetId || "").trim();
  if (!id) return vide;
  const axe = await getAxeById(id);
  if (!axe || axe.type_axe !== "projet") return vide;

  const date = dateIsoValide(dateCloture || "")
    ? String(dateCloture)
    : String(axe.date_fin || "");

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

  const fondsNonConsommes = ["162000", "462000"].map((compte) => {
    const usd = soldes.find((s) => s.numero === compte && s.devise === "USD");
    const cdf = soldes.find((s) => s.numero === compte && s.devise === "CDF");
    return {
      compte,
      usd: roundMoney(Math.max(0, (usd?.credit || 0) - (usd?.debit || 0))),
      cdf: roundMoney(Math.max(0, (cdf?.credit || 0) - (cdf?.debit || 0))),
    };
  });

  const eng = await query<{ cdf: string }>(
    `SELECT COALESCE(SUM(COALESCE(montant_engagement, 0)), 0)::text AS cdf
     FROM budget_lignes
     WHERE axe_projet_id = $1 AND actif = TRUE`,
    [id]
  );
  // L’engagement budgétaire est tenu en CDF natif. L’USD reste 0,00
  // tant qu’aucun engagement USD n’est saisi. Aucune conversion.
  const engagements = {
    usd: 0,
    cdf: roundMoney(Number(eng.rows[0]?.cdf || 0)),
  };

  const piecesProposees: PieceProposeeCloture[] = [];
  for (const fonds of fondsNonConsommes) {
    for (const devise of ["USD", "CDF"] as const) {
      const montant = devise === "USD" ? fonds.usd : fonds.cdf;
      if (montant < 0.005) continue;
      piecesProposees.push({
        devise,
        debitNumero: fonds.compte,
        creditNumero: "165000",
        montant,
        libelle: `Fonds non consommés ${fonds.compte} — ${devise}`,
      });
    }
  }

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
    piecesProposees,
    alertes,
  };
}

async function compteId(numero: string) {
  const res = await query<{ id: string }>(
    `SELECT id FROM comptes WHERE numero = $1 AND actif = TRUE LIMIT 1`,
    [numero]
  );
  return res.rows[0]?.id || null;
}

export async function cloturerProjet(opts: {
  axeProjetId: string;
  dateCloture: string;
  confirmation: string;
  utilisateurId: string;
  motif?: string;
}) {
  const etat = await lireEtatClotureProjet(opts.axeProjetId, opts.dateCloture);
  if (!etat.projet) throw new Error("AXE_INTROUVABLE");
  if (etat.projet.clos) throw new Error(`PROJET_CLOS:${etat.projet.code}`);
  if (!dateIsoValide(opts.dateCloture)) throw new Error("DATE_INVALIDE");
  if (etat.alertes.length) throw new Error(etat.alertes[0]);
  const attendu = `clôturer le projet ${etat.projet.code}`;
  if (String(opts.confirmation || "").trim() !== attendu) {
    throw new Error("CONFIRMATION_CLOTURE_PROJET");
  }

  const piecesEcrites: { devise: string; piece: string; montant: number }[] = [];
  for (const piece of etat.piecesProposees) {
    const debitId = await compteId(piece.debitNumero);
    const creditId = await compteId(piece.creditNumero);
    if (!debitId || !creditId) throw new Error("COMPTE_HORS_PLAN");
    const ref = `CP-${etat.projet.code}-${piece.debitNumero}-${piece.devise}`;
    await createEcritureEquilibree({
      canal: CANAL_JOURNAL,
      journalCode: "OD",
      dateEcriture: opts.dateCloture,
      piece: ref,
      libelle: piece.libelle,
      utilisateurId: opts.utilisateurId,
      axeProjetId: etat.projet.id,
      clotureProjet: true,
      horsBudget: true,
      pieceJustifieeAbsence: true,
      motifAbsencePiece: "Clôture de projet — fonds non consommés",
      lignes: [
        {
          compteId: debitId,
          debit: piece.montant,
          credit: 0,
          devise: piece.devise,
        },
        {
          compteId: creditId,
          debit: 0,
          credit: piece.montant,
          devise: piece.devise,
        },
      ],
    });
    piecesEcrites.push({
      devise: piece.devise,
      piece: ref,
      montant: piece.montant,
    });
  }

  await query(
    `UPDATE axes_analytiques
     SET clos = TRUE, date_cloture = $2::date
     WHERE id = $1 AND type_axe = 'projet'`,
    [etat.projet.id, opts.dateCloture]
  );
  await query(
    `INSERT INTO projet_clotures
       (axe_projet_id, date_cloture, utilisateur_id, motif, pieces)
     VALUES ($1, $2::date, $3, $4, $5::jsonb)`,
    [
      etat.projet.id,
      opts.dateCloture,
      opts.utilisateurId,
      String(opts.motif || "").trim() || null,
      JSON.stringify(piecesEcrites),
    ]
  );
  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
     VALUES ($1, 'cloture_projet', 'axe_analytique', $2, $3::jsonb)`,
    [
      opts.utilisateurId,
      etat.projet.id,
      JSON.stringify({
        code: etat.projet.code,
        date_cloture: opts.dateCloture,
        pieces: piecesEcrites,
      }),
    ]
  );
  return lireEtatClotureProjet(etat.projet.id, opts.dateCloture);
}
