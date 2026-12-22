import { query } from "./db";
import {
  ecritureVisiblePourProjets,
  idsProjetsRestriction,
  projetAutorise,
} from "./droits-projets";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";
import {
  aujourdhuiKinshasa,
  roundMoney,
} from "./echeances";
import {
  deviseAchatCredit,
  dateEcheanceAchatValide,
  ligneChargeAchat,
  ligneFournisseurAchat,
  montantAchatCredit,
  nomFournisseurDepuisLibelle,
  pieceEstAchatCredit,
  pieceEstPaiementFournisseur,
  refusDateEcheanceAchat,
  type CompteAchatCredit,
  type LigneAchatCredit,
} from "./achat-credit-echeance";

type LigneDb = LigneAchatCredit & {
  compteId: string;
  debit: number;
  credit: number;
  axe_projet_id?: string | null;
};

async function comptesParIds(ids: string[]): Promise<CompteAchatCredit[]> {
  const uniques = [...new Set(ids.filter(Boolean))];
  if (uniques.length === 0) return [];
  const res = await query<CompteAchatCredit>(
    `SELECT id::text, numero, classe FROM comptes WHERE id = ANY($1::uuid[])`,
    [uniques]
  );
  return res.rows;
}

function lireLignesJson(value: unknown): LigneDb[] {
  if (!Array.isArray(value)) return [];
  return value.map((raw) => {
    const l = raw as Record<string, unknown>;
    return {
      compteId: String(l.compteId || l.compte_id || ""),
      debit: Number(l.debit || 0),
      credit: Number(l.credit || 0),
      devise: l.devise ? String(l.devise) : undefined,
      tiersId: l.tiersId || l.tiers_id ? String(l.tiersId || l.tiers_id) : undefined,
      libelle: l.libelle ? String(l.libelle) : undefined,
      axe_projet_id:
        l.axeProjetId || l.axe_projet_id
          ? String(l.axeProjetId || l.axe_projet_id)
          : null,
    };
  });
}

function achatVisiblePourProjets(
  lignes: { axe_projet_id?: string | null }[],
  axePiece: string | null | undefined,
  ids: string[] | null
) {
  if (ids == null) return true;
  if (lignes.some((l) => l.axe_projet_id)) {
    return ecritureVisiblePourProjets(lignes, ids);
  }
  return projetAutorise(ids, axePiece);
}

export type AchatSansEcheance = {
  id: string;
  source: "livres" | "brouillard";
  ecritureId: string | null;
  brouillardId: string | null;
  libelle: string;
  devise: "CDF" | "USD";
  montant: number;
  dateEcriture: string;
  dateEcheance: null;
  suiviLibelle: string;
};

export async function enregistrerEcheanceAchatCredit(input: {
  dateEcheance: string;
  libelle: string;
  lignes: LigneAchatCredit[];
  axeProjetId?: string;
  budgetLigneId?: string;
  utilisateurId: string;
  ecritureId?: string;
  brouillardId?: string;
  dansLesLivres: boolean;
}): Promise<string | null> {
  await ensureSycebnlSchema();
  const refus = refusDateEcheanceAchat(input.dateEcheance);
  if (refus) throw new Error(refus);
  const ids = (input.lignes || []).map((l) => String(l.compteId || "")).filter(Boolean);
  const comptes = await comptesParIds(ids);
  if (!pieceEstAchatCredit(input.lignes, comptes) && input.lignes.length > 0) {
    // Les contrôles de forme restent ceux de l’achat. Ici on n’enregistre
    // l’échéance que si la pièce est bien un achat à crédit.
    if (!input.ecritureId && !input.brouillardId) return null;
  }
  const charge = ligneChargeAchat(input.lignes, comptes);
  const fournisseur = ligneFournisseurAchat(input.lignes, comptes);
  const devise = deviseAchatCredit(input.lignes);
  const montant = montantAchatCredit(input.lignes);
  if (input.brouillardId) {
    const deja = await query<{ id: string }>(
      `SELECT id FROM echeances WHERE brouillard_id = $1`,
      [input.brouillardId]
    );
    if (deja.rows[0]) {
      await query(
        `UPDATE echeances
         SET date_echeance = $2::date, libelle = $3, devise = $4,
             montant_principal = $5, compte_charge_id = $6, compte_dette_id = $7,
             compte_principal_id = $7, budget_ligne_id = $8, axe_projet_id = $9,
             modifie_le = NOW()
         WHERE id = $1`,
        [
          deja.rows[0].id,
          input.dateEcheance,
          input.libelle.trim(),
          devise,
          roundMoney(montant),
          charge?.compteId || null,
          fournisseur?.compteId || null,
          input.budgetLigneId || null,
          input.axeProjetId || null,
        ]
      );
      return deja.rows[0].id;
    }
  }
  if (input.ecritureId) {
    const deja = await query<{ id: string }>(
      `SELECT id FROM echeances WHERE ecriture_id = $1`,
      [input.ecritureId]
    );
    if (deja.rows[0]) return deja.rows[0].id;
  }
  const res = await query<{ id: string }>(
    `INSERT INTO echeances (
       type_echeance, libelle, devise, montant_principal, avec_interet,
       montant_interet, montant_penalite, compte_principal_id, compte_charge_id,
       compte_dette_id, date_echeance, budget_ligne_id, axe_projet_id, notes,
       cree_par, ecriture_id, brouillard_id, origine, ecriture_constatation_id
     ) VALUES (
       'fournisseur',$1,$2,$3,FALSE,0,0,$4,$5,$4,$6::date,$7,$8,$9,$10,$11,$12,
       'achat_credit',$13
     ) RETURNING id`,
    [
      input.libelle.trim(),
      devise,
      roundMoney(montant),
      fournisseur?.compteId || null,
      charge?.compteId || null,
      input.dateEcheance,
      input.budgetLigneId || null,
      input.axeProjetId || null,
      "Achat à crédit — suivi du paiement. La pièce d’achat est déjà le support comptable.",
      input.utilisateurId,
      input.ecritureId || null,
      input.brouillardId || null,
      input.dansLesLivres && input.ecritureId ? input.ecritureId : null,
    ]
  );
  return res.rows[0]?.id || null;
}

