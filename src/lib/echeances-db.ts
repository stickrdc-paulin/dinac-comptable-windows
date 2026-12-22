import { query, withTransaction } from "./db";
import { listBudgetLignes } from "./budget";
import { listAchatsCreditSansEcheance } from "./achat-credit-echeance-db";
import {
  ecritureVisiblePourProjets,
  idsProjetsRestriction,
  projetAutorise,
  salaireSuiviVisible,
} from "./droits-projets";
import {
  aujourdhuiKinshasa,
  compteDansPlan,
  interetAutorise,
  isTypeEcheance,
  libelleSuivi,
  lignesConstatation,
  messageEcheance,
  penaliteDue,
  prefixesBudgetSuivi,
  roundMoney,
  suiviEcheance,
  type ComptePlanRef,
  type EcheanceMontants,
  type SuiviEcheance,
  type TypeEcheance,
} from "./echeances";

export type EcheanceRow = {
  id: string;
  type_echeance: TypeEcheance;
  libelle: string;
  devise: "CDF" | "USD";
  montant_principal: string;
  avec_interet: boolean;
  montant_interet: string;
  montant_penalite: string;
  compte_principal_id: string | null;
  compte_charge_id: string | null;
  compte_dette_id: string | null;
  compte_charge_interet_id: string | null;
  compte_charge_penalite_id: string | null;
  compte_dette_accessoire_id: string | null;
  date_echeance: string;
  date_rappel: string | null;
  budget_ligne_id: string | null;
  rh_paiement_id: string | null;
  axe_projet_id: string | null;
  ecriture_constatation_id: string | null;
  ecriture_id: string | null;
  brouillard_id: string | null;
  origine: string | null;
  regle: boolean;
  notes: string | null;
};

async function comptesPlan(): Promise<ComptePlanRef[]> {
  const res = await query<ComptePlanRef>(
    `SELECT id, numero, libelle, classe,
            COALESCE(autorise_saisie, TRUE) AS autorise_saisie,
            actif
     FROM comptes
     WHERE actif = TRUE
     ORDER BY numero`
  );
  return res.rows;
}

async function compteParId(id: string | null | undefined) {
  if (!id) return null;
  const res = await query<ComptePlanRef>(
    `SELECT id, numero, libelle, classe,
            COALESCE(autorise_saisie, TRUE) AS autorise_saisie,
            actif
     FROM comptes WHERE id = $1`,
    [id]
  );
  return res.rows[0] || null;
}

export async function compteIdParNumero(numero: string) {
  const res = await query<{ id: string }>(
    `SELECT id FROM comptes
     WHERE numero = $1 AND actif = TRUE
       AND COALESCE(autorise_saisie, TRUE) = TRUE
     LIMIT 1`,
    [numero]
  );
  return res.rows[0]?.id || null;
}

async function projetsDesEcritures(
  ids: string[]
): Promise<
  Map<
    string,
    { axe_projet_id: string | null; numero: string; classe: number }[]
  >
> {
  const uniques = [...new Set(ids.filter(Boolean))];
  const parPiece = new Map<
    string,
    { axe_projet_id: string | null; numero: string; classe: number }[]
  >();
  if (!uniques.length) return parPiece;
  const res = await query<{
    ecriture_id: string;
    axe_projet_id: string | null;
    numero: string;
    classe: number;
  }>(
    `SELECT l.ecriture_id::text, l.axe_projet_id::text, c.numero, c.classe
     FROM lignes_ecriture l
     JOIN comptes c ON c.id = l.compte_id
     WHERE l.ecriture_id = ANY($1::uuid[])`,
    [uniques]
  );
  for (const row of res.rows) {
    const liste = parPiece.get(row.ecriture_id) || [];
    liste.push({
      axe_projet_id: row.axe_projet_id,
      numero: row.numero,
      classe: row.classe,
    });
    parPiece.set(row.ecriture_id, liste);
  }
  return parPiece;
}

