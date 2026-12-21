/**
 * Règles métier SYCEBNL — CJS pour Electron (dinac-desktop v0.1.8) et Node seed.
 * Même logique que rules.js ; ne crée pas d’app neuve.
 */

"use strict";

function roundMoney(n) {
  return Math.round(Number(n || 0) * 100) / 100;
}

function isBalanced(lignes) {
  const debit = roundMoney(
    (lignes || []).reduce(
      (s, l) => s + Number(l.debit || 0) * Number(l.taux_cdf != null ? l.taux_cdf : 1),
      0
    )
  );
  const credit = roundMoney(
    (lignes || []).reduce(
      (s, l) => s + Number(l.credit || 0) * Number(l.taux_cdf != null ? l.taux_cdf : 1),
      0
    )
  );
  return Math.abs(debit - credit) < 0.02 && debit > 0;
}

function isTresorerieJournal(journal, journauxMeta) {
  if (!journal) return false;
  if (typeof journal.tresorerie === "boolean") return journal.tresorerie;
  const code = String(journal.code || journal).toUpperCase();
  const meta = (journauxMeta || []).find((j) => j.code === code);
  if (meta) return !!meta.tresorerie;
  return code === "BQ" || code === "CA" || code === "MM";
}

function ligneToucheCharge(lignes, comptesById) {
  for (const l of lignes || []) {
    const id = l.compteId || l.compte_id;
    const c = comptesById && comptesById.get ? comptesById.get(id) : null;
    if (c && (c.type_compte === "charge" || Number(c.classe) === 6)) return true;
  }
  return false;
}

function validateEcritureSycebnl(input) {
  const lignes = input.lignes || [];
  const comptes = input.comptes || [];
  const journaux = input.journaux || [];
  const journalCode = String(input.journalCode || "").toUpperCase();
  const journal =
    journaux.find((j) => String(j.code).toUpperCase() === journalCode) || null;

  if (!journal && journaux.length) {
    return { ok: false, code: "JOURNAL_INCONNU", message: "Journal inconnu." };
  }
  if (lignes.length < 2) {
    return {
      ok: false,
      code: "LIGNES_INSUFFISANTES",
      message: "Deux lignes minimum.",
    };
  }
  if (!isBalanced(lignes)) {
    return {
      ok: false,
      code: "ECRITURE_NON_EQUILIBREE",
      message: "Débit ≠ crédit.",
    };
  }

  const byId = new Map(comptes.map((c) => [c.id, c]));
  const byNum = new Map(comptes.map((c) => [String(c.numero), c]));

  for (const l of lignes) {
    if (
      (Number(l.debit) > 0 && Number(l.credit) > 0) ||
      (Number(l.debit) <= 0 && Number(l.credit) <= 0)
    ) {
      return { ok: false, code: "LIGNE_INVALIDE", message: "Ligne D/C invalide." };
    }
    const id = l.compteId || l.compte_id;
    const c = byId.get(id) || byNum.get(String(l.compte_numero || ""));
    if (!c) {
      return { ok: false, code: "COMPTE_INCONNU", message: "Compte inconnu." };
    }
    if (c.autorise_saisie === false || c.actif === false) {
      return {
        ok: false,
        code: "COMPTE_NON_AUTORISE",
        message: `Compte ${c.numero} non autorisé à la saisie SYCEBNL.`,
      };
    }
    if (
      c.type_compte === "hors_bilan" ||
      Number(c.classe) < 1 ||
      Number(c.classe) > 7
    ) {
      return {
        ok: false,
        code: "COMPTE_HORS_BILAN",
        message: `Compte ${c.numero} hors classes 1–7 : il ne peut pas entrer au bilan.`,
      };
    }
  }

  const needPiece =
    isTresorerieJournal(journal || { code: journalCode }, journaux) ||
    ligneToucheCharge(lignes, byId);

  const hasPiece =
    !!(input.pieceJointeId || input.piece_jointe_id) ||
    !!(input.pieceFichier || input.piece_fichier) ||
    !!(input.pieceJointeNom || input.piece_jointe_nom) ||
    (!!String(input.piece || "").trim() && input.acceptPieceTexte === true);

  const absenceJustifiee =
    !!(input.pieceJustifieeAbsence || input.piece_justifiee_absence) &&
    !!String(input.motifAbsencePiece || input.motif_absence_piece || "").trim();

  if (needPiece && !hasPiece && !absenceJustifiee) {
    return {
      ok: false,
      code: "PIECE_REQUISE",
      message:
        "Pièce jointe obligatoire (ou motif d’absence) pour trésorerie / dépense.",
    };
  }

  if (input.requireAxeProjet) {
    const axe =
      input.axeProjetId ||
      input.axe_projet_id ||
      (lignes[0] && (lignes[0].axeProjetId || lignes[0].axe_projet_id));
    if (!axe) {
      return {
        ok: false,
        code: "AXE_PROJET_REQUIS",
        message: "Axe projet requis pour ce profil.",
      };
    }
  }

  return { ok: true };
}

function comptesAutorises(comptes) {
  return (comptes || []).filter(
    (c) => c.actif !== false && c.autorise_saisie !== false
  );
}

module.exports = {
  roundMoney,
  isBalanced,
  isTresorerieJournal,
  validateEcritureSycebnl,
  comptesAutorises,
  UI_SIGLE: "SYCEBNL",
};
