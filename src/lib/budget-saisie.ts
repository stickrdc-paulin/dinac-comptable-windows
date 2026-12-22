import { query } from "./db";
import { pieceSalaireOrganisation } from "./rh-personnel";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";
import { getExerciceCourant } from "./exercice";
import { getExecutionBudgetaire } from "./etats-sycebnl";
import {
  estLigneDepenseBudget,
  estLigneRessourceBudget,
  impactCdfPieceSurPrefixe,
  impactUsdPieceSurPrefixe,
  ligneAppartientAuProjet,
  messageAlerteDepassement,
  messageLigneComptesIncompatibles,
  numerosMouvementesPiece,
  receptionFondsExigeLigneRessource,
  type LigneBudgetSaisie,
  type MouvementPieceBudget,
} from "./budget-saisie-regles";

export type PieceBudgetSaisie = {
  axeProjetId?: string;
  budgetLigneId?: string;
  lignes: Array<{
    compteId: string;
    compteNumero?: string;
    debit: number;
    credit: number;
    devise?: string;
  }>;
  /** Extourne / pièce déjà au brouillard avant cette version : ligne facultative. */
  ligneFacultative?: boolean;
  /** Porte Entrée : une réception de fonds exige une ligne de ressources. */
  porteSaisie?: string;
};

async function lireLigneBudget(id: string) {
  const res = await query<
    LigneBudgetSaisie & {
      montant_previsionnel: string;
      montant_previsionnel_usd: string;
      exercice_id: string;
    }
  >(
    `SELECT id, code, libelle, compte_prefixe, axe_projet_id, actif, type_ligne,
            montant_previsionnel::text,
            COALESCE(montant_previsionnel_usd, 0)::text AS montant_previsionnel_usd,
            exercice_id
     FROM budget_lignes WHERE id = $1`,
    [id]
  );
  return res.rows[0] || null;
}

export async function assertLigneBudgetSaisie(piece: PieceBudgetSaisie) {
  await ensureSycebnlSchema();
  const budgetLigneId = String(piece.budgetLigneId || "").trim();
  if (!budgetLigneId) {
    if (piece.ligneFacultative) return null;
    throw new Error("Ligne budgétaire obligatoire sur chaque écriture.");
  }
  const ligne = await lireLigneBudget(budgetLigneId);
  if (!ligne) throw new Error("Ligne budgétaire introuvable.");
  const mouvements = await mouvementsPiece(piece.lignes);
  const salaireOrganisation =
    !String(piece.axeProjetId || "").trim() &&
    pieceSalaireOrganisation({
      axeProjetId: piece.axeProjetId,
      lignes: mouvements.map((m) => ({ numero: m.compteNumero })),
    });
  if (!piece.axeProjetId && !salaireOrganisation) {
    throw new Error("Axe projet obligatoire sur chaque écriture.");
  }
  if (salaireOrganisation) {
    if (String(ligne.axe_projet_id || "").trim()) {
      throw new Error(
        "La ligne du personnel de l’organisation ne porte pas de projet."
      );
    }
  } else if (!ligneAppartientAuProjet(ligne, piece.axeProjetId || "")) {
    throw new Error(
      "La ligne budgétaire doit appartenir au budget du projet choisi."
    );
  }
  if (
    !piece.ligneFacultative &&
    receptionFondsExigeLigneRessource({ porteSaisie: piece.porteSaisie }) &&
    !estLigneRessourceBudget(ligne)
  ) {
    throw new Error(
      "Sur la porte Entrée, choisir une ligne Ressource du projet."
    );
  }
  const porte = String(piece.porteSaisie || "").trim().toUpperCase();
  if (
    !piece.ligneFacultative &&
    (porte === "SORTIE" || porte === "ACHAT") &&
    !estLigneDepenseBudget(ligne)
  ) {
    throw new Error(
      "Sur Sortie et achats à crédit, choisir une ligne Dépense du projet."
    );
  }
  const comptes = numerosMouvementesPiece(mouvements);
  const refusPrefixe = messageLigneComptesIncompatibles({
    code: ligne.code,
    libelle: ligne.libelle,
    prefixe: ligne.compte_prefixe,
    comptes,
  });
  if (refusPrefixe) throw new Error(refusPrefixe);
  return ligne;
}

async function mouvementsPiece(
  lignes: PieceBudgetSaisie["lignes"]
): Promise<MouvementPieceBudget[]> {
  const ids = [...new Set(lignes.map((l) => l.compteId).filter(Boolean))];
  const numeros = new Map<string, string>();
  if (ids.length) {
    const res = await query<{ id: string; numero: string }>(
      `SELECT id, numero FROM comptes WHERE id = ANY($1::uuid[])`,
      [ids]
    );
    for (const r of res.rows) numeros.set(r.id, r.numero);
  }
  return lignes.map((l) => ({
    compteNumero: numeros.get(l.compteId) || String(l.compteNumero || ""),
    debit: Number(l.debit || 0),
    credit: Number(l.credit || 0),
    devise: String(l.devise || "CDF"),
  }));
}

export async function alerteDepassementBudget(
  piece: PieceBudgetSaisie
): Promise<string | null> {
  const ligne = await assertLigneBudgetSaisie({
    ...piece,
    ligneFacultative: true,
  });
  if (!ligne) return null;
  const exercice = await getExerciceCourant();
  if (!exercice?.id) return null;
  const execution = await getExecutionBudgetaire({
    exerciceId: exercice.id,
    dateDebut: exercice.dateDebut,
    dateFin: exercice.dateFin,
    axeProjetId: piece.axeProjetId,
    strictDates: true,
  });
  const actuelle = execution.lignes.find((l) => l.id === ligne.id);
  const mouvements = await mouvementsPiece(piece.lignes);
  const messages: string[] = [];
  const impactUsd = impactUsdPieceSurPrefixe(mouvements, ligne.compte_prefixe);
  if (impactUsd > 0) {
    const alerteUsd = messageAlerteDepassement({
      code: ligne.code,
      libelle: ligne.libelle,
      previsionnel: Number(ligne.montant_previsionnel_usd || 0),
      realisationApres:
        Math.round((Number(actuelle?.realisationUsd || 0) + impactUsd) * 100) / 100,
      devise: "USD",
    });
    if (alerteUsd) messages.push(alerteUsd);
  }
  const impactCdf = impactCdfPieceSurPrefixe(mouvements, ligne.compte_prefixe);
  if (impactCdf > 0) {
    const alerteCdf = messageAlerteDepassement({
      code: ligne.code,
      libelle: ligne.libelle,
      previsionnel: Number(ligne.montant_previsionnel || 0),
      realisationApres:
        Math.round((Number(actuelle?.realisationCdf || 0) + impactCdf) * 100) / 100,
      devise: "CDF",
    });
    if (alerteCdf) messages.push(alerteCdf);
  }
  return messages.length ? messages.join(" ") : null;
}