function echeanceVisiblePourProjets(
  row: {
    axe_projet_id: string | null;
    ecriture_id: string | null;
    ecriture_constatation_id: string | null;
  },
  ids: string[] | null,
  projetsPiece: Map<
    string,
    { axe_projet_id: string | null; numero?: string; classe?: number }[]
  >
) {
  if (ids == null) return true;
  if (row.axe_projet_id) return projetAutorise(ids, row.axe_projet_id);
  const pieceId = row.ecriture_constatation_id || row.ecriture_id;
  if (!pieceId) return false;
  return ecritureVisiblePourProjets(projetsPiece.get(pieceId) || [], ids);
}

function projetUniqueEcriture(
  lignes: { axe_projet_id: string | null }[] | undefined
) {
  const ids = [
    ...new Set(
      (lignes || [])
        .map((l) => String(l.axe_projet_id || "").trim())
        .filter(Boolean)
    ),
  ];
  return ids.length === 1 ? ids[0] : null;
}

function salaireVisiblePourProjets(
  axeProjetId: string | null,
  ecritureId: string | null,
  ids: string[] | null,
  projetsPiece: Map<
    string,
    { axe_projet_id: string | null; numero?: string; classe?: number }[]
  >
) {
  if (axeProjetId) return salaireSuiviVisible(ids, axeProjetId);
  if (ecritureId && ids != null) {
    const piece = projetsPiece.get(ecritureId) || [];
    const projetsPieceIds = [
      ...new Set(
        piece.map((l) => String(l.axe_projet_id || "").trim()).filter(Boolean)
      ),
    ];
    if (projetsPieceIds.length) {
      return ecritureVisiblePourProjets(piece, ids);
    }
  }
  return salaireSuiviVisible(ids, null);
}

function montantsDepuisRow(r: EcheanceRow): EcheanceMontants {
  return {
    type: r.type_echeance,
    devise: r.devise === "USD" ? "USD" : "CDF",
    montantPrincipal: Number(r.montant_principal || 0),
    avecInteret: !!r.avec_interet,
    montantInteret: Number(r.montant_interet || 0),
    montantPenalite: Number(r.montant_penalite || 0),
    comptePrincipalId: r.compte_principal_id || "",
    compteChargeId: r.compte_charge_id || "",
    compteDetteId: r.compte_dette_id || "",
    compteChargeInteretId: r.compte_charge_interet_id || "",
    compteChargePenaliteId: r.compte_charge_penalite_id || "",
    compteDetteAccessoireId: r.compte_dette_accessoire_id || "",
  };
}

