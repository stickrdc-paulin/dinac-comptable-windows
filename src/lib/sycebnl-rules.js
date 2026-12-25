/** Vendored from dinac-referentiel-sycebnl/rules.js — C2 règles unifiées serveur. */
/**
 * Règles SYCEBNL — ESM pour Vite (dinac-android v0.1.8).
 * Miroir de rules.cjs (Electron / Node). Extension, pas une app neuve.
 */

export function roundMoney(n) {
  return Math.round(Number(n || 0) * 100) / 100;
}

/** Tolérance d’équilibre après arrondi centime (demi-centime). */
export const EQUILIBRE_TOLERANCE = 0.005;

export function isBalancedContrevaleur(lignes) {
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
  return Math.abs(debit - credit) < EQUILIBRE_TOLERANCE && debit > 0;
}

/** Totaux natifs par devise de ligne (défaut CDF). */
export function totauxNatifParDevise(lignes) {
  const out = {
    CDF: { debit: 0, credit: 0 },
    USD: { debit: 0, credit: 0 },
  };
  for (const l of lignes || []) {
    const raw = String(l.devise || l.devise_saisie || "CDF")
      .trim()
      .toUpperCase();
    const d = raw === "USD" ? "USD" : "CDF";
    out[d].debit = roundMoney(out[d].debit + Number(l.debit || 0));
    out[d].credit = roundMoney(out[d].credit + Number(l.credit || 0));
  }
  return out;
}

/** Débit = crédit dans chaque devise native présente. */
export function isBalancedNatifParDevise(lignes) {
  const totaux = totauxNatifParDevise(lignes);
  let any = false;
  for (const devise of ["CDF", "USD"]) {
    const debit = totaux[devise].debit;
    const credit = totaux[devise].credit;
    if (debit === 0 && credit === 0) continue;
    any = true;
    if (Math.abs(debit - credit) >= EQUILIBRE_TOLERANCE || !(debit > 0)) {
      return false;
    }
  }
  return any;
}

export function isBalanced(lignes) {
  // Équilibre natif par devise + contrevaleur CDF (identité).
  return isBalancedNatifParDevise(lignes) && isBalancedContrevaleur(lignes);
}

