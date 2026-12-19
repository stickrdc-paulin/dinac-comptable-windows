/**
 * Opérations trésorerie DINAC — reset, reçu de fonds, avance logisticien,
 * retour justifié, remise caisse → banque.
 * Aligné SYCEBNL / vocabulaire type Sage (caisse, banque, pièce, régie d’avance).
 *
 * Compte d’attente : 467100 « Avances logisticiens » (pas de 185 au plan SMT
 * projet DINAC — équivalent pratique OHADA des avances / régies).
 */

import { query, withTransaction } from "./db";
import { createEcritureEquilibree } from "./accounting";
import { resolveComptePourDevise } from "./compte-hierarchie-db";
import {
  normalizeDevise,
  roundMoney,
  type DeviseCode,
} from "./currency";
import {
  isCompteTresorerieDisponible,
  soldeDisponible,
} from "./fonds-prealables";
import {
  COMPTE_FONDS_ADMIN,
  COMPTE_FONDS_INVEST,
  COMPTE_QUOTE_PART_ADMIN,
  COMPTES_PROJET_OFFICIELS,
  RATIO_INVEST_DEFAUT,
  splitEncaissementBailleur,
} from "./sycebnl-projet";

export type FamilleTreso = "banque" | "caisse" | "mobile" | "autre";

export type CompteTresoSolde = {
  id: string;
  numero: string;
  libelle: string;
  devise: string;
  famille: FamilleTreso;
  solde: number;
};

export type ContrepartieDepot =
  | "fonds_propres"
  | "emprunt_161"
  | "bailleur_408"
  | "bailleur_162_462"
  /** @deprecated legacy Stick — redirigé vers bailleur_162_462 */
  | "bailleur_701";

const COMPTES_CLES = [
  {
    numero: "101000",
    libelle: "Fonds propres du projet",
    classe: 1,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: "161000",
    libelle: "Emprunts et prêts reçus",
    classe: 1,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: COMPTE_FONDS_INVEST,
    libelle: "Fonds affectés aux investissements",
    classe: 1,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: "408000",
    libelle: "Bailleurs — ressources à recevoir",
    classe: 4,
    type_compte: "actif",
    sens_solde: "debiteur",
  },
  {
    numero: COMPTE_FONDS_ADMIN,
    libelle: "Fonds d’administration",
    classe: 4,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: COMPTE_QUOTE_PART_ADMIN,
    libelle: "Quote-part de fonds d’administration transférés",
    classe: 7,
    type_compte: "produit",
    sens_solde: "crediteur",
  },
  {
    numero: "467000",
    libelle: "Débiteurs et créditeurs divers",
    classe: 4,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: "467100",
    libelle: "Avances logisticiens / régie d’avance",
    classe: 4,
    type_compte: "actif",
    sens_solde: "debiteur",
  },
  {
    numero: "521000",
    libelle: "Banque locale",
    classe: 5,
    type_compte: "actif",
    sens_solde: "debiteur",
  },
  {
    numero: "531000",
    libelle: "Caisse",
    classe: 5,
    type_compte: "actif",
    sens_solde: "debiteur",
  },
  {
    numero: "571000",
    libelle: "Mobile Money",
    classe: 5,
    type_compte: "actif",
    sens_solde: "debiteur",
  },
  {
    numero: "701000",
    libelle: "Subventions (legacy Stick — migrer vers 162/462)",
    classe: 7,
    type_compte: "produit",
    sens_solde: "crediteur",
  },
  {
    numero: "165000",
    libelle: "Fonds non consommés en fin d’exercice",
    classe: 1,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: "707000",
    libelle: "Produits accessoires / autres ressources",
    classe: 7,
    type_compte: "produit",
    sens_solde: "crediteur",
  },
] as const;

export function familleTresorerie(
  numero: string,
  libelle?: string
): FamilleTreso {
  const n = String(numero || "");
  const lib = String(libelle || "").toLowerCase();
  // Libellé « caisse » prime (ex. 5710000 Caisse principale en live).
  if (/caisse/.test(lib)) return "caisse";
  // Préfixes SYCEBNL avant heuristiques de libellé.
  if (/^52/.test(n)) return "banque";
  if (/^53/.test(n)) return "caisse";
  if (/^57/.test(n) || /mobile/.test(lib)) return "mobile";
  if (/banque/.test(lib)) return "banque";
  return "autre";
}