export async function listEcheancesSuivi(exerciceId: string | null) {
  const jour = aujourdhuiKinshasa();
  const projetsAutorises = await idsProjetsRestriction();
  const achatsSansEcheance = await listAchatsCreditSansEcheance();
  const rows = await query<EcheanceRow>(
    `SELECT id, type_echeance, libelle, devise,
            montant_principal::text, avec_interet, montant_interet::text,
            montant_penalite::text, compte_principal_id, compte_charge_id,
            compte_dette_id, compte_charge_interet_id, compte_charge_penalite_id,
            compte_dette_accessoire_id, date_echeance::text, date_rappel::text,
            budget_ligne_id, rh_paiement_id, axe_projet_id,
            ecriture_constatation_id, ecriture_id::text, brouillard_id::text,
            origine, regle, notes
     FROM echeances
     ORDER BY CASE WHEN devise = 'USD' THEN 0 ELSE 1 END, date_echeance, cree_le`
  );
  const projetsEcheances = await projetsDesEcritures(
    rows.rows
      .filter((r) => !r.axe_projet_id)
      .flatMap((r) => [r.ecriture_constatation_id || "", r.ecriture_id || ""])
  );
  const rowsVisibles = rows.rows.filter((r) =>
    echeanceVisiblePourProjets(r, projetsAutorises, projetsEcheances)
  );

  const echeances = rowsVisibles.map((r) => {
    const suivi = suiviEcheance({
      dateEcheance: r.date_echeance,
      dateRappel: r.date_rappel,
      aujourdhui: jour,
      regle: r.regle,
    });
    return {
      ...r,
      suivi,
      suiviLibelle: libelleSuivi(suivi),
      penaliteDue: penaliteDue({
        suivi,
        montantPenalite: Number(r.montant_penalite || 0),
      }),
      porteAuBilan:
        !!r.ecriture_constatation_id ||
        (r.origine === "achat_credit" && !!r.ecriture_id),
      suiviPaiement: r.origine === "achat_credit",
    };
  });

  const rh = await query<{
    id: string;
    libelle: string;
    montant: string;
    statut: string;
    date_prevue: string | null;
    agent_nom: string;
    ecriture_id: string | null;
    devise: string;
    axe_projet_id: string | null;
  }>(
    `SELECT p.id, p.libelle, p.montant::text, p.statut, p.date_prevue::text,
            a.nom AS agent_nom, p.ecriture_id::text,
            COALESCE(p.devise, a.devise, 'CDF') AS devise,
            COALESCE(
              (
                SELECT x.axe_projet_id::text
                FROM echeances x
                WHERE x.rh_paiement_id = p.id AND x.axe_projet_id IS NOT NULL
                ORDER BY x.cree_le
                LIMIT 1
              ),
              p.axe_projet_id::text,
              a.axe_projet_id::text,
              (
                SELECT o.axe_projet_id::text
                FROM rh_ordres_paiement o
                WHERE o.axe_projet_id IS NOT NULL
                  AND EXISTS (
                    SELECT 1
                    FROM jsonb_array_elements(o.lignes) ligne
                    WHERE ligne->>'paiementId' = p.id::text
                  )
                ORDER BY o.cree_le DESC
                LIMIT 1
              )
            ) AS axe_projet_id
     FROM rh_paiements p
     JOIN rh_agents a ON a.id = p.agent_id
     WHERE p.statut NOT IN ('paye', 'annule')
     ORDER BY p.date_prevue NULLS LAST, a.nom`
  );
  const projetsSalaires = await projetsDesEcritures(
    rh.rows.filter((p) => !p.axe_projet_id).map((p) => p.ecriture_id || "")
  );
  const salairesResolus = rh.rows.map((p) => ({
    ...p,
    axe_projet_id:
      p.axe_projet_id ||
      projetUniqueEcriture(projetsSalaires.get(p.ecriture_id || "")),
  }));
  const salairesVisibles = salairesResolus.filter((p) =>
    salaireVisiblePourProjets(
      p.axe_projet_id,
      p.ecriture_id,
      projetsAutorises,
      projetsSalaires
    )
  );

  const salaires = salairesVisibles.map((p) => {
    const suivi = suiviEcheance({
      dateEcheance: p.date_prevue || "",
      dateRappel: p.date_prevue,
      aujourdhui: jour,
    });
    return {
      id: p.id,
      type: "salaire" as const,
      libelle: `${p.agent_nom} — ${p.libelle}`,
      montant: Number(p.montant || 0),
      devise: (p.devise === "USD" ? "USD" : "CDF") as "CDF" | "USD",
      dateEcheance: p.date_prevue,
      suivi,
      suiviLibelle: libelleSuivi(suivi),
      statutRh: p.statut,
      porteAuBilan: !!p.ecriture_id,
      axe_projet_id: p.axe_projet_id,
    };
  });

  const budget = exerciceId ? await listBudgetLignes(exerciceId) : [];
  const rangSuivi: Record<SuiviEcheance, number> = {
    retard: 4,
    du: 3,
    rappel: 2,
    programme: 1,
    a_preciser: 1,
    regle: 0,
  };
  const budgetSuivi = budget
    .filter((l) => l.actif && prefixesBudgetSuivi(l.compte_prefixe))
    .map((l) => {
      const liees = echeances.filter((e) => e.budget_ligne_id === l.id);
      const ouvertes = liees.filter((e) => !e.porteAuBilan && e.suivi !== "regle");
      const choisie = (ouvertes.length ? ouvertes : liees).slice().sort(
        (a, b) => rangSuivi[b.suivi] - rangSuivi[a.suivi]
      )[0];
      return {
        id: l.id,
        type: prefixesBudgetSuivi(l.compte_prefixe),
        code: l.code,
        libelle: l.libelle,
        prefixe: l.compte_prefixe,
        montant: Number(l.montant_previsionnel || 0),
        devise: (choisie?.devise === "USD" ? "USD" : "CDF") as "CDF" | "USD",
        axe: l.axe_libelle || l.axe_code || "",
        dateEcheance: choisie?.date_echeance || null,
        suiviLibelle: choisie
          ? choisie.suiviLibelle
          : "À programmer",
        porteAuBilan: choisie ? choisie.porteAuBilan : false,
        echeanceLibelle: choisie?.libelle || "",
      };
    });

  const comptes = (await comptesPlan()).filter((c) => compteDansPlan(c));

  return { jour, echeances, salaires, budgetSuivi, comptes, achatsSansEcheance };
}