export async function lierEcheanceAchatValide(
  brouillardId: string,
  ecritureId: string
): Promise<void> {
  await ensureSycebnlSchema();
  await query(
    `UPDATE echeances
     SET ecriture_id = $2,
         ecriture_constatation_id = COALESCE(ecriture_constatation_id, $2),
         brouillard_id = NULL,
         modifie_le = NOW()
     WHERE brouillard_id = $1`,
    [brouillardId, ecritureId]
  );
}

export async function retirerEcheanceBrouillard(brouillardId: string): Promise<void> {
  await ensureSycebnlSchema();
  await query(
    `DELETE FROM echeances
     WHERE brouillard_id = $1 AND ecriture_id IS NULL AND COALESCE(regle, FALSE) = FALSE`,
    [brouillardId]
  );
}

export async function preciserEcheanceAchat(input: {
  ecritureId?: string;
  brouillardId?: string;
  dateEcheance: string;
  utilisateurId: string;
}): Promise<string> {
  await ensureSycebnlSchema();
  const refus = refusDateEcheanceAchat(input.dateEcheance);
  if (refus) throw new Error(refus);
  if (input.brouillardId) {
    const piece = await query<{
      libelle: string;
      lignes: unknown;
      axe_projet_id: string | null;
      budget_ligne_id: string | null;
    }>(
      `SELECT libelle, lignes, axe_projet_id::text, budget_ligne_id::text
       FROM brouillard_ecritures
       WHERE id = $1 AND statut = 'brouillon'`,
      [input.brouillardId]
    );
    if (!piece.rows[0]) throw new Error("Pièce de brouillard introuvable.");
    await query(
      `UPDATE brouillard_ecritures SET date_echeance = $2::date WHERE id = $1`,
      [input.brouillardId, input.dateEcheance]
    );
    const id = await enregistrerEcheanceAchatCredit({
      dateEcheance: input.dateEcheance,
      libelle: piece.rows[0].libelle,
      lignes: lireLignesJson(piece.rows[0].lignes),
      axeProjetId: piece.rows[0].axe_projet_id || undefined,
      budgetLigneId: piece.rows[0].budget_ligne_id || undefined,
      utilisateurId: input.utilisateurId,
      brouillardId: input.brouillardId,
      dansLesLivres: false,
    });
    if (!id) throw new Error("Échéance non enregistrée.");
    return id;
  }
  if (!input.ecritureId) throw new Error("Pièce d’achat introuvable.");
  const piece = await query<{
    libelle: string;
    axe_projet_id: string | null;
    budget_ligne_id: string | null;
  }>(
    `SELECT e.libelle,
            (SELECT l.axe_projet_id::text FROM lignes_ecriture l WHERE l.ecriture_id = e.id AND l.axe_projet_id IS NOT NULL LIMIT 1) AS axe_projet_id,
            (SELECT l.budget_ligne_id::text FROM lignes_ecriture l WHERE l.ecriture_id = e.id AND l.budget_ligne_id IS NOT NULL LIMIT 1) AS budget_ligne_id
     FROM ecritures e WHERE e.id = $1`,
    [input.ecritureId]
  );
  if (!piece.rows[0]) throw new Error("Pièce d’achat introuvable.");
  const lignes = await query<LigneDb>(
    `SELECT compte_id::text AS "compteId", debit::float8 AS debit, credit::float8 AS credit,
            devise, tiers_id::text AS "tiersId", libelle
     FROM lignes_ecriture WHERE ecriture_id = $1`,
    [input.ecritureId]
  );
  const id = await enregistrerEcheanceAchatCredit({
    dateEcheance: input.dateEcheance,
    libelle: piece.rows[0].libelle,
    lignes: lignes.rows,
    axeProjetId: piece.rows[0].axe_projet_id || undefined,
    budgetLigneId: piece.rows[0].budget_ligne_id || undefined,
    utilisateurId: input.utilisateurId,
    ecritureId: input.ecritureId,
    dansLesLivres: true,
  });
  if (!id) throw new Error("Échéance non enregistrée.");
  return id;
}