export function journalPourFamille(famille: FamilleTreso): "CA" | "BQ" | "MM" | "OD" {
  if (famille === "caisse") return "CA";
  if (famille === "banque") return "BQ";
  if (famille === "mobile") return "MM";
  return "OD";
}

export function numeroContrepartieDepot(type: ContrepartieDepot): string {
  if (type === "fonds_propres") return "101000";
  if (type === "emprunt_161") return "161000";
  if (type === "bailleur_408") return "408000";
  // bailleur_162_462 / bailleur_701 : multi-lignes — numéro principal = 462
  return COMPTE_FONDS_ADMIN;
}

export function libelleContrepartieDepot(type: ContrepartieDepot): string {
  if (type === "fonds_propres") return "Fonds propres du projet (101000)";
  if (type === "emprunt_161") return "Emprunts et prêts reçus (161000)";
  if (type === "bailleur_408") {
    return "Bailleur — ressources à recevoir (408000)";
  }
  return `Fonds bailleur SYCEBNL (${COMPTE_FONDS_INVEST}/${COMPTE_FONDS_ADMIN})`;
}

/** Garantit les comptes clés SYCEBNL manquants (ex. 101000 absents en live). */
export async function ensureComptesTresorerieCles(creePar?: string | null) {
  const all = [
    ...COMPTES_CLES,
    ...COMPTES_PROJET_OFFICIELS.filter(
      (c) => !COMPTES_CLES.some((k) => k.numero === c.numero)
    ),
  ];
  for (const c of all) {
    await query(
      `INSERT INTO comptes (
         numero, libelle, classe, type_compte, sens_solde, cree_par,
         referentiel, autorise_saisie, compte_systeme, actif, devise
       ) VALUES ($1, $2, $3, $4, $5, $6, 'SYCEBNL', TRUE, TRUE, TRUE, 'CDF')
       ON CONFLICT (numero) DO UPDATE SET
         actif = TRUE,
         autorise_saisie = CASE
           WHEN comptes.devise IS NULL THEN FALSE
           ELSE TRUE
         END,
         referentiel = 'SYCEBNL',
         libelle = COALESCE(comptes.libelle, EXCLUDED.libelle),
         modifie_le = NOW()`,
      [
        c.numero,
        c.libelle,
        c.classe,
        c.type_compte,
        c.sens_solde,
        creePar || null,
      ]
    );
  }
  // Si une « Caisse principale » non standard existe (ex. 5710000), on la laisse ;
  // 531000 est réaffirmé comme Caisse légale pour les dépôts CA.
  await query(
    `UPDATE comptes
     SET libelle = 'Caisse', type_compte = 'actif', sens_solde = 'debiteur',
         classe = 5, actif = TRUE, autorise_saisie = TRUE, modifie_le = NOW()
     WHERE numero = '531000'`
  );
}

export async function exerciceOuvertId(): Promise<string | null> {
  const ex = await query<{ id: string }>(
    `SELECT id FROM exercices WHERE cloture = FALSE ORDER BY date_debut DESC LIMIT 1`
  );
  return ex.rows[0]?.id || null;
}

