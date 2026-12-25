/**
 * Verrou du plan SYCEBNL.
 * L’Acte uniforme fait foi. Un numéro n’est admis que s’il figure dans
 * l’annexe ou s’il prolonge un compte de cette liste.
 * Les comptes déjà postés hors sens officiel restent lisibles ;
 * une nouvelle saisie est reportée sur le compte officiel correspondant.
 */

import planOfficiel from "./sycebnl-plan-officiel.json";

export type CompteOfficiel = {
  numero: string;
  libelle: string;
  classe: number;
};

export type ComptePlanRef = {
  numero?: string | null;
  libelle?: string | null;
};

const COMPTES_OFFICIELS: CompteOfficiel[] = planOfficiel.comptes;
const PAR_NUMERO = new Map(COMPTES_OFFICIELS.map((c) => [c.numero, c]));
const NUMEROS_OFFICIELS = COMPTES_OFFICIELS.map((c) => c.numero).sort(
  (a, b) => b.length - a.length
);

export const COMPTE_CAISSE_OFFICIEL = "571000";
export const COMPTE_CAISSE_SUBSTITUTION = "571100";
export const COMPTE_MOBILE_OFFICIEL = "552000";
export const COMPTE_BANQUE_OFFICIEL = "521000";
/** Numéros historiques, hors annexe. Une nouvelle saisie est refusée. */
export const COMPTE_POSITION_USD_LEGACY = "478100";
export const COMPTE_POSITION_CDF_LEGACY = "478200";

export const MESSAGE_COMPTE_HORS_ARBRE =
  "Compte hors arbre officiel SYCEBNL. Le numéro doit figurer dans l’annexe de l’Acte uniforme, ou prolonger un compte de cette liste.";

export const MESSAGE_COMPTE_OFFICIEL_VERROUILLE =
  "Compte officiel SYCEBNL : il ne peut être ni modifié ni supprimé.";

export const MESSAGE_COMPTE_OFFICIEL_DEFAUT =
  "Ce compte officiel est installé par défaut. Un nouveau compte peut seulement le prolonger.";

export const MESSAGE_ECRITURE_HORS_ARBRE =
  "Écriture refusée : un compte n’appartient pas à l’arbre officiel SYCEBNL.";

function digits(numero: string | null | undefined): string {
  return String(numero || "").replace(/\D/g, "");
}

