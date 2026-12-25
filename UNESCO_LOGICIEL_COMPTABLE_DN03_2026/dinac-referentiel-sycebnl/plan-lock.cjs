/**
 * Verrou du plan SYCEBNL pour le client Windows.
 * Même règle que src/lib/sycebnl-plan-lock.ts.
 */
const fs = require("node:fs");
const path = require("node:path");

const planOfficiel = JSON.parse(
  fs.readFileSync(path.join(__dirname, "plan-officiel.json"), "utf8")
);
const COMPTES_OFFICIELS = planOfficiel.comptes || [];
const PAR_NUMERO = new Map(COMPTES_OFFICIELS.map((c) => [c.numero, c]));
const NUMEROS_OFFICIELS = COMPTES_OFFICIELS.map((c) => c.numero).sort(
  (a, b) => b.length - a.length
);

const MESSAGE_COMPTE_HORS_ARBRE =
  "Compte hors arbre officiel SYCEBNL. Le numéro doit figurer dans l’annexe de l’Acte uniforme, ou prolonger un compte de cette liste.";

const COMPTE_CAISSE_OFFICIEL = "571000";
const COMPTE_CAISSE_SUBSTITUTION = "571100";
const COMPTE_MOBILE_OFFICIEL = "552000";

function digits(numero) {
  return String(numero || "").replace(/\D/g, "");
}