export async function listerSoldesTresorerie(
  exerciceId?: string | null
): Promise<CompteTresoSolde[]> {
  const eid = exerciceId === undefined ? await exerciceOuvertId() : exerciceId;
  const res = await query<{
    id: string;
    numero: string;
    libelle: string;
    classe: number;
    sens_solde: string;
    devise: string;
    total_debit: string;
    total_credit: string;
  }>(
    `SELECT c.id, c.numero, c.libelle, c.classe,
            COALESCE(c.sens_solde, 'debiteur') AS sens_solde,
            COALESCE(c.devise, 'CDF') AS devise,
            COALESCE(SUM(CASE WHEN e.id IS NULL THEN 0 ELSE l.debit END), 0)::text AS total_debit,
            COALESCE(SUM(CASE WHEN e.id IS NULL THEN 0 ELSE l.credit END), 0)::text AS total_credit
     FROM comptes c
     LEFT JOIN lignes_ecriture l ON l.compte_id = c.id
     LEFT JOIN ecritures e
       ON e.id = l.ecriture_id
      AND ($1::uuid IS NULL OR e.exercice_id = $1)
     WHERE c.actif = TRUE AND c.classe = 5 AND c.devise IS NOT NULL
     GROUP BY c.id
     ORDER BY c.numero`,
    [eid]
  );

  return res.rows
    .filter((c) =>
      isCompteTresorerieDisponible({
        id: c.id,
        numero: c.numero,
        classe: Number(c.classe),
        sens_solde: c.sens_solde,
      })
    )
    .map((c) => {
      const solde = soldeDisponible(
        Number(c.total_debit || 0),
        Number(c.total_credit || 0),
        c.sens_solde
      );
      return {
        id: c.id,
        numero: c.numero,
        libelle: c.libelle,
        devise: c.devise,
        famille: familleTresorerie(c.numero, c.libelle),
        solde,
      };
    });
}

async function compteIdParNumero(numero: string): Promise<string | null> {
  const r = await query<{ id: string }>(
    `SELECT id FROM comptes WHERE numero = $1 AND actif = TRUE LIMIT 1`,
    [numero]
  );
  return r.rows[0]?.id || null;
}

async function axeProjetDefaut(): Promise<string | null> {
  const r = await query<{ id: string }>(
    `SELECT id FROM axes_analytiques
     WHERE actif = TRUE AND type_axe = 'projet'
     ORDER BY code LIMIT 1`
  );
  return r.rows[0]?.id || null;
}

/**
 * Remet à zéro les soldes classe 5 de l’exercice ouvert via OD de régularisation
 * (contrepartie 467000). Ne supprime pas l’historique.
 */
export async function resetSoldesTresorerie(opts: {
  utilisateurId: string;
  confirmation: string;
}) {
  if (String(opts.confirmation || "").trim().toUpperCase() !== "VIDER") {
    throw new Error("CONFIRMATION_REQUISE");
  }

  await ensureComptesTresorerieCles(opts.utilisateurId);
  const exerciceId = await exerciceOuvertId();
  if (!exerciceId) throw new Error("AUCUN_EXERCICE");

  const diversId = await compteIdParNumero("467000");
  if (!diversId) throw new Error("COMPTE_467_MANQUANT");

  const soldes = await listerSoldesTresorerie(exerciceId);
  const aZero = soldes.filter((s) => Math.abs(s.solde) > 0.009);
  if (!aZero.length) {
    return { ok: true as const, ecritures: [] as { numero: number; compte: string; montant: number }[], message: "Déjà à zéro." };
  }

  const axe = await axeProjetDefaut();
  const today = new Date().toISOString().slice(0, 10);
  const crees: { numero: number; compte: string; montant: number }[] = [];

  for (const s of aZero) {
    const montant = roundMoney(Math.abs(s.solde));
    const lignes =
      s.solde > 0
        ? [
            { compteId: diversId, debit: montant, credit: 0 },
            { compteId: s.id, debit: 0, credit: montant },
          ]
        : [
            { compteId: s.id, debit: montant, credit: 0 },
            { compteId: diversId, debit: 0, credit: montant },
          ];
    const created = await createEcritureEquilibree({
      journalCode: "OD",
      dateEcriture: today,
      piece: `RESET-TRESORERIE-${today}`,
      libelle: `Remise à zéro trésorerie ${s.numero} — ${s.libelle}`,
      lignes,
      utilisateurId: opts.utilisateurId,
      axeProjetId: axe || undefined,
      pieceJustifieeAbsence: false,
    });
    crees.push({
      numero: Number(created.numero),
      compte: s.numero,
      montant: s.solde > 0 ? -montant : montant,
    });
  }

  return {
    ok: true as const,
    ecritures: crees,
    message: `${crees.length} compte(s) remis à zéro.`,
  };
}

