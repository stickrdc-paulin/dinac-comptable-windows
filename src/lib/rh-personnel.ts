/** Personnel : un seul terme. Organisation sans projet, ou projet de la fiche. */

export const LIBELLE_PERSONNEL_ORGANISATION = "Personnel de l’organisation";

export function libelleAffectationPersonnel(
  projetLibelle: string | null | undefined
) {
  const texte = String(projetLibelle || "").trim();
  return texte || LIBELLE_PERSONNEL_ORGANISATION;
}

/**
 * Administrateur : tout le personnel.
 * Compte restreint sans projet affecté, ou session en échec : rien.
 * Sinon : personnel de l’organisation, et personnel des projets affectés.
 */
export function personnelVisible(
  ids: string[] | null,
  projetId: string | null | undefined
) {
  if (ids == null) return true;
  if (!ids.length) return false;
  const id = String(projetId || "").trim();
  if (!id) return true;
  return ids.includes(id);
}

export const REFUS_POSE_PAIEMENT_ORGANISATION =
  "Le paiement du personnel de l’organisation est réservé à l’ordonnateur et au validateur. Le préparateur ne le pose pas.";

/** Pièce de salaire sans projet : trésorerie et comptes 661 ou 422. Les anciens 641 et 421 restent reconnus. */
export function pieceSalaireOrganisation(opts: {
  axeProjetId?: string | null;
  lignes: Array<{
    numero?: string | null;
    compteNumero?: string | null;
    classe?: number | null;
  }>;
}) {
  if (String(opts.axeProjetId || "").trim()) return false;
  if (!opts.lignes.length) return false;
  const numero = (l: (typeof opts.lignes)[number]) =>
    String(l.numero || l.compteNumero || "").trim();
  const tresorerie = opts.lignes.some(
    (l) => Number(l.classe) === 5 || numero(l).startsWith("5")
  );
  const salaire = opts.lignes.some((l) => /^(661|422|641|421)/.test(numero(l)));
  return tresorerie && salaire;
}

export function refusPaiementPersonnel(opts: {
  projetFiche: string | null | undefined;
  lignes: { axeProjetId?: string | null }[];
}): string | null {
  const fiche = String(opts.projetFiche || "").trim();
  if (fiche) {
    if (
      !opts.lignes.length ||
      opts.lignes.some((l) => String(l.axeProjetId || "").trim() !== fiche)
    ) {
      return "Le paiement du personnel de projet exige le projet de la fiche.";
    }
    return null;
  }
  if (opts.lignes.some((l) => String(l.axeProjetId || "").trim())) {
    return "Le paiement du personnel de l’organisation n’est pas imputé à un projet.";
  }
  return null;
}

export function refusPaiementsMelanges(
  projets: Array<string | null | undefined>
): string | null {
  const uniques = [
    ...new Set(projets.map((p) => String(p || "").trim())),
  ];
  if (uniques.length > 1) {
    return "Un même paiement ne mélange pas le personnel de l’organisation et le personnel de projets différents.";
  }
  return null;
}
