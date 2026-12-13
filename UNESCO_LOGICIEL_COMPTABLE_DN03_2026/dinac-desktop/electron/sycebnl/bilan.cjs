"use strict";

/**
 * Bilan professionnel OHADA SYCEBNL (EBNL) — régime SMT / projet.
 * Postes lisibles actif / passif + totaux + résultat de l'exercice.
 * Soldes contraires : reclassés (ex. découvert bancaire → passif).
 */

function roundMoney(n) {
  return Math.round(Number(n || 0) * 100) / 100;
}

function soldeComptable(compte, debit, credit) {
  const d = Number(debit || 0);
  const c = Number(credit || 0);
  const brut = d - c;
  // Affichage bilan : actif = solde débiteur ; passif = solde créditeur
  if (compte.type_compte === "actif" || Number(compte.classe) === 5) {
    return roundMoney(brut);
  }
  if (compte.type_compte === "passif" || Number(compte.classe) === 1) {
    return roundMoney(-brut);
  }
  if (compte.type_compte === "charge") return roundMoney(brut);
  if (compte.type_compte === "produit") return roundMoney(-brut);
  return roundMoney(brut);
}

function computeSoldes(ecritures, comptes) {
  const byId = new Map((comptes || []).map((c) => [c.id, { ...c, debit: 0, credit: 0 }]));
  for (const e of ecritures || []) {
    for (const l of e.lignes || []) {
      const id = l.compte_id || l.compteId;
      const row = byId.get(id);
      if (!row) continue;
      row.debit = roundMoney(row.debit + Number(l.debit || 0));
      row.credit = roundMoney(row.credit + Number(l.credit || 0));
    }
  }
  return [...byId.values()].map((c) => ({
    ...c,
    solde_brut: roundMoney(c.debit - c.credit),
    montant: soldeComptable(c, c.debit, c.credit),
  }));
}

function lignePoste(c, montant, libelleSuffix) {
  return {
    numero: c.numero,
    libelle: libelleSuffix ? `${c.libelle}${libelleSuffix}` : c.libelle,
    montant: roundMoney(montant),
  };
}

function poste(code, libelle, lignes) {
  const detail = (lignes || [])
    .filter((l) => Math.abs(Number(l.montant || 0)) > 0.0001)
    .map((l) => ({
      numero: l.numero,
      libelle: l.libelle,
      montant: roundMoney(l.montant),
    }))
    .sort((a, b) => String(a.numero).localeCompare(String(b.numero)));
  return {
    code,
    libelle,
    montant: roundMoney(detail.reduce((s, l) => s + l.montant, 0)),
    lignes: detail,
  };
}

/**
 * Répartit un compte selon le signe du montant de présentation.
 * montant > 0 → côté naturel ; montant < 0 → reclassé (absolu) côté opposé.
 */
function repartir(soldes, versPositif, versNegatif, suffixNegatif) {
  for (const c of soldes || []) {
    const m = Number(c.montant || 0);
    if (Math.abs(m) < 0.0001) continue;
    if (m > 0) versPositif.push(lignePoste(c, m));
    else versNegatif.push(lignePoste(c, -m, suffixNegatif || " (solde contraire)"));
  }
}

/**
 * @param {Array} ecritures
 * @param {Array} comptes
 * @param {{ date?: string, libelleEntite?: string, exercice?: string }} meta
 */