function assertPieceRecuFonds(opts: {
  piece?: string;
  pieceJointeNom?: string;
  pieceJointeBase64?: string;
}) {
  const piece = String(opts.piece || "").trim();
  const nom = String(opts.pieceJointeNom || "").trim();
  const b64 = String(opts.pieceJointeBase64 || "").trim();
  if (!piece && !(nom && b64)) {
    throw new Error("PIECE_RECU_FONDS_REQUISE");
  }
}

/**
 * Reçu de fonds : D caisse/banque (ou MM) / C fonds propres, emprunt ou bailleur.
 * Bailleur projet (App. 8) : D 52 / C 162 + C 462 (répartition investissement / admin).
 * Pièce obligatoire (n° ou fichier) — pas de motif d’absence.
 */
export async function creerRecuFonds(opts: {
  utilisateurId: string;
  destinationCompteId: string;
  contrepartie: ContrepartieDepot;
  montant: number;
  dateEcriture: string;
  /** Devise du paiement → sous-compte feuille si destination = parent MULTI. */
  devise?: DeviseCode | string;
  piece?: string;
  pieceJointeNom?: string;
  pieceJointeBase64?: string;
  libelle?: string;
  axeProjetId?: string;
  axeFondsId?: string;
  axeBailleurId?: string;
  /** Part investissements (0–1). Défaut App. 8 = 0,8. */
  ratioInvestissement?: number;
  montantInvestissement?: number;
  montantAdministration?: number;
}) {
  assertPieceRecuFonds(opts);
  const montant = roundMoney(Number(opts.montant || 0));
  if (!(montant > 0)) throw new Error("MONTANT_INVALIDE");

  await ensureComptesTresorerieCles(opts.utilisateurId);

  const devisePaiement = normalizeDevise(opts.devise || "CDF");
  let destinationId = opts.destinationCompteId;
  try {
    const feuille = await resolveComptePourDevise(
      opts.destinationCompteId,
      devisePaiement
    );
    destinationId = feuille.id;
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "";
    if (
      msg.startsWith("SOUS_COMPTE_DEVISE_MANQUANT") ||
      msg.startsWith("COMPTE_PARENT_SANS_SOUS")
    ) {
      throw new Error("SOUS_COMPTE_DEVISE_MANQUANT");
    }
    if (msg.startsWith("DEVISE_COMPTE_INCOMPATIBLE")) {
      throw new Error("DEVISE_COMPTE_INCOMPATIBLE");
    }
  }

  const dest = await query<{
    id: string;
    numero: string;
    libelle: string;
    classe: number;
    actif: boolean;
    devise: string | null;
  }>(
    `SELECT id, numero, libelle, classe, actif, devise FROM comptes WHERE id = $1`,
    [destinationId]
  );
  const compteDest = dest.rows[0];
  if (!compteDest || !compteDest.actif) throw new Error("COMPTE_DEST_INCONNU");
  if (
    compteDest.devise == null &&
    !isCompteTresorerieDisponible({
      id: compteDest.id,
      numero: compteDest.numero,
      classe: Number(compteDest.classe),
    })
  ) {
    throw new Error("SOUS_COMPTE_DEVISE_MANQUANT");
  }
  if (
    !isCompteTresorerieDisponible({
      id: compteDest.id,
      numero: compteDest.numero,
      classe: Number(compteDest.classe),
    })
  ) {
    throw new Error("DEST_PAS_TRESORERIE");
  }

  const famille = familleTresorerie(compteDest.numero, compteDest.libelle);
  const journalCode = journalPourFamille(famille);
  const axe = opts.axeProjetId || (await axeProjetDefaut()) || undefined;
  const isBailleurProjet =
    opts.contrepartie === "bailleur_162_462" ||
    opts.contrepartie === "bailleur_701";

  // Trésorerie bi-devises : la ligne suit la devise du paiement, sans conversion.
  const deviseLigne = isCompteTresorerieDisponible({
    id: compteDest.id,
    numero: compteDest.numero,
    classe: Number(compteDest.classe),
  })
    ? devisePaiement
    : normalizeDevise(compteDest.devise || devisePaiement);
  let lignes: {
    compteId: string;
    debit: number;
    credit: number;
    devise?: string;
  }[];
  let numContre = numeroContrepartieDepot(opts.contrepartie);
  let split: { invest: number; admin: number } | null = null;

  if (isBailleurProjet) {
    const investId = await compteIdParNumero(COMPTE_FONDS_INVEST);
    const adminId = await compteIdParNumero(COMPTE_FONDS_ADMIN);
    if (!investId) throw new Error(`CONTREPARTIE_MANQUANTE:${COMPTE_FONDS_INVEST}`);
    if (!adminId) throw new Error(`CONTREPARTIE_MANQUANTE:${COMPTE_FONDS_ADMIN}`);

    if (
      opts.montantInvestissement != null ||
      opts.montantAdministration != null
    ) {
      const invest = roundMoney(Number(opts.montantInvestissement || 0));
      const admin = roundMoney(Number(opts.montantAdministration || 0));
      if (roundMoney(invest + admin) !== montant) {
        throw new Error("REPARTITION_162_462_INVALIDE");
      }
      split = { invest, admin };
    } else {
      split = splitEncaissementBailleur(
        montant,
        opts.ratioInvestissement != null
          ? Number(opts.ratioInvestissement)
          : RATIO_INVEST_DEFAUT
      );
    }

    lignes = [
      {
        compteId: compteDest.id,
        debit: montant,
        credit: 0,
        devise: deviseLigne,
      },
    ];
    if (split.invest > 0.009) {
      lignes.push({
        compteId: investId,
        debit: 0,
        credit: split.invest,
        devise: deviseLigne,
      });
    }
    if (split.admin > 0.009) {
      lignes.push({
        compteId: adminId,
        debit: 0,
        credit: split.admin,
        devise: deviseLigne,
      });
    }
    numContre = `${COMPTE_FONDS_INVEST}+${COMPTE_FONDS_ADMIN}`;
  } else {
    const contreId = await compteIdParNumero(numContre);
    if (!contreId) throw new Error(`CONTREPARTIE_MANQUANTE:${numContre}`);
    lignes = [
      {
        compteId: compteDest.id,
        debit: montant,
        credit: 0,
        devise: deviseLigne,
      },
      {
        compteId: contreId,
        debit: 0,
        credit: montant,
        devise: deviseLigne,
      },
    ];
  }

  const libelle =
    String(opts.libelle || "").trim() ||
    `Reçu de fonds — ${compteDest.numero} / ${libelleContrepartieDepot(opts.contrepartie)}`;

  const created = await createEcritureEquilibree({
    journalCode,
    dateEcriture: opts.dateEcriture,
    piece: opts.piece ? String(opts.piece).trim() : undefined,
    libelle,
    lignes,
    utilisateurId: opts.utilisateurId,
    axeProjetId: axe,
    axeFondsId: opts.axeFondsId,
    axeBailleurId: opts.axeBailleurId,
    pieceJointeNom: opts.pieceJointeNom,
    pieceJointeBase64: opts.pieceJointeBase64,
    pieceJustifieeAbsence: false,
    skipAutoNeutralisation: true,
  });

  return {
    ecriture: created,
    journalCode,
    destination: {
      id: compteDest.id,
      numero: compteDest.numero,
      libelle: compteDest.libelle,
      devise: deviseLigne,
      famille,
    },
    contrepartie: {
      type: isBailleurProjet ? "bailleur_162_462" : opts.contrepartie,
      numero: numContre,
      libelle: libelleContrepartieDepot(
        isBailleurProjet ? "bailleur_162_462" : opts.contrepartie
      ),
      repartition: split,
    },
    montant,
  };
}

