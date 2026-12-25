import { NextResponse } from "next/server";
import { messageErreurPeriode } from "@/lib/projet-periode";
import { getCurrentUser } from "@/lib/auth";
import {
  MESSAGE_LIVRE_REEL_REFUSE,
  refusEcritureLivreDemande,
} from "@/lib/livres";
import { canEcrireDirectement } from "@/lib/roles";
import { createEcritureEquilibree } from "@/lib/accounting";
import { CANAL_JOURNAL } from "@/lib/canal-journal";
import { query } from "@/lib/db";
import { alerteDepassementBudget } from "@/lib/budget-saisie";
import { refusAchatCredit } from "@/lib/saisie-journal";
import { refusDateEcheanceAchat } from "@/lib/achat-credit-echeance";
import {
  enregistrerEcheanceAchatCredit,
  reglerEcheancesApresPaiement,
} from "@/lib/achat-credit-echeance-db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import {
  idsProjetsRestriction,
  sqlPieceProjetAutorise,
} from "@/lib/droits-projets";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  const projetsAutorises = await idsProjetsRestriction();
  const res = await query(
    `SELECT e.id, e.numero, e.date_ecriture::text, e.piece, e.libelle,
            j.code AS journal, u.login AS saisi_par,
            e.cree_le::text AS cree_le,
            COALESCE(SUM(l.debit),0)::text AS total_debit,
            COALESCE(SUM(l.credit),0)::text AS total_credit
     FROM ecritures e
     JOIN journaux j ON j.id = e.journal_id
     JOIN utilisateurs u ON u.id = e.cree_par
     LEFT JOIN lignes_ecriture l ON l.ecriture_id = e.id
     WHERE ${sqlPieceProjetAutorise("e", 1)}
     GROUP BY e.id, j.code, u.login, e.cree_le
     ORDER BY e.date_ecriture DESC, e.cree_le DESC, e.numero DESC
     LIMIT 100`,
    [projetsAutorises]
  );
  return NextResponse.json({ ecritures: res.rows });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canEcrireDirectement(user.role)) {
    return NextResponse.json(
      {
        erreur:
          "L’écriture directe dans les livres est réservée au Validateur et à l’Ordonnateur. Le Préparateur place la pièce au brouillard.",
      },
      { status: 403 }
    );
  }
  const body = await req.json().catch(() => null);
  const refusLivre = refusEcritureLivreDemande(user, body?.livre);
  if (refusLivre) {
    return NextResponse.json({ erreur: refusLivre }, { status: 403 });
  }
  try {
    const lignes = Array.isArray(body?.lignes)
      ? body.lignes.map(
          (l: {
            compteId?: string;
            libelle?: string;
            debit?: number;
            credit?: number;
            tiersId?: string;
            devise?: string;
            taux_cdf?: number;
            montant_saisi?: number;
            devise_saisie?: string;
          }) => ({
            compteId: String(l.compteId || ""),
            libelle: l.libelle ? String(l.libelle) : undefined,
            debit: Number(l.debit || 0),
            credit: Number(l.credit || 0),
            tiersId: l.tiersId ? String(l.tiersId) : undefined,
            devise: l.devise ? String(l.devise) : undefined,
            taux_cdf:
              l.taux_cdf != null && Number(l.taux_cdf) > 0
                ? Number(l.taux_cdf)
                : undefined,
            montant_saisi:
              l.montant_saisi != null ? Number(l.montant_saisi) : undefined,
            devise_saisie: l.devise_saisie
              ? String(l.devise_saisie)
              : undefined,
          })
        )
      : [];
    const motif = body?.motifAbsencePiece
      ? String(body.motifAbsencePiece).trim()
      : "";
    const pieceJointeNom = body?.pieceJointeNom
      ? String(body.pieceJointeNom).trim()
      : "";
    const pieceJointeBase64 = body?.pieceJointeBase64
      ? String(body.pieceJointeBase64)
      : "";
    const piece = body?.piece ? String(body.piece).trim() : "";
    const reglementBody = body?.reglement && typeof body.reglement === "object"
      ? body.reglement
      : null;
    await ensureSycebnlSchema();
    if (body?.achatCredit === true) {
      const ids = [...new Set(lignes.map((l: { compteId: string }) => l.compteId).filter(Boolean))];
      const comptesAchat = ids.length
        ? await query<{ id: string; numero: string; classe: number }>(
            `SELECT id::text, numero, classe FROM comptes WHERE id = ANY($1::uuid[])`,
            [ids]
          )
        : { rows: [] };
      const refusAchat = refusAchatCredit(lignes, comptesAchat.rows);
      if (refusAchat) {
        return NextResponse.json({ erreur: refusAchat }, { status: 400 });
      }
      const aTiers = lignes.some((l: { tiersId?: string | null }) => Boolean(l.tiersId));
      const nomDansLibelle =
        /—\s*\S/.test(String(body?.libelle || "")) ||
        lignes.some((l: { libelle?: string | null }) => /—\s*\S/.test(String(l.libelle || "")));
      if (!aTiers && !nomDansLibelle) {
        return NextResponse.json(
          { erreur: "Choisir un fournisseur dans la liste, ou saisir le nom occasionnel." },
          { status: 400 }
        );
      }
      const refusDate = refusDateEcheanceAchat(body?.dateEcheance);
      if (refusDate) {
        return NextResponse.json({ erreur: refusDate }, { status: 400 });
      }
    }
    const budgetLigneId = body?.budgetLigneId
      ? String(body.budgetLigneId)
      : undefined;
    const alerteDepassement = await alerteDepassementBudget({
      axeProjetId: body?.axeProjetId ? String(body.axeProjetId) : undefined,
      budgetLigneId,
      lignes,
    });
    const created = await createEcritureEquilibree({
      canal: CANAL_JOURNAL,
      journalCode: String(body?.journalCode || "OD"),
      dateEcriture: String(body?.dateEcriture || ""),
      piece: piece || undefined,
      libelle: String(body?.libelle || ""),
      lignes,
      ecritureChange: !!body?.ecritureChange,
      ecritureReglement: !!body?.ecritureReglement || !!reglementBody,
      reglement: reglementBody
        ? {
            sens:
              String(reglementBody.sens || "PAIEMENT") === "ENCAISSEMENT"
                ? "ENCAISSEMENT"
                : "PAIEMENT",
            compteContrepartieId: String(
              reglementBody.compteContrepartieId || ""
            ),
            compteTresoId: String(reglementBody.compteTresoId || ""),
            montantObligation: Number(reglementBody.montantObligation || 0),
            deviseObligation:
              String(reglementBody.deviseObligation || "USD") === "USD"
                ? "USD"
                : "CDF",
            montantCdf: Number(reglementBody.montantCdf || 0),
            montantUsd: Number(reglementBody.montantUsd || 0),
          }
        : undefined,
      utilisateurId: user.id,
      axeProjetId: body?.axeProjetId
        ? String(body.axeProjetId)
        : undefined,
      axeFondsId: body?.axeFondsId ? String(body.axeFondsId) : undefined,
      axeBailleurId: body?.axeBailleurId
        ? String(body.axeBailleurId)
        : undefined,
      budgetLigneId,
      porteSaisie: body?.porteSaisie ? String(body.porteSaisie) : undefined,
      requireBudgetLigne: true,
      pieceJointeNom: pieceJointeNom || undefined,
      pieceJointeBase64: pieceJointeBase64 || undefined,
      pieceJustifieeAbsence:
        !!body?.pieceJustifieeAbsence ||
        (!piece && !pieceJointeNom && !!motif),
      motifAbsencePiece: motif || undefined,
    });
    if (body?.achatCredit === true) {
      await enregistrerEcheanceAchatCredit({
        dateEcheance: String(body?.dateEcheance || ""),
        libelle: String(body?.libelle || ""),
        lignes,
        axeProjetId: body?.axeProjetId ? String(body.axeProjetId) : undefined,
        budgetLigneId,
        utilisateurId: user.id,
        ecritureId: created.id,
        dansLesLivres: true,
      });
    }
    await reglerEcheancesApresPaiement({
      lignes,
      libelle: String(body?.libelle || ""),
    });
    return NextResponse.json(
      { ecriture: created, alerteDepassement },
      { status: 201 }
    );
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur";
    const map: Record<string, string> = {
      ECRITURE_NON_EQUILIBREE:
        "Écriture refusée : débit et crédit doivent équilibrer. Une pièce ordinaire équilibre chaque devise native. Le change et les reports s’équilibrent en contrevaleur CDF.",
      ECRITURE_NON_EQUILIBREE_NATIF:
        "Écriture refusée : chaque devise native doit équilibrer (débit USD = crédit USD, débit CDF = crédit CDF). Une conversion USD↔CDF se saisit uniquement en écriture de change.",
      DEVISES_MIXTES_INTERDITES:
        "Saisie mixte USD/CDF refusée. Déposez l’USD sur la trésorerie USD (même compte, solde USD) ou passez par une écriture de change.",
      DEVISE_SAISIE_INCOMPATIBLE:
        "La devise de la somme doit être celle des comptes mouvementés. Pas de conversion automatique à la saisie.",
      CHANGE_DEVISES_REQUISES:
        "Une écriture de change doit mouvementer à la fois l’USD et le CDF.",
      CHANGE_TRESORERIE_REQUISE:
        "Le change se fait uniquement sur un compte de trésorerie, en deux lignes.",
      CHANGE_QUATRE_LIGNES:
        "Une conversion doit tenir dans une seule pièce de trésorerie.",
      CHANGE_COMPTES_INVALIDES:
        "Pièce de change : seule la trésorerie de l’annexe SYCEBNL est autorisée.",
      CHANGE_FINANCIER_RESERVE:
        "676000 et 776000 sont réservés à la clôture des disponibilités et au règlement d’une créance, d’une dette, d’un emprunt ou d’un prêt.",
      COMPTES_CHANGE_MANQUANTS:
        "Compte de trésorerie manquant pour l’écriture de change.",
      SENS_CHANGE_INVALIDE: "Sens de change invalide (USD → CDF ou CDF → USD).",
      CANAL_JOURNAL_REQUIS:
        "Écriture refusée : toutes les pièces passent par la Saisie des écritures (journal unique).",
      BILAN_DESEQUILIBRE:
        "Écriture refusée : elle déséquilibrerait le bilan (actif ≠ passif). Vérifiez les comptes et les montants.",
      LIGNE_INVALIDE: "Chaque ligne doit avoir soit un débit, soit un crédit.",
      AUCUN_EXERCICE: "Aucun exercice ouvert.",
      JOURNAUX_CLOTURES:
        "Les journaux de l’exercice sont clos. Aucune nouvelle pièce n’est acceptée. Consultez Clôture d’exercice.",
      REEVAL_USD_APRES:
        "La réévaluation des devises est déjà enregistrée. Aucune nouvelle pièce USD n’est acceptée sur cet exercice.",
      DATE_INVALIDE:
        "Date d’écriture invalide (format attendu AAAA-MM-JJ).",
      JOURNAL_INCONNU: "Journal inconnu.",
      JOURNAL_NON_AUTORISE:
        "Ce journal n’est pas ouvert à votre compte. Demandez le droit à l’ordonnateur.",
      TAUX_MANQUANT:
        "Taux admin manquant. L’ordonnateur doit valider l’achat, la vente et le taux direction USD (FC pour 1 USD) dans Paramètres → Taux de change.",
      REGLEMENT_INCOMPLET:
        "Règlement incomplet : indiquer le compte à régler, la trésorerie, le montant et les devises.",
      REGLEMENT_MONTANTS_INCOHERENTS:
        "Les montants USD et CDF ne couvrent pas l’obligation au taux direction.",
      REGLEMENT_SANS_776:
        "676000 et 776000 ne s’utilisent au règlement que pour une créance, une dette, un emprunt ou un prêt.",
      REGLEMENT_SOLDE_FINANCIER:
        "Le règlement dépasse le solde USD encore ouvert de la créance ou de la dette.",
      REGLEMENT_COUT_HISTORIQUE:
        "Le coût historique de la créance ou de la dette ne peut pas être lu sur le solde ouvert.",
      REGLEMENT_TRESORERIE_REQUISE:
        "Le règlement passe par un seul compte de caisse ou de banque.",
      REGLEMENT_POSITIONS_CHANGE:
        "Le règlement reste dans la devise de l’obligation. La conversion est une écriture de change séparée.",
      CONVERSION_CHANGE_SEPAREE:
        "Pas de conversion automatique à la saisie. Convertissez d’abord par une écriture de change, puis réglez dans la devise de l’obligation.",
      SENS_REGLEMENT_INVALIDE: "Sens de règlement invalide (paiement ou encaissement).",
      MONTANT_INVALIDE: "Saisir une somme supérieure à zéro.",
      CONTREPARTIE_IDENTIQUE: "La contrepartie doit être un compte différent.",
      COMPTE_NON_AUTORISE:
        "Compte non autorisé à la saisie (inactif, parent MULTI ou interdit SYCEBNL).",
      COMPTE_INCONNU:
        "Compte inconnu : il doit exister dans le plan comptable.",
      COMPTE_HORS_PLAN:
        "Écriture refusée : un compte n’existe pas dans le plan comptable. Aucun solde hors plan.",
      COMPTE_HORS_ARBRE:
        "Écriture refusée : un compte n’appartient pas à l’arbre officiel SYCEBNL.",
      COMPTE_OFFICIEL_MANQUANT:
        "Écriture refusée : le compte officiel de remplacement n’a pas pu être ouvert.",
      COMPTE_SANS_CORRESPONDANT:
        "Écriture refusée : aucun compte officiel unique ne remplace ce compte.",
      AXE_PROJET_REQUIS:
        "Axe projet obligatoire sur chaque écriture.",
      QUOTE_PART_SANS_462:
        "Le compte 702 doit être lié aux fonds d’administration 462/463/464 dans la même pièce.",
      QUOTE_PART_SANS_EMPLOI:
        "Quote-part 702 refusée : elle dépasserait les charges encore en compte. Contrepasser d’abord les emplois, ou lier 702 aux charges.",
      SOUS_COMPTE_DEVISE_MANQUANT:
        "Compte parent sans sous-compte pour cette devise — créez USD et CDF au plan.",
      PIECE_REQUISE:
        "Pièce jointe obligatoire (ou motif d’absence) pour trésorerie / dépense.",
      RESSOURCE_AU_DEBIT:
        "Une ressource se saisit au crédit. Pour recevoir des fonds d’un projet, choisir le compte de fonds d’investissement ou de fonctionnement, puis la banque, la caisse ou le mobile money. À l’emploi, les fonds d’administration passent ensuite en produit.",
      PAS_OPERATION_DIVERSE:
        "Cette pièce n’est pas une opération diverse. Une opération diverse doit contenir au moins un virement interne (banque, caisse ou mobile money) et au moins une entrée ou une sortie de fonds. Une entrée ou une sortie seule se saisit dans Banque, Caisse ou Mobile Money. Un virement seul se saisit aussi dans ces journaux.",
    };
    if (msg === "JOURNAL_NON_AUTORISE") {
      return NextResponse.json(
        { erreur: map.JOURNAL_NON_AUTORISE },
        { status: 403 }
      );
    }
    if (msg === "LIVRE_REEL_REFUSE") {
      return NextResponse.json(
        { erreur: MESSAGE_LIVRE_REEL_REFUSE },
        { status: 403 }
      );
    }
    let erreur = map[msg] || msg;
    if (msg.startsWith("COMPTE_SANS_CORRESPONDANT:")) {
      erreur = `Écriture refusée : ${msg.slice("COMPTE_SANS_CORRESPONDANT:".length)}`;
    } else if (msg.startsWith("COMPTE_INACTIF:")) {
      erreur = `Écriture refusée : le compte ${msg.slice("COMPTE_INACTIF:".length)} est inactif — le réactiver avant saisie (sinon le bilan se déséquilibre).`;
    } else if (msg.startsWith("COMPTE_HORS_BILAN:")) {
      erreur = `Écriture refusée : le compte ${msg.slice("COMPTE_HORS_BILAN:".length)} est hors périmètre bilan (classes 1–7).`;
    } else if (
      msg.includes(":") &&
      /^(DATES_PROJET_REQUISES|PREPARATION_AVANT_OUVERTURE|EXECUTION_AVANT_PREPARATION|FIN_AVANT_EXECUTION|FIN_AVANT_OUVERTURE|PROJET_CLOS|DATE_HORS_PERIODE_PROJET|PROJET_PERIODE_TERMINEE|PHASE_DEPENSE_REQUISE|DEPENSE_AVANT_PREPARATION|DEPENSE_PREPARATION_APRES_EXECUTION|DEPENSE_EXECUTION_AVANT_DEBUT):/.test(
        msg
      )
    ) {
      erreur = messageErreurPeriode(msg);
    } else if (msg.startsWith("DATE_HORS_EXERCICE:")) {
      const parts = msg.split(":");
      const code = parts[1] || "";
      const debut = parts[2] || "";
      const fin = parts[3] || "";
      erreur = `Date hors exercice ouvert ${code} (${debut} → ${fin}). Redatez l’écriture ou ouvrez l’exercice correspondant.`;
    } else if (msg.startsWith("Fonds insuffisants")) {
      erreur = msg;
    } else if (msg.startsWith("Fonds projet insuffisants")) {
      erreur = msg;
    } else if (msg.startsWith("SOUS_COMPTE_DEVISE_MANQUANT")) {
      erreur =
        "Compte parent sans sous-compte pour cette devise — créez USD et CDF au plan.";
    } else if (msg.startsWith("DEVISE_COMPTE_INCOMPATIBLE")) {
      erreur =
        "La devise de la ligne doit être USD ou CDF. Un numéro de compte porte les deux devises ; le change reste une écriture de conversion.";
    }
    return NextResponse.json({ erreur }, { status: 400 });
  }
}