export async function creerEcheance(input: {
  type: string;
  libelle: string;
  devise: string;
  montantPrincipal: number;
  avecInteret: boolean;
  montantInteret: number;
  montantPenalite: number;
  comptePrincipalId?: string;
  compteChargeId?: string;
  compteDetteId?: string;
  compteChargeInteretId?: string;
  compteChargePenaliteId?: string;
  compteDetteAccessoireId?: string;
  dateEcheance: string;
  dateRappel?: string;
  budgetLigneId?: string;
  rhPaiementId?: string;
  axeProjetId?: string;
  notes?: string;
  utilisateurId: string;
}) {
  if (!isTypeEcheance(input.type)) {
    throw new Error("TYPE_ECHEANCE_INVALIDE");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dateEcheance)) {
    throw new Error("DATE_INVALIDE");
  }
  const avecInteret = interetAutorise(input.type) && !!input.avecInteret;
  const devise = input.devise === "USD" ? "USD" : "CDF";
  const ids = [
    input.comptePrincipalId,
    input.compteChargeId,
    input.compteDetteId,
    input.compteChargeInteretId,
    input.compteChargePenaliteId,
    input.compteDetteAccessoireId,
  ].filter(Boolean) as string[];
  for (const id of ids) {
    const c = await compteParId(id);
    if (!compteDansPlan(c)) throw new Error("COMPTE_HORS_PLAN");
  }
  if (roundMoney(input.montantPenalite) > 0 && !input.compteChargePenaliteId) {
    throw new Error("PENALITE_HORS_PLAN");
  }
  if (avecInteret && roundMoney(input.montantInteret) > 0) {
    if (!input.compteChargeInteretId || !input.compteDetteAccessoireId) {
      throw new Error("COMPTE_PLAN_REQUIS");
    }
  }
  if (input.budgetLigneId) {
    const ligne = await query<{ id: string }>(
      `SELECT id FROM budget_lignes WHERE id = $1 AND actif = TRUE`,
      [input.budgetLigneId]
    );
    if (!ligne.rows[0]) throw new Error("BUDGET_LIGNE_INTROUVABLE");
  }

  const res = await query<{ id: string }>(
    `INSERT INTO echeances (
       type_echeance, libelle, devise, montant_principal, avec_interet,
       montant_interet, montant_penalite, compte_principal_id, compte_charge_id,
       compte_dette_id, compte_charge_interet_id, compte_charge_penalite_id,
       compte_dette_accessoire_id, date_echeance, date_rappel, budget_ligne_id,
       rh_paiement_id, axe_projet_id, notes, cree_par
     ) VALUES (
       $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20
     ) RETURNING id`,
    [
      input.type,
      input.libelle.trim(),
      devise,
      roundMoney(input.montantPrincipal),
      avecInteret,
      avecInteret ? roundMoney(input.montantInteret) : 0,
      roundMoney(input.montantPenalite),
      input.comptePrincipalId || null,
      input.compteChargeId || null,
      input.compteDetteId || null,
      input.compteChargeInteretId || null,
      input.compteChargePenaliteId || null,
      input.compteDetteAccessoireId || null,
      input.dateEcheance,
      input.dateRappel || null,
      input.budgetLigneId || null,
      input.rhPaiementId || null,
      input.axeProjetId || null,
      input.notes || null,
      input.utilisateurId,
    ]
  );
  return res.rows[0];
}