/**
 * Neutralisation App. 8 : D 462 / C 702 pour le montant des charges employées.
 */
export async function creerNeutralisationFondsAdmin(opts: {
  utilisateurId: string;
  montant: number;
  dateEcriture: string;
  piece?: string;
  libelle?: string;
  axeProjetId?: string;
  axeFondsId?: string;
  axeBailleurId?: string;
}) {
  const montant = roundMoney(Number(opts.montant || 0));
  if (!(montant > 0)) throw new Error("MONTANT_INVALIDE");
  await ensureComptesTresorerieCles(opts.utilisateurId);
  const adminId = await compteIdParNumero(COMPTE_FONDS_ADMIN);
  const qpId = await compteIdParNumero(COMPTE_QUOTE_PART_ADMIN);
  if (!adminId) throw new Error(`CONTREPARTIE_MANQUANTE:${COMPTE_FONDS_ADMIN}`);
  if (!qpId) throw new Error(`CONTREPARTIE_MANQUANTE:${COMPTE_QUOTE_PART_ADMIN}`);
  const axe = opts.axeProjetId || (await axeProjetDefaut()) || undefined;
  const libelle =
    String(opts.libelle || "").trim() ||
    `Quote-part fonds administration transférés (${COMPTE_FONDS_ADMIN} → ${COMPTE_QUOTE_PART_ADMIN})`;

  return createEcritureEquilibree({
    journalCode: "OD",
    dateEcriture: opts.dateEcriture,
    piece: opts.piece ? String(opts.piece).trim() : undefined,
    libelle,
    lignes: [
      { compteId: adminId, debit: montant, credit: 0 },
      { compteId: qpId, debit: 0, credit: montant },
    ],
    utilisateurId: opts.utilisateurId,
    axeProjetId: axe,
    axeFondsId: opts.axeFondsId,
    axeBailleurId: opts.axeBailleurId,
    pieceJustifieeAbsence: true,
    motifAbsencePiece: "Neutralisation automatique SYCEBNL App. 8 (462→702)",
    skipAutoNeutralisation: true,
  });
}