export async function marquerRegleesDetectees(): Promise<void> {
  await query(
    `UPDATE echeances e
     SET regle = TRUE, modifie_le = NOW()
     WHERE COALESCE(e.regle, FALSE) = FALSE
       AND e.ecriture_id IS NOT NULL
       AND EXISTS (
         SELECT 1
         FROM lignes_ecriture l
         JOIN comptes c ON c.id = l.compte_id
         WHERE l.ecriture_id = e.ecriture_id
           AND (c.numero LIKE '401%' OR c.numero LIKE '404%')
           AND COALESCE(NULLIF(BTRIM(l.lettrage), ''), '') <> ''
       )`
  );
}

export async function reglerEcheancesApresPaiement(input: {
  lignes: LigneAchatCredit[];
  libelle: string;
}): Promise<number> {
  await ensureSycebnlSchema();
  const ids = (input.lignes || []).map((l) => String(l.compteId || "")).filter(Boolean);
  const comptes = await comptesParIds(ids);
  if (!pieceEstPaiementFournisseur(input.lignes, comptes)) return 0;
  const paiements = (input.lignes || []).filter((l) => {
    if (!(Number(l.debit || 0) > 0.009)) return false;
    const compte = comptes.find((c) => c.id === String(l.compteId || ""));
    return Boolean(compte && String(compte.numero || "").match(/^(401|404)/));
  });
  let n = 0;
  for (const paiement of paiements) {
    const devise =
      String(paiement.devise || "CDF").toUpperCase() === "USD" ? "USD" : "CDF";
    let reste = roundMoney(Number(paiement.debit || 0));
    if (!(reste > 0)) continue;
    const tiersId = paiement.tiersId ? String(paiement.tiersId) : "";
    const nom = nomFournisseurDepuisLibelle(
      String(paiement.libelle || input.libelle || "")
    );
    const ouvertes = await query<{
      id: string;
      montant_principal: string;
      libelle: string;
      tiers_id: string | null;
    }>(
      `SELECT e.id, e.montant_principal::text, e.libelle,
              (SELECT l.tiers_id::text
               FROM lignes_ecriture l
               JOIN comptes c ON c.id = l.compte_id
               WHERE l.ecriture_id = e.ecriture_id
                 AND (c.numero LIKE '401%' OR c.numero LIKE '404%')
               LIMIT 1) AS tiers_id
       FROM echeances e
       WHERE e.type_echeance = 'fournisseur'
         AND COALESCE(e.regle, FALSE) = FALSE
         AND e.devise = $1
         AND (e.origine = 'achat_credit' OR e.ecriture_id IS NOT NULL)
       ORDER BY e.date_echeance NULLS LAST, e.cree_le`,
      [devise]
    );
    for (const echeance of ouvertes.rows) {
      if (!(reste > 0.009)) break;
      const memeTiers = Boolean(tiersId && echeance.tiers_id && tiersId === echeance.tiers_id);
      const memeNom =
        Boolean(nom) &&
        nomFournisseurDepuisLibelle(echeance.libelle).toLowerCase() === nom.toLowerCase();
      if (!memeTiers && !memeNom) continue;
      const montant = roundMoney(Number(echeance.montant_principal || 0));
      if (reste + 0.009 < montant) continue;
      await query(
        `UPDATE echeances SET regle = TRUE, modifie_le = NOW() WHERE id = $1`,
        [echeance.id]
      );
      reste = roundMoney(reste - montant);
      n += 1;
    }
  }
  await marquerRegleesDetectees();
  return n;
}