export function isTresorerieJournal(journal, journauxMeta) {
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

/**
 * Ressources / produits (cl. 7) : nature créditrice.
 * Un débit sur 702000 / 707 / 75x crée un déficit d’exploitation artificiel.
 */
export function isCompteRessource(compte) {
  if (!compte) return false;
  if (String(compte.type_compte || "").toLowerCase() === "produit") return true;
  if (Number(compte.classe) === 7) return true;
  const n = String(compte.numero || "");
  return /^7/.test(n);
}

export function isCompteQuotePart702(compteOrNumero) {
  const n =
    typeof compteOrNumero === "string"
      ? compteOrNumero
      : String(compteOrNumero?.numero || "");
  return /^702/.test(n);
}

export function isCompteFondsAdmin(compteOrNumero) {
  const n =
    typeof compteOrNumero === "string"
      ? compteOrNumero
      : String(compteOrNumero?.numero || "");
  return /^(462|463|464)/.test(n);
}

function resolveCompteLigne(l, byId, byNum) {
  const id = l.compteId || l.compte_id;
  return byId.get(id) || byNum.get(String(l.compte_numero || "")) || null;
}

/** Débit 702 autorisé seulement en extourne liée aux fonds d’admin (462/463/464). */
export function isExtourneQuotePart702(lignes, comptes) {
  const byId = new Map((comptes || []).map((c) => [c.id, c]));
  const byNum = new Map((comptes || []).map((c) => [String(c.numero), c]));
  let debit702 = 0;
  let creditAdmin = 0;
  let otherDebitRessource = false;
  for (const l of lignes || []) {
    const c = resolveCompteLigne(l, byId, byNum);
    if (!c) continue;
    if (isCompteQuotePart702(c) && Number(l.debit) > 0) {
      debit702 = roundMoney(debit702 + Number(l.debit));
    }
    if (isCompteFondsAdmin(c) && Number(l.credit) > 0) {
      creditAdmin = roundMoney(creditAdmin + Number(l.credit));
    }
    if (
      isCompteRessource(c) &&
      !isCompteQuotePart702(c) &&
      Number(l.debit) > 0
    ) {
      otherDebitRessource = true;
    }
  }
  return (
    debit702 > 0.009 &&
    creditAdmin + 0.005 >= debit702 &&
    !otherDebitRessource
  );
}

export function validateEcritureSycebnl(input) {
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
  const equilibreLegalSeulement =
    Boolean(input.ecritureChange) || Boolean(input.reportsAnouveau);
  if (equilibreLegalSeulement) {
    if (!isBalancedContrevaleur(lignes)) {
      return {
        ok: false,
        code: "ECRITURE_NON_EQUILIBREE",
        message:
          "Débit ≠ crédit en unité monétaire légale (contrevaleur CDF).",
      };
    }
  } else if (!isBalanced(lignes)) {
    return {
      ok: false,
      code: isBalancedContrevaleur(lignes)
        ? "ECRITURE_NON_EQUILIBREE_NATIF"
        : "ECRITURE_NON_EQUILIBREE",
      message: "Débit ≠ crédit dans chaque devise (USD et CDF).",
    };
  }

  const byId = new Map(comptes.map((c) => [c.id, c]));
  const byNum = new Map(comptes.map((c) => [String(c.numero), c]));
  const extourne702 = isExtourneQuotePart702(lignes, comptes);
  let touche702 = false;
  let toucheAdmin = false;
  let credit702 = 0;
  let debitAdmin = 0;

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
      return {
        ok: false,
        code: "COMPTE_HORS_PLAN",
        message:
          "Compte hors plan comptable. Toute écriture n’utilise que des comptes existants du plan.",
      };
    }
    if (c.autorise_saisie === false || c.actif === false) {
      return {
        ok: false,
        code: "COMPTE_NON_AUTORISE",
        message: `Compte ${c.numero} non autorisé à la saisie SYCEBNL.`,
      };
    }
    if (isCompteQuotePart702(c)) {
      touche702 = true;
      credit702 = roundMoney(credit702 + Number(l.credit || 0));
    }
    if (isCompteFondsAdmin(c)) {
      toucheAdmin = true;
      debitAdmin = roundMoney(debitAdmin + Number(l.debit || 0));
    }
    if (
      !input.reportsAnouveau &&
      isCompteRessource(c) &&
      Number(l.debit) > 0
    ) {
      if (!(isCompteQuotePart702(c) && extourne702)) {
        return {
          ok: false,
          code: "RESSOURCE_AU_DEBIT",
          message: `Compte ressource ${c.numero} : saisir au crédit (ex. D 52 · C 162/462 puis 462→702 à l’emploi), pas au débit — sinon solde d’exploitation déficitaire.`,
        };
      }
    }
  }

  if (!input.reportsAnouveau && touche702 && !toucheAdmin) {
    return {
      ok: false,
      code: "QUOTE_PART_SANS_462",
      message:
        "Le compte 702 ne peut être mouvementé qu’avec les fonds d’administration 462/463/464 dans la même pièce.",
    };
  }
  if (
    !input.reportsAnouveau &&
    credit702 > 0.009 &&
    debitAdmin + 0.005 < credit702
  ) {
    return {
      ok: false,
      code: "QUOTE_PART_SANS_462",
      message:
        "Crédit 702 : le débit 462/463/464 de la même pièce doit couvrir la quote-part.",
    };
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

  if (input.requireAxeProjet !== false) {
    const axe =
      input.axeProjetId ||
      input.axe_projet_id ||
      (lignes[0] && (lignes[0].axeProjetId || lignes[0].axe_projet_id));
    if (!axe) {
      return {
        ok: false,
        code: "AXE_PROJET_REQUIS",
        message: "Axe projet obligatoire sur chaque écriture.",
      };
    }
  }

  return { ok: true };
}

export function comptesAutorises(comptes) {
  return (comptes || []).filter(
    (c) => c.actif !== false && c.autorise_saisie !== false
  );
}

export const UI_SIGLE = "SYCEBNL";

export default {
  roundMoney,
  EQUILIBRE_TOLERANCE,
  isBalanced,
  isBalancedContrevaleur,
  isBalancedNatifParDevise,
  totauxNatifParDevise,
  isTresorerieJournal,
  isCompteRessource,
  isCompteQuotePart702,
  isCompteFondsAdmin,
  isExtourneQuotePart702,
  validateEcritureSycebnl,
  comptesAutorises,
  UI_SIGLE,
};