/**
 * Retour / remise caisse → banque (D banque / C caisse).
 * Pièce obligatoire. Contrôle fonds sur la caisse source.
 */
export async function creerRetourCaisseBanque(opts: {
  utilisateurId: string;
  caisseCompteId: string;
  banqueCompteId: string;
  montant: number;
  dateEcriture: string;
  piece?: string;
  pieceJointeNom?: string;
  pieceJointeBase64?: string;
  libelle?: string;
  axeProjetId?: string;
}) {
  assertPieceRecuFonds(opts);
  const montant = roundMoney(Number(opts.montant || 0));
  if (!(montant > 0)) throw new Error("MONTANT_INVALIDE");
  if (opts.caisseCompteId === opts.banqueCompteId) {
    throw new Error("CONTREPARTIE_IDENTIQUE");
  }

  const comptes = await query<{
    id: string;
    numero: string;
    libelle: string;
    classe: number;
  }>(
    `SELECT id, numero, libelle, classe FROM comptes
     WHERE id = ANY($1::uuid[]) AND actif = TRUE`,
    [[opts.caisseCompteId, opts.banqueCompteId]]
  );
  const byId = new Map(comptes.rows.map((c) => [c.id, c]));
  const caisse = byId.get(opts.caisseCompteId);
  const banque = byId.get(opts.banqueCompteId);
  if (!caisse || !banque) throw new Error("COMPTE_DEST_INCONNU");

  const famCaisse = familleTresorerie(caisse.numero, caisse.libelle);
  const famBanque = familleTresorerie(banque.numero, banque.libelle);
  if (famCaisse !== "caisse" && famCaisse !== "mobile") {
    throw new Error("SOURCE_PAS_CAISSE");
  }
  if (famBanque !== "banque") throw new Error("DEST_PAS_BANQUE");

  const axe = opts.axeProjetId || (await axeProjetDefaut()) || undefined;
  const libelle =
    String(opts.libelle || "").trim() ||
    `Retour / remise caisse → banque (${caisse.numero} → ${banque.numero})`;

  const created = await createEcritureEquilibree({
    journalCode: "BQ",
    dateEcriture: opts.dateEcriture,
    piece: opts.piece ? String(opts.piece).trim() : undefined,
    libelle,
    lignes: [
      { compteId: banque.id, debit: montant, credit: 0 },
      { compteId: caisse.id, debit: 0, credit: montant },
    ],
    utilisateurId: opts.utilisateurId,
    axeProjetId: axe,
    pieceJointeNom: opts.pieceJointeNom,
    pieceJointeBase64: opts.pieceJointeBase64,
    pieceJustifieeAbsence: false,
  });

  return {
    ecriture: created,
    caisse: { numero: caisse.numero, libelle: caisse.libelle },
    banque: { numero: banque.numero, libelle: banque.libelle },
    montant,
  };
}