function normaliserLibelle(libelle: string | null | undefined): string {
  return String(libelle || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

export function listePlanOfficiel(): CompteOfficiel[] {
  return COMPTES_OFFICIELS;
}

export function compteOfficielExact(numero: string): CompteOfficiel | null {
  return PAR_NUMERO.get(digits(numero)) || null;
}

/** Plus long compte officiel dont le numéro est un préfixe du numéro saisi. */
export function compteOfficielParent(numero: string): CompteOfficiel | null {
  const n = digits(numero);
  if (!n) return null;
  // 656 et 756 sont au chapitre 22 du SYSCOHADA. Ils sont absents de l’annexe SYCEBNL.
  if (/^(656|756)/.test(n)) return null;
  const exact = PAR_NUMERO.get(n);
  if (exact) return exact;
  for (const code of NUMEROS_OFFICIELS) {
    // Un sous-compte prolonge un compte divisionnaire ou d’imputation
    // (3 chiffres ou plus). Prolonger seulement un compte principal à
    // 2 chiffres ouvrirait des numéros hors annexe, par exemple 166000.
    if (code.length >= 3 && n.startsWith(code) && n.length > code.length) {
      return PAR_NUMERO.get(code) || null;
    }
  }
  return null;
}

export function compteDansArbreOfficiel(numero: string): boolean {
  return compteOfficielParent(numero) != null;
}

export function classeOfficielle(numero: string): number | null {
  const parent = compteOfficielParent(numero);
  return parent ? parent.classe : null;
}

export function validerCompteArbreOfficiel(input: {
  numero: string;
  classe?: number | null;
}): { ok: true; parent: CompteOfficiel } | { ok: false; erreur: string } {
  const numero = digits(input.numero);
  if (!numero) {
    return { ok: false, erreur: MESSAGE_COMPTE_HORS_ARBRE };
  }
  const parent = compteOfficielParent(numero);
  if (!parent) {
    return { ok: false, erreur: MESSAGE_COMPTE_HORS_ARBRE };
  }
  if (
    input.classe != null &&
    Number.isFinite(Number(input.classe)) &&
    Number(input.classe) !== parent.classe
  ) {
    return {
      ok: false,
      erreur: `Classe ${input.classe} incompatible avec le compte officiel ${parent.numero} (classe ${parent.classe}).`,
    };
  }
  return { ok: true, parent };
}

export function estPositionChangeOfficielleOuLegacy(numero: string): boolean {
  const n = digits(numero);
  return n === COMPTE_POSITION_USD_LEGACY || n === COMPTE_POSITION_CDF_LEGACY;
}

type EcartSens = {
  numero: string;
  testLibelle?: (libelle: string) => boolean;
  officiel: string;
  motif: string;
};

const ECARTS_SENS: EcartSens[] = [
  {
    numero: "161000",
    testLibelle: (l) => /emprunt|pret/.test(l),
    officiel: "188000",
    motif: "161 = avances de fonds à justifier ; les emprunts sont au compte 18",
  },
  {
    numero: "408000",
    testLibelle: (l) => /bailleur|ressource/.test(l),
    officiel: "469200",
    motif: "408 = fournisseurs, factures non parvenues",
  },
  {
    numero: "411000",
    testLibelle: (l) => /client|usager/.test(l),
    officiel: "412000",
    motif: "411 = adhérents ; les clients-usagers sont au compte 412",
  },
  {
    numero: "421000",
    testLibelle: (l) => /remuneration/.test(l),
    officiel: "422000",
    motif: "421 = avances et acomptes ; les rémunérations dues sont au compte 422",
  },
  {
    numero: "467000",
    officiel: "471000",
    motif: "467 n’est pas dans la liste officielle ; les débiteurs divers sont au compte 471",
  },
  {
    numero: "467100",
    officiel: "409100",
    motif: "467 n’est pas dans la liste officielle ; les avances fournisseurs sont au compte 4091",
  },
  {
    numero: "531000",
    testLibelle: (l) => /caisse/.test(l) || l.length === 0,
    officiel: COMPTE_CAISSE_OFFICIEL,
    motif: "531 = banques postales ; la caisse est au compte 571",
  },
  {
    numero: "571000",
    testLibelle: (l) => /mobile|money|electronique/.test(l),
    officiel: COMPTE_MOBILE_OFFICIEL,
    motif: "571 = caisse en monnaie nationale ; le mobile money est au compte 552",
  },
  {
    numero: "611000",
    officiel: "638000",
    motif: "611 n’est pas dans la liste officielle ; les autres charges externes sont au compte 638",
  },
  {
    numero: "641000",
    testLibelle: (l) => /remuneration|personnel|salaire/.test(l) || l.length === 0,
    officiel: "661000",
    motif: "641 = impôts et taxes directs ; les rémunérations sont au compte 661",
  },
  {
    numero: "651000",
    testLibelle: (l) => /autre|emploi|charge/.test(l) || l.length === 0,
    officiel: "658000",
    motif: "651 = pertes sur créances ; les charges diverses sont au compte 658",
  },
  {
    numero: "701000",
    officiel: "",
    motif:
      "701 = Cotisations des adhérents. Un projet de développement crédite 162 à 164 pour les fonds affectés aux investissements et 462 à 464 pour les fonds d’administration. 701000 ne reçoit plus de fonds.",
  },
  {
    numero: "751000",
    officiel: "",
    motif:
      "751 = Profits sur créances Adhérents, clients-usagers, et autres débiteurs. 751000 ne reçoit plus de fonds. Les autres ressources sont comptabilisées en produits selon leur nature.",
  },
  {
    numero: "478100",
    testLibelle: (l) => /position|change/.test(l) || l.length === 0,
    officiel: "",
    motif:
      "478100 n’est pas un compte de l’annexe. 4781 est la diminution des créances d’exploitation. Une nouvelle saisie sur 478100 est refusée. Les écritures déjà postées restent lisibles.",
  },
  {
    numero: "478200",
    testLibelle: (l) => /position|change/.test(l) || l.length === 0,
    officiel: "",
    motif:
      "478200 n’est pas un compte de l’annexe. 4782 est la diminution des créances financières. Une nouvelle saisie sur 478200 est refusée. Les écritures déjà postées restent lisibles.",
  },
  {
    numero: "166000",
    officiel: "188000",
    motif: "166 n’est pas dans la liste officielle ; les emprunts sont au compte 18",
  },
  {
    numero: "16500",
    officiel: "165000",
    motif: "16500 est trop court pour le numéro d’imputation DINAC ; le compte officiel allongé est 165000",
  },
  {
    numero: "528800",
    officiel: "521000",
    motif: "5288 n’est pas dans la liste officielle ; la banque est au compte 521",
  },
  {
    numero: "528801",
    officiel: "521000",
    motif: "5288 n’est pas dans la liste officielle ; la banque est au compte 521",
  },
  {
    numero: "528802",
    officiel: "521000",
    motif: "5288 n’est pas dans la liste officielle ; la banque est au compte 521",
  },
];

export type CorrespondanceEcart = {
  ancien: string;
  officiel: string;
  motif: string;
};

export function correspondanceCompteEcarte(
  compte: ComptePlanRef
): CorrespondanceEcart | null {
  const numero = digits(compte.numero);
  if (!numero) return null;
  const libelle = normaliserLibelle(compte.libelle);
  for (const ecart of ECARTS_SENS) {
    if (ecart.numero !== numero) continue;
    if (ecart.testLibelle && !ecart.testLibelle(libelle)) continue;
    return { ancien: numero, officiel: ecart.officiel, motif: ecart.motif };
  }
  if (!compteDansArbreOfficiel(numero)) {
    return {
      ancien: numero,
      officiel: "",
      motif: "numéro hors liste officielle",
    };
  }
  return null;
}

export function numeroPourNouvelleSaisie(
  compte: ComptePlanRef,
  comptesLivre: ComptePlanRef[] = []
): string {
  const numero = digits(compte.numero);
  const corr = correspondanceCompteEcarte(compte);
  if (!corr || !corr.officiel) return numero;
  if (corr.ancien === "531000") {
    const cible571 = comptesLivre.find((c) => digits(c.numero) === "571000");
    if (
      cible571 &&
      /mobile|money|electronique/.test(normaliserLibelle(cible571.libelle))
    ) {
      const deja571100 = comptesLivre.some(
        (c) => digits(c.numero) === COMPTE_CAISSE_SUBSTITUTION
      );
      const deja5710000 = comptesLivre.find(
        (c) => digits(c.numero) === "5710000"
      );
      if (deja5710000 && /caisse/.test(normaliserLibelle(deja5710000.libelle))) {
        return "5710000";
      }
      return COMPTE_CAISSE_SUBSTITUTION;
    }
  }
  return corr.officiel;
}

export function nouvelleSaisieAutoriseeSurCompte(compte: ComptePlanRef): boolean {
  const corr = correspondanceCompteEcarte(compte);
  if (!corr) return compteDansArbreOfficiel(digits(compte.numero));
  return false;
}

/** Change : trésorerie de l’annexe, banques, caisses et monnaie électronique. */
export function compteAutoriseChangeSycebnl(numero: string): boolean {
  const n = digits(numero);
  if (!compteDansArbreOfficiel(n)) return false;
  return /^(52|53|55|57)/.test(n);
}

/** 676 et 776 : clôture des disponibilités, ou règlement d’un emprunt ou d’un prêt. */
export function compteResultatChangeFinancier(numero: string): boolean {
  return /^(676|776)/.test(digits(numero));
}

export const COMPTES_OFFICIELS_REMPLACEMENT: Array<{
  numero: string;
  libelle: string;
  classe: number;
  type_compte: string;
  sens_solde: string;
}> = [
  {
    numero: "188000",
    libelle: "Autres emprunts et dettes",
    classe: 1,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: "165000",
    libelle: "Fonds affectés à un projet spécifique",
    classe: 1,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: "409100",
    libelle: "Fournisseurs avances et acomptes versés",
    classe: 4,
    type_compte: "actif",
    sens_solde: "debiteur",
  },
  {
    numero: "412000",
    libelle: "Clients-usagers",
    classe: 4,
    type_compte: "actif",
    sens_solde: "debiteur",
  },
  {
    numero: "422000",
    libelle: "Personnel, rémunérations dues",
    classe: 4,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: "469200",
    libelle: "Bailleurs -Fonds d’administration à recevoir",
    classe: 4,
    type_compte: "actif",
    sens_solde: "debiteur",
  },
  {
    numero: "471000",
    libelle: "Débiteurs et créditeurs divers",
    classe: 4,
    type_compte: "passif",
    sens_solde: "crediteur",
  },
  {
    numero: "552000",
    libelle: "Monnaie électronique - téléphone portable",
    classe: 5,
    type_compte: "actif",
    sens_solde: "debiteur",
  },
  {
    numero: "571000",
    libelle: "Caisse en monnaie nationale",
    classe: 5,
    type_compte: "actif",
    sens_solde: "debiteur",
  },
  {
    numero: "571100",
    libelle: "Caisse en monnaie nationale",
    classe: 5,
    type_compte: "actif",
    sens_solde: "debiteur",
  },
  {
    numero: "638000",
    libelle: "Autres charges externes",
    classe: 6,
    type_compte: "charge",
    sens_solde: "debiteur",
  },
  {
    numero: "658000",
    libelle: "Charges diverses",
    classe: 6,
    type_compte: "charge",
    sens_solde: "debiteur",
  },
  {
    numero: "661000",
    libelle: "Rémunérations directes versées au personnel national",
    classe: 6,
    type_compte: "charge",
    sens_solde: "debiteur",
  },
  {
    numero: "521000",
    libelle: "Banques locales",
    classe: 5,
    type_compte: "actif",
    sens_solde: "debiteur",
  },
];