export async function listAchatsCreditSansEcheance(): Promise<AchatSansEcheance[]> {
  await ensureSycebnlSchema();
  await marquerRegleesDetectees();
  const projetsAutorises = await idsProjetsRestriction();
  const livres = await query<{
    id: string;
    libelle: string;
    date_ecriture: string;
  }>(
    `SELECT e.id::text, e.libelle, e.date_ecriture::text
     FROM ecritures e
     WHERE NOT EXISTS (
       SELECT 1 FROM echeances x WHERE x.ecriture_id = e.id
     )
     ORDER BY e.date_ecriture, e.numero`
  );
  const out: AchatSansEcheance[] = [];
  for (const piece of livres.rows) {
    const lignes = await query<LigneDb>(
      `SELECT compte_id::text AS "compteId", debit::float8 AS debit, credit::float8 AS credit,
              devise, tiers_id::text AS "tiersId", libelle, axe_projet_id::text AS axe_projet_id
       FROM lignes_ecriture WHERE ecriture_id = $1`,
      [piece.id]
    );
    const comptes = await comptesParIds(lignes.rows.map((l) => l.compteId));
    if (!pieceEstAchatCredit(lignes.rows, comptes)) continue;
    if (!achatVisiblePourProjets(lignes.rows, null, projetsAutorises)) continue;
    const fournisseur = ligneFournisseurAchat(lignes.rows, comptes);
    const dejaLettre = await query<{ n: string }>(
      `SELECT COUNT(*)::text AS n
       FROM lignes_ecriture l
       JOIN comptes c ON c.id = l.compte_id
       WHERE l.ecriture_id = $1
         AND (c.numero LIKE '401%' OR c.numero LIKE '404%')
         AND COALESCE(NULLIF(BTRIM(l.lettrage), ''), '') <> ''`,
      [piece.id]
    );
    if (Number(dejaLettre.rows[0]?.n || 0) > 0) continue;
    out.push({
      id: `achat-${piece.id}`,
      source: "livres",
      ecritureId: piece.id,
      brouillardId: null,
      libelle: piece.libelle,
      devise: deviseAchatCredit(lignes.rows),
      montant: montantAchatCredit(lignes.rows),
      dateEcriture: piece.date_ecriture,
      dateEcheance: null,
      suiviLibelle: "Échéance à préciser",
    });
    void fournisseur;
  }

  const brouillons = await query<{
    id: string;
    libelle: string;
    date_ecriture: string;
    date_echeance: string | null;
    lignes: unknown;
    axe_projet_id: string | null;
  }>(
    `SELECT id::text, libelle, date_ecriture::text, date_echeance::text, lignes,
            axe_projet_id::text
     FROM brouillard_ecritures
     WHERE statut = 'brouillon'
     ORDER BY date_ecriture, cree_le`
  );
  for (const piece of brouillons.rows) {
    if (dateEcheanceAchatValide(piece.date_echeance)) continue;
    const lignes = lireLignesJson(piece.lignes);
    const comptes = await comptesParIds(lignes.map((l) => l.compteId));
    if (!pieceEstAchatCredit(lignes, comptes)) continue;
    if (!achatVisiblePourProjets(lignes, piece.axe_projet_id, projetsAutorises)) {
      continue;
    }
    const deja = await query<{ id: string }>(
      `SELECT id FROM echeances WHERE brouillard_id = $1`,
      [piece.id]
    );
    if (deja.rows[0]) continue;
    out.push({
      id: `brouillon-${piece.id}`,
      source: "brouillard",
      ecritureId: null,
      brouillardId: piece.id,
      libelle: piece.libelle,
      devise: deviseAchatCredit(lignes),
      montant: montantAchatCredit(lignes),
      dateEcriture: piece.date_ecriture,
      dateEcheance: null,
      suiviLibelle: "Échéance à préciser",
    });
  }

  return out.sort((a, b) => {
    if (a.devise !== b.devise) return a.devise === "USD" ? -1 : 1;
    return a.dateEcriture.localeCompare(b.dateEcriture);
  });
}

export { aujourdhuiKinshasa };