/**
 * Mise à disposition des fonds à un logisticien :
 * D 467100 (avance) / C caisse — pièce obligatoire, contrôle fonds caisse.
 */
export async function creerAvanceLogisticien(opts: {
  utilisateurId: string;
  caisseCompteId: string;
  montant: number;
  dateEcriture: string;
  logisticienNom?: string;
  piece?: string;
  pieceJointeNom?: string;
  pieceJointeBase64?: string;
  libelle?: string;
  axeProjetId?: string;
  axeFondsId?: string;
  axeBailleurId?: string;
}) {
  assertPieceRecuFonds(opts);
  const montant = roundMoney(Number(opts.montant || 0));
  if (!(montant > 0)) throw new Error("MONTANT_INVALIDE");

  await ensureComptesTresorerieCles(opts.utilisateurId);
  const avanceId = await compteIdParNumero("467100");
  if (!avanceId) throw new Error("COMPTE_467100_MANQUANT");

  const caisseRes = await query<{
    id: string;
    numero: string;
    libelle: string;
    classe: number;
  }>(`SELECT id, numero, libelle, classe FROM comptes WHERE id = $1 AND actif = TRUE`, [
    opts.caisseCompteId,
  ]);
  const caisse = caisseRes.rows[0];
  if (!caisse) throw new Error("COMPTE_DEST_INCONNU");
  const fam = familleTresorerie(caisse.numero, caisse.libelle);
  if (fam !== "caisse" && fam !== "mobile") throw new Error("SOURCE_PAS_CAISSE");

  const nom = String(opts.logisticienNom || "").trim();
  const axe = opts.axeProjetId || (await axeProjetDefaut()) || undefined;
  const libelle =
    String(opts.libelle || "").trim() ||
    `Mise à disposition logisticien${nom ? ` — ${nom}` : ""} (${caisse.numero})`;

  const created = await createEcritureEquilibree({
    journalCode: journalPourFamille(fam),
    dateEcriture: opts.dateEcriture,
    piece: opts.piece ? String(opts.piece).trim() : undefined,
    libelle,
    lignes: [
      { compteId: avanceId, debit: montant, credit: 0 },
      { compteId: caisse.id, debit: 0, credit: montant },
    ],
    utilisateurId: opts.utilisateurId,
    axeProjetId: axe,
    axeFondsId: opts.axeFondsId,
    axeBailleurId: opts.axeBailleurId,
    pieceJointeNom: opts.pieceJointeNom,
    pieceJointeBase64: opts.pieceJointeBase64,
    pieceJustifieeAbsence: false,
  });

  return {
    ecriture: created,
    avance: { numero: "467100", libelle: "Avances logisticiens / régie d’avance" },
    caisse: { numero: caisse.numero, libelle: caisse.libelle },
    montant,
    logisticienNom: nom || null,
  };
}

/**
 * Retour d’avance logisticien :
 * — dépenses justifiées → D charge(s)
 * — solde rendu → D caisse
 * — clôture avance → C 467100
 * Total dépense + rendu = avance. Pièce obligatoire (justificatifs d’achat).
 */