const SELECT_ECHEANCE = `SELECT id, type_echeance, libelle, devise,
            montant_principal::text, avec_interet, montant_interet::text,
            montant_penalite::text, compte_principal_id, compte_charge_id,
            compte_dette_id, compte_charge_interet_id, compte_charge_penalite_id,
            compte_dette_accessoire_id, date_echeance::text, date_rappel::text,
            budget_ligne_id, rh_paiement_id, axe_projet_id,
            ecriture_constatation_id, ecriture_id::text, brouillard_id::text,
            origine, regle, notes
     FROM echeances WHERE id = $1`;

async function lireEcheancePourConstatation(
  id: string,
  q: typeof query,
  lock: boolean
) {
  const res = await q<EcheanceRow>(
    lock ? `${SELECT_ECHEANCE} FOR UPDATE` : SELECT_ECHEANCE,
    [id]
  );
  const row = res.rows[0];
  if (!row) throw new Error("ECHEANCE_INTROUVABLE");
  if (row.origine === "achat_credit") throw new Error("SUIVI_PAIEMENT");
  if (row.ecriture_constatation_id) throw new Error("DEJA_PORTE");
  const suivi = suiviEcheance({
    dateEcheance: row.date_echeance,
    dateRappel: row.date_rappel,
    aujourdhui: aujourdhuiKinshasa(),
    regle: row.regle,
  });
  const built = lignesConstatation(montantsDepuisRow(row), suivi);
  if (!built.ok) throw new Error(built.code);
  for (const l of built.lignes) {
    const c = await compteParId(l.compteId);
    if (!compteDansPlan(c)) throw new Error("COMPTE_HORS_PLAN");
  }
  return { row, suivi, lignes: built.lignes };
}

export async function preparerConstatation(id: string) {
  return lireEcheancePourConstatation(id, query, false);
}

export async function marquerPorte(id: string, ecritureId: string) {
  const res = await query(
    `UPDATE echeances
     SET ecriture_constatation_id = $2, modifie_le = NOW()
     WHERE id = $1 AND ecriture_constatation_id IS NULL`,
    [id, ecritureId]
  );
  if (!res.rowCount) throw new Error("DEJA_PORTE");
}

/**
 * Verrouille l’échéance, constate une seule pièce, puis lie l’écriture.
 * Un second appel concurrent attend le verrou et trouve déjà porté.
 */
export async function porterEcheanceAuBilan(
  id: string,
  poster: (prep: Awaited<ReturnType<typeof preparerConstatation>>) => Promise<{
    id?: string;
  }>
) {
  return withTransaction(async (q) => {
    const prep = await lireEcheancePourConstatation(id, q, true);
    if (!prep.row.axe_projet_id) {
      throw new Error("AXE_PROJET_REQUIS");
    }
    const created = await poster(prep);
    const ecritureId = created?.id ? String(created.id) : "";
    if (!ecritureId) throw new Error("ECRITURE_MANQUANTE");
    const upd = await q(
      `UPDATE echeances
       SET ecriture_constatation_id = $2, modifie_le = NOW()
       WHERE id = $1 AND ecriture_constatation_id IS NULL`,
      [id, ecritureId]
    );
    if (!upd.rowCount) throw new Error("DEJA_PORTE");
    return created;
  });
}

export { messageEcheance };