function normaliserLibelle(libelle) {
  return String(libelle || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

function compteOfficielParent(numero) {
  const n = digits(numero);
  if (!n) return null;
  const exact = PAR_NUMERO.get(n);
  if (exact) return exact;
  for (const code of NUMEROS_OFFICIELS) {
    if (code.length >= 3 && n.startsWith(code) && n.length > code.length) {
      return PAR_NUMERO.get(code) || null;
    }
  }
  return null;
}

function compteDansArbreOfficiel(numero) {
  return compteOfficielParent(numero) != null;
}

function validerCompteArbreOfficiel(input) {
  const numero = digits(input.numero);
  if (!numero) return { ok: false, erreur: MESSAGE_COMPTE_HORS_ARBRE };
  const parent = compteOfficielParent(numero);
  if (!parent) return { ok: false, erreur: MESSAGE_COMPTE_HORS_ARBRE };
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

const ECARTS_SENS = [
  { numero: "161000", test: (l) => /emprunt|pret/.test(l), officiel: "188000" },
  { numero: "408000", test: (l) => /bailleur|ressource/.test(l), officiel: "469200" },
  { numero: "411000", test: (l) => /client|usager/.test(l), officiel: "412000" },
  { numero: "421000", test: (l) => /remuneration/.test(l), officiel: "422000" },
  { numero: "467000", officiel: "471000" },
  { numero: "467100", officiel: "409100" },
  {
    numero: "531000",
    test: (l) => /caisse/.test(l) || l.length === 0,
    officiel: COMPTE_CAISSE_OFFICIEL,
  },
  {
    numero: "571000",
    test: (l) => /mobile|money|electronique/.test(l),
    officiel: COMPTE_MOBILE_OFFICIEL,
  },
  { numero: "611000", officiel: "638000" },
  {
    numero: "641000",
    test: (l) => /remuneration|personnel|salaire/.test(l) || l.length === 0,
    officiel: "661000",
  },
  {
    numero: "651000",
    test: (l) => /autre|emploi|charge/.test(l) || l.length === 0,
    officiel: "658000",
  },
  { numero: "478100", officiel: "478600" },
  { numero: "478200", officiel: "479700" },
  {
    numero: "701000",
    test: (l) => /subvention|legacy|migrer/.test(l) || l.length === 0,
    officiel: "462000",
  },
  {
    numero: "751000",
    test: (l) => /autre|ressource|legacy|preferer/.test(l) || l.length === 0,
    officiel: "707000",
  },
  { numero: "166000", officiel: "188000" },
  { numero: "16500", officiel: "165000" },
  { numero: "528800", officiel: "521000" },
  { numero: "528801", officiel: "521000" },
  { numero: "528802", officiel: "521000" },
];

function correspondanceCompteEcarte(compte) {
  const numero = digits(compte && compte.numero);
  if (!numero) return null;
  const libelle = normaliserLibelle(compte && compte.libelle);
  for (const ecart of ECARTS_SENS) {
    if (ecart.numero !== numero) continue;
    if (ecart.test && !ecart.test(libelle)) continue;
    return { ancien: numero, officiel: ecart.officiel };
  }
  if (!compteDansArbreOfficiel(numero)) {
    return { ancien: numero, officiel: "" };
  }
  return null;
}

function numeroPourNouvelleSaisie(compte, comptesLivre) {
  const numero = digits(compte && compte.numero);
  const corr = correspondanceCompteEcarte(compte);
  if (!corr || !corr.officiel) return numero;
  if (corr.ancien === "531000") {
    const cible571 = (comptesLivre || []).find((c) => digits(c.numero) === "571000");
    if (
      cible571 &&
      /mobile|money|electronique/.test(normaliserLibelle(cible571.libelle))
    ) {
      const deja5710000 = (comptesLivre || []).find(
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

const COMPTES_OFFICIELS_REMPLACEMENT = [
  { numero: "188000", libelle: "Autres emprunts et dettes", classe: 1, type_compte: "passif", sens_solde: "crediteur" },
  { numero: "165000", libelle: "Fonds affectés à un projet spécifique", classe: 1, type_compte: "passif", sens_solde: "crediteur" },
  { numero: "409100", libelle: "Fournisseurs avances et acomptes versés", classe: 4, type_compte: "actif", sens_solde: "debiteur" },
  { numero: "412000", libelle: "Clients-usagers", classe: 4, type_compte: "actif", sens_solde: "debiteur" },
  { numero: "422000", libelle: "Personnel, rémunérations dues", classe: 4, type_compte: "passif", sens_solde: "crediteur" },
  { numero: "469200", libelle: "Bailleurs -Fonds d’administration à recevoir", classe: 4, type_compte: "actif", sens_solde: "debiteur" },
  { numero: "471000", libelle: "Débiteurs et créditeurs divers", classe: 4, type_compte: "passif", sens_solde: "crediteur" },
  { numero: "478600", libelle: "Différences d’évaluation sur instruments de trésorerie", classe: 4, type_compte: "actif", sens_solde: "debiteur" },
  { numero: "479700", libelle: "Différences d’évaluation sur instruments de trésorerie", classe: 4, type_compte: "passif", sens_solde: "crediteur" },
  { numero: "552000", libelle: "Monnaie électronique - téléphone portable", classe: 5, type_compte: "actif", sens_solde: "debiteur" },
  { numero: "571000", libelle: "Caisse en monnaie nationale", classe: 5, type_compte: "actif", sens_solde: "debiteur" },
  { numero: "571100", libelle: "Caisse en monnaie nationale", classe: 5, type_compte: "actif", sens_solde: "debiteur" },
  { numero: "638000", libelle: "Autres charges externes", classe: 6, type_compte: "charge", sens_solde: "debiteur" },
  { numero: "658000", libelle: "Charges diverses", classe: 6, type_compte: "charge", sens_solde: "debiteur" },
  { numero: "661000", libelle: "Rémunérations directes versées au personnel national", classe: 6, type_compte: "charge", sens_solde: "debiteur" },
  { numero: "462000", libelle: "Bailleurs - projet de développement, Fonds d’administration", classe: 4, type_compte: "passif", sens_solde: "crediteur" },
  { numero: "707000", libelle: "Produits accessoires", classe: 7, type_compte: "produit", sens_solde: "crediteur" },
  { numero: "521000", libelle: "Banques locales", classe: 5, type_compte: "actif", sens_solde: "debiteur" },
];

function assurerRemplacementsLocaux(comptes, randomUUID) {
  const liste = Array.isArray(comptes) ? [...comptes] : [];
  const aOuvrir = new Set();
  for (const c of liste) {
    const corr = correspondanceCompteEcarte(c);
    if (!corr) continue;
    const cible = numeroPourNouvelleSaisie(c, liste);
    if (cible) aOuvrir.add(cible);
  }
  const now = new Date().toISOString();
  for (const cible of aOuvrir) {
    if (liste.some((c) => digits(c.numero) === cible)) continue;
    const meta = COMPTES_OFFICIELS_REMPLACEMENT.find((c) => c.numero === cible);
    if (!meta) continue;
    liste.push({
      id: randomUUID(),
      numero: meta.numero,
      libelle: meta.libelle,
      classe: meta.classe,
      type_compte: meta.type_compte,
      sens_solde: meta.sens_solde,
      devise: meta.classe === 5 ? null : "CDF",
      actif: true,
      referentiel: "SYCEBNL",
      autorise_saisie: true,
      compte_systeme: true,
      cree_le: now,
      modifie_le: now,
    });
  }
  return liste;
}

function remapperLignesNouvelleSaisie(lignes, comptes) {
  return (lignes || []).map((l) => {
    const id = l.compteId || l.compte_id;
    const compte = (comptes || []).find((c) => String(c.id) === String(id));
    if (!compte) return l;
    const cible = numeroPourNouvelleSaisie(compte, comptes);
    if (cible === digits(compte.numero)) {
      if (!compteDansArbreOfficiel(compte.numero) && correspondanceCompteEcarte(compte)) {
        throw new Error("COMPTE_HORS_ARBRE");
      }
      if (!compteDansArbreOfficiel(compte.numero)) {
        throw new Error("COMPTE_HORS_ARBRE");
      }
      return l;
    }
    const officiel = (comptes || []).find((c) => digits(c.numero) === cible);
    if (!officiel) throw new Error("COMPTE_OFFICIEL_MANQUANT");
    return { ...l, compteId: officiel.id, compte_id: officiel.id };
  });
}

module.exports = {
  MESSAGE_COMPTE_HORS_ARBRE,
  validerCompteArbreOfficiel,
  compteDansArbreOfficiel,
  correspondanceCompteEcarte,
  numeroPourNouvelleSaisie,
  assurerRemplacementsLocaux,
  remapperLignesNouvelleSaisie,
};