function computeBilanSycebnl(ecritures, comptes, meta) {
  const soldes = computeSoldes(ecritures, comptes);
  const charges = soldes.filter((c) => c.type_compte === "charge" || Number(c.classe) === 6);
  const produits = soldes.filter((c) => c.type_compte === "produit" || Number(c.classe) === 7);
  const totalCharges = roundMoney(charges.reduce((s, c) => s + soldeComptable(c, c.debit, c.credit), 0));
  const totalProduits = roundMoney(produits.reduce((s, c) => s + soldeComptable(c, c.debit, c.credit), 0));
  const resultat = roundMoney(totalProduits - totalCharges);

  const immoPos = [];
  const immoNeg = [];
  const stocksPos = [];
  const stocksNeg = [];
  const creances = [];
  const tresorerie = [];
  const fondsPos = [];
  const fondsNeg = [];
  const dettes = [];
  const decouverts = [];

  repartir(
    soldes.filter((c) => Number(c.classe) === 2),
    immoPos,
    immoNeg,
    " (solde créditeur)"
  );
  repartir(
    soldes.filter((c) => Number(c.classe) === 3),
    stocksPos,
    stocksNeg,
    " (solde créditeur)"
  );

  const class4Actif = soldes.filter(
    (c) =>
      Number(c.classe) === 4 &&
      (c.type_compte === "actif" || c.sens_solde === "debiteur")
  );
  const class4Passif = soldes.filter(
    (c) =>
      Number(c.classe) === 4 &&
      (c.type_compte === "passif" || c.sens_solde === "crediteur")
  );
  repartir(class4Actif, creances, dettes, " (solde créditeur)");
  repartir(class4Passif, dettes, creances, " (solde débiteur)");

  for (const c of soldes.filter((c) => Number(c.classe) === 5)) {
    const m = Number(c.montant || 0);
    if (Math.abs(m) < 0.0001) continue;
    if (m > 0) tresorerie.push(lignePoste(c, m));
    else decouverts.push(lignePoste(c, -m, " — découvert bancaire"));
  }

  repartir(
    soldes.filter((c) => Number(c.classe) === 1),
    fondsPos,
    fondsNeg,
    " (solde débiteur)"
  );
  // Fonds propres négatifs restent au passif (déficit de ressources)
  for (const l of fondsNeg) {
    fondsPos.push({ ...l, montant: roundMoney(-l.montant) });
  }

  // Soldes contraires d'immo/stocks → assimilés aux dettes
  for (const l of immoNeg) dettes.push(l);
  for (const l of stocksNeg) dettes.push(l);
  for (const l of decouverts) dettes.push(l);

  const actifPostes = [
    poste("AI", "Actif immobilisé", immoPos),
    poste("AC-ST", "Stocks et en-cours", stocksPos),
    poste("AC-CR", "Créances et emplois assimilés", creances),
    poste("AC-TR", "Trésorerie (disponibilités)", tresorerie),
  ];
  const passifPostes = [
    poste("CP", "Fonds propres / ressources stables", fondsPos),
    {
      code: "RN",
      libelle:
        resultat >= 0
          ? "Résultat net de l'exercice (excédent)"
          : "Résultat net de l'exercice (déficit)",
      montant: roundMoney(resultat),
      lignes: [
        {
          numero: "RN",
          libelle: "Produits − charges (classes 6 et 7)",
          montant: roundMoney(resultat),
        },
      ],
    },
    poste("DT", "Dettes et ressources assimilées", dettes),
  ];

  const totalActif = roundMoney(actifPostes.reduce((s, p) => s + p.montant, 0));
  const totalPassif = roundMoney(passifPostes.reduce((s, p) => s + p.montant, 0));

  return {
    referentiel: "SYCEBNL",
    norme: "OHADA SYCEBNL (EBNL)",
    titre: "Bilan",
    sousTitre: "État de la situation financière — régime SMT / entité à but non lucratif",
    date: (meta && meta.date) || new Date().toISOString().slice(0, 10),
    libelleEntite: (meta && meta.libelleEntite) || "",
    exercice: (meta && meta.exercice) || "",
    actif: {
      postes: actifPostes,
      total: totalActif,
    },
    passif: {
      postes: passifPostes,
      total: totalPassif,
    },
    resultat,
    equilibre: Math.abs(totalActif - totalPassif) < 0.02,
    ecart: roundMoney(totalActif - totalPassif),
  };
}

function bilanToCsv(bilan) {
  const lines = ["cote;poste;numero;libelle;montant"];
  for (const p of bilan.actif.postes) {
    lines.push(`ACTIF;${p.code};;${p.libelle};${p.montant}`);
    for (const l of p.lignes) {
      lines.push(`ACTIF;${p.code};${l.numero};${l.libelle};${l.montant}`);
    }
  }
  lines.push(`ACTIF;TOTAL;;Total actif;${bilan.actif.total}`);
  for (const p of bilan.passif.postes) {
    lines.push(`PASSIF;${p.code};;${p.libelle};${p.montant}`);
    for (const l of p.lignes) {
      lines.push(`PASSIF;${p.code};${l.numero};${l.libelle};${l.montant}`);
    }
  }
  lines.push(`PASSIF;TOTAL;;Total passif;${bilan.passif.total}`);
  return lines.join("\n");
}

module.exports = { computeBilanSycebnl, bilanToCsv, roundMoney };