export async function creerRetourAvanceLogisticien(opts: {
  utilisateurId: string;
  caisseCompteId: string;
  chargeCompteId: string;
  montantDepense: number;
  montantRendu: number;
  dateEcriture: string;
  logisticienNom?: string;
  piece?: string;
  pieceJointeNom?: string;
  pieceJointeBase64?: string;
  libelle?: string;
  axeProjetId?: string;
  axeFondsId?: string;
  axeBailleurId?: string;
}) {
  assertPieceRecuFonds(opts);
  const depense = roundMoney(Number(opts.montantDepense || 0));
  const rendu = roundMoney(Number(opts.montantRendu || 0));
  if (depense < -0.009 || rendu < -0.009) throw new Error("MONTANT_INVALIDE");
  if (!(depense > 0.009) && !(rendu > 0.009)) throw new Error("MONTANT_INVALIDE");
  const total = roundMoney(depense + rendu);
  if (!(total > 0)) throw new Error("MONTANT_INVALIDE");

  await ensureComptesTresorerieCles(opts.utilisateurId);
  const avanceId = await compteIdParNumero("467100");
  if (!avanceId) throw new Error("COMPTE_467100_MANQUANT");

  const comptes = await query<{
    id: string;
    numero: string;
    libelle: string;
    classe: number;
    type_compte: string;
  }>(
    `SELECT id, numero, libelle, classe, type_compte FROM comptes
     WHERE id = ANY($1::uuid[]) AND actif = TRUE`,
    [[opts.caisseCompteId, opts.chargeCompteId]]
  );
  const byId = new Map(comptes.rows.map((c) => [c.id, c]));
  const caisse = byId.get(opts.caisseCompteId);
  const charge = byId.get(opts.chargeCompteId);
  if (!caisse || !charge) throw new Error("COMPTE_DEST_INCONNU");

  const fam = familleTresorerie(caisse.numero, caisse.libelle);
  if (fam !== "caisse" && fam !== "mobile") throw new Error("SOURCE_PAS_CAISSE");
  if (Number(charge.classe) !== 6 && charge.type_compte !== "charge") {
    throw new Error("COMPTE_PAS_CHARGE");
  }

  const nom = String(opts.logisticienNom || "").trim();
  const axe = opts.axeProjetId || (await axeProjetDefaut()) || undefined;
  const libelle =
    String(opts.libelle || "").trim() ||
    `Retour avance logisticien${nom ? ` — ${nom}` : ""} (dépense ${depense.toFixed(2)} + rendu ${rendu.toFixed(2)})`;

  const lignes: { compteId: string; debit: number; credit: number }[] = [];
  if (depense > 0.009) {
    lignes.push({ compteId: charge.id, debit: depense, credit: 0 });
  }
  if (rendu > 0.009) {
    lignes.push({ compteId: caisse.id, debit: rendu, credit: 0 });
  }
  lignes.push({ compteId: avanceId, debit: 0, credit: total });

  const created = await createEcritureEquilibree({
    journalCode: "OD",
    dateEcriture: opts.dateEcriture,
    piece: opts.piece ? String(opts.piece).trim() : undefined,
    libelle,
    lignes,
    utilisateurId: opts.utilisateurId,
    axeProjetId: axe,
    axeFondsId: opts.axeFondsId,
    axeBailleurId: opts.axeBailleurId,
    pieceJointeNom: opts.pieceJointeNom,
    pieceJointeBase64: opts.pieceJointeBase64,
    pieceJustifieeAbsence: false,
  });

  return {
    ecriture: created,
    avanceCloturee: total,
    montantDepense: depense,
    montantRendu: rendu,
    charge: { numero: charge.numero, libelle: charge.libelle },
    caisse: { numero: caisse.numero, libelle: caisse.libelle },
    logisticienNom: nom || null,
  };
}

export async function listerComptesCharges() {
  const res = await query<{
    id: string;
    numero: string;
    libelle: string;
  }>(
    `SELECT id, numero, libelle FROM comptes
     WHERE actif = TRUE AND autorise_saisie = TRUE
       AND (classe = 6 OR type_compte = 'charge')
     ORDER BY numero`
  );
  return res.rows;
}

/** Diagnostic lecture seule (tests / scripts). */
export async function diagnosticTresorerie() {
  return withTransaction(async () => {
    const soldes = await listerSoldesTresorerie();
    return { soldes };
  });
}
