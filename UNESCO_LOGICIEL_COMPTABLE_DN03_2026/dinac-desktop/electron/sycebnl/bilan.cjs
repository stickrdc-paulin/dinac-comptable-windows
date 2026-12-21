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

function deviseLigne(l, compte) {
  const raw = String((l && l.devise) || (compte && compte.devise) || "CDF")
    .trim()
    .toUpperCase();
  if (raw === "USD" || raw === "US$" || raw === "$") return "USD";
  return "CDF";
}

function computeSoldes(ecritures, comptes) {
  const byId = new Map(
    (comptes || []).map((c) => [
      c.id,
      { ...c, debit: 0, credit: 0, debit_cdf: 0, credit_cdf: 0, debit_usd: 0, credit_usd: 0 },
    ])
  );
  for (const e of ecritures || []) {
    for (const l of e.lignes || []) {
      const id = l.compte_id || l.compteId;
      const row = byId.get(id);
      if (!row) continue;
      const d = Number(l.debit || 0);
      const c = Number(l.credit || 0);
      row.debit = roundMoney(row.debit + d);
      row.credit = roundMoney(row.credit + c);
      if (deviseLigne(l, row) === "USD") {
        row.debit_usd = roundMoney(row.debit_usd + d);
        row.credit_usd = roundMoney(row.credit_usd + c);
      } else {
        row.debit_cdf = roundMoney(row.debit_cdf + d);
        row.credit_cdf = roundMoney(row.credit_cdf + c);
      }
    }
  }
  return [...byId.values()].map((c) => ({
    ...c,
    solde_brut: roundMoney(c.debit - c.credit),
    montant: soldeComptable(c, c.debit, c.credit),
    montant_cdf: soldeComptable(c, c.debit_cdf, c.credit_cdf),
    montant_usd: soldeComptable(c, c.debit_usd, c.credit_usd),
  }));
}

function lignePoste(c, montant, libelleSuffix, extras) {
  return {
    numero: c.numero,
    libelle: libelleSuffix ? `${c.libelle}${libelleSuffix}` : c.libelle,
    montant: roundMoney(montant),
    montantCdf: roundMoney(
      extras && extras.montantCdf != null ? extras.montantCdf : c.montant_cdf || 0
    ),
    montantUsd: roundMoney(
      extras && extras.montantUsd != null ? extras.montantUsd : c.montant_usd || 0
    ),
  };
}

function poste(code, libelle, lignes) {
  const detail = (lignes || [])
    .filter(
      (l) =>
        Math.abs(Number(l.montant || 0)) > 0.0001 ||
        Math.abs(Number(l.montantCdf || 0)) > 0.0001 ||
        Math.abs(Number(l.montantUsd || 0)) > 0.0001
    )
    .map((l) => ({
      numero: l.numero,
      libelle: l.libelle,
      montant: roundMoney(l.montant),
      montantCdf: roundMoney(l.montantCdf || 0),
      montantUsd: roundMoney(l.montantUsd || 0),
    }))
    .sort((a, b) => String(a.numero).localeCompare(String(b.numero)));
  return {
    code,
    libelle,
    montant: roundMoney(detail.reduce((s, l) => s + l.montant, 0)),
    montantCdf: roundMoney(detail.reduce((s, l) => s + Number(l.montantCdf || 0), 0)),
    montantUsd: roundMoney(detail.reduce((s, l) => s + Number(l.montantUsd || 0), 0)),
    lignes: detail,
  };
}

/**
 * Répartit un compte selon le signe du montant de présentation.
 * montant > 0 → côté naturel ; montant < 0 → reclassé (absolu) côté opposé.
 * CDF et USD restent séparés.
 */
function repartir(soldes, versPositif, versNegatif, suffixNegatif) {
  for (const c of soldes || []) {
    const m = Number(c.montant || 0);
    const mc = Number(c.montant_cdf || 0);
    const mu = Number(c.montant_usd || 0);
    if (Math.abs(m) < 0.0001 && Math.abs(mc) < 0.0001 && Math.abs(mu) < 0.0001) continue;
    if (m < 0 || (Math.abs(m) < 0.0001 && (mc < 0 || mu < 0))) {
      versNegatif.push(
        lignePoste(c, Math.abs(m) || Math.abs(mc) + Math.abs(mu), suffixNegatif || " (solde contraire)", {
          montantCdf: mc < 0 ? -mc : 0,
          montantUsd: mu < 0 ? -mu : 0,
        })
      );
      if (mc > 0 || mu > 0) {
        versPositif.push(
          lignePoste(c, Math.max(0, m), null, {
            montantCdf: Math.max(0, mc),
            montantUsd: Math.max(0, mu),
          })
        );
      }
      continue;
    }
    versPositif.push(lignePoste(c, m, null, { montantCdf: mc, montantUsd: mu }));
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
  const totalChargesCdf = roundMoney(charges.reduce((s, c) => s + soldeComptable(c, c.debit_cdf, c.credit_cdf), 0));
  const totalProduitsCdf = roundMoney(produits.reduce((s, c) => s + soldeComptable(c, c.debit_cdf, c.credit_cdf), 0));
  const totalChargesUsd = roundMoney(charges.reduce((s, c) => s + soldeComptable(c, c.debit_usd, c.credit_usd), 0));
  const totalProduitsUsd = roundMoney(produits.reduce((s, c) => s + soldeComptable(c, c.debit_usd, c.credit_usd), 0));
  const resultatCdf = roundMoney(totalProduitsCdf - totalChargesCdf);
  const resultatUsd = roundMoney(totalProduitsUsd - totalChargesUsd);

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
    const mc = Number(c.montant_cdf || 0);
    const mu = Number(c.montant_usd || 0);
    if (Math.abs(m) < 0.0001 && Math.abs(mc) < 0.0001 && Math.abs(mu) < 0.0001) continue;
    if (m < 0 || (Math.abs(m) < 0.0001 && (mc < 0 || mu < 0))) {
      decouverts.push(
        lignePoste(c, Math.abs(m) || Math.abs(mc) + Math.abs(mu), " — découvert bancaire", {
          montantCdf: mc < 0 ? -mc : 0,
          montantUsd: mu < 0 ? -mu : 0,
        })
      );
      if (mc > 0 || mu > 0) {
        tresorerie.push(
          lignePoste(c, Math.max(0, m), null, {
            montantCdf: Math.max(0, mc),
            montantUsd: Math.max(0, mu),
          })
        );
      }
      continue;
    }
    tresorerie.push(lignePoste(c, m, null, { montantCdf: mc, montantUsd: mu }));
  }

  repartir(
    soldes.filter((c) => Number(c.classe) === 1),
    fondsPos,
    fondsNeg,
    " (solde débiteur)"
  );
  // Fonds propres négatifs restent au passif (déficit de ressources)
  for (const l of fondsNeg) {
    fondsPos.push({
      ...l,
      montant: roundMoney(-l.montant),
      montantCdf: roundMoney(-Number(l.montantCdf || 0)),
      montantUsd: roundMoney(-Number(l.montantUsd || 0)),
    });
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
      montantCdf: roundMoney(resultatCdf),
      montantUsd: roundMoney(resultatUsd),
      lignes: [
        {
          numero: "RN",
          libelle: "Produits − charges (classes 6 et 7)",
          montant: roundMoney(resultat),
          montantCdf: roundMoney(resultatCdf),
          montantUsd: roundMoney(resultatUsd),
        },
      ],
    },
    poste("DT", "Dettes et ressources assimilées", dettes),
  ];

  const totalActif = roundMoney(actifPostes.reduce((s, p) => s + p.montant, 0));
  const totalPassif = roundMoney(passifPostes.reduce((s, p) => s + p.montant, 0));
  const totalActifCdf = roundMoney(actifPostes.reduce((s, p) => s + Number(p.montantCdf || 0), 0));
  const totalActifUsd = roundMoney(actifPostes.reduce((s, p) => s + Number(p.montantUsd || 0), 0));
  const totalPassifCdf = roundMoney(passifPostes.reduce((s, p) => s + Number(p.montantCdf || 0), 0));
  const totalPassifUsd = roundMoney(passifPostes.reduce((s, p) => s + Number(p.montantUsd || 0), 0));

  return {
    referentiel: "SYCEBNL",
    norme: "OHADA SYCEBNL (EBNL)",
    titre: "Bilan",
    sousTitre: "État de la situation financière — régime SMT / entité à but non lucratif",
    date: (meta && meta.date) || new Date().toISOString().slice(0, 10),
    libelleEntite: (meta && meta.libelleEntite) || "",
    exercice: (meta && meta.exercice) || "",
    exerciceN1: (meta && meta.exerciceN1) || "",
    comparatif: false,
    actif: {
      postes: actifPostes,
      total: totalActif,
      totalCdf: totalActifCdf,
      totalUsd: totalActifUsd,
      totalN1: null,
    },
    passif: {
      postes: passifPostes,
      total: totalPassif,
      totalCdf: totalPassifCdf,
      totalUsd: totalPassifUsd,
      totalN1: null,
    },
    resultat,
    resultatCdf,
    resultatUsd,
    totalCharges,
    totalProduits,
    totalChargesCdf,
    totalProduitsCdf,
    totalChargesUsd,
    totalProduitsUsd,
    resultatN1: null,
    equilibre: Math.abs(totalActif - totalPassif) < 0.02,
    ecart: roundMoney(totalActif - totalPassif),
  };
}

function mapPosteMontants(postes) {
  const byCode = new Map();
  for (const p of postes || []) {
    const lignes = new Map();
    for (const l of p.lignes || []) {
      lignes.set(String(l.numero), {
        montant: Number(l.montant || 0),
        montantCdf: Number(l.montantCdf || 0),
        montantUsd: Number(l.montantUsd || 0),
        libelle: l.libelle || "",
        devise: l.devise,
        biDevises: !!l.biDevises,
      });
    }
    byCode.set(p.code, {
      montant: Number(p.montant || 0),
      montantCdf: Number(p.montantCdf || 0),
      montantUsd: Number(p.montantUsd || 0),
      lignes,
    });
  }
  return byCode;
}

/**
 * Enrichit le bilan N avec colonnes N−1 natives USD / CDF.
 */
function appliquerComparatifN1(bilanN, bilanN1) {
  if (!bilanN) return bilanN;
  if (!bilanN1) {
    return { ...bilanN, comparatif: false };
  }
  const mergeCote = (coteN, coteN1) => {
    const mapN1 = mapPosteMontants(coteN1 && coteN1.postes);
    const postes = (coteN.postes || []).map((p) => {
      const prev = mapN1.get(p.code) || {
        montant: 0,
        montantCdf: 0,
        montantUsd: 0,
        lignes: new Map(),
      };
      const vus = new Set();
      const lignes = (p.lignes || []).map((l) => {
        vus.add(String(l.numero));
        const prevL = prev.lignes.get(String(l.numero)) || {
          montant: 0,
          montantCdf: 0,
          montantUsd: 0,
        };
        const mN1 = prevL.montant;
        return {
          ...l,
          montantN1: roundMoney(mN1),
          variation: roundMoney(Number(l.montant || 0) - mN1),
          montantCdfN1: roundMoney(prevL.montantCdf),
          montantUsdN1: roundMoney(prevL.montantUsd),
        };
      });
      for (const [numero, prevL] of prev.lignes.entries()) {
        if (vus.has(numero)) continue;
        lignes.push({
          numero,
          libelle: prevL.libelle || numero,
          montant: 0,
          devise: prevL.devise,
          biDevises: prevL.biDevises,
          montantCdf: 0,
          montantUsd: 0,
          montantN1: roundMoney(prevL.montant),
          variation: roundMoney(0 - prevL.montant),
          montantCdfN1: roundMoney(prevL.montantCdf),
          montantUsdN1: roundMoney(prevL.montantUsd),
        });
      }
      lignes.sort((a, b) => String(a.numero).localeCompare(String(b.numero)));
      return {
        ...p,
        montantN1: roundMoney(prev.montant),
        variation: roundMoney(Number(p.montant || 0) - prev.montant),
        montantCdfN1: roundMoney(prev.montantCdf),
        montantUsdN1: roundMoney(prev.montantUsd),
        lignes,
      };
    });
    const totalN1 = roundMoney((coteN1 && coteN1.total) || 0);
    return {
      postes,
      total: coteN.total,
      totalCdf: coteN.totalCdf || 0,
      totalUsd: coteN.totalUsd || 0,
      totalN1,
      totalCdfN1: roundMoney((coteN1 && coteN1.totalCdf) || 0),
      totalUsdN1: roundMoney((coteN1 && coteN1.totalUsd) || 0),
      variation: roundMoney(Number(coteN.total || 0) - totalN1),
    };
  };
  return {
    ...bilanN,
    comparatif: true,
    exerciceN1: bilanN1.exercice || bilanN.exerciceN1 || "",
    actif: mergeCote(bilanN.actif, bilanN1.actif),
    passif: mergeCote(bilanN.passif, bilanN1.passif),
    resultatN1: roundMoney(bilanN1.resultat || 0),
    variationResultat: roundMoney(
      Number(bilanN.resultat || 0) - Number(bilanN1.resultat || 0)
    ),
  };
}

function bilanToCsv(bilan) {
  const withN1 = !!(bilan && bilan.comparatif);
  const lines = [
    withN1
      ? "cote;poste;numero;libelle;montant_usd;montant_cdf;montant_usd_n1;montant_cdf_n1"
      : "cote;poste;numero;libelle;montant_usd;montant_cdf",
  ];
  const pushPoste = (cote, p) => {
    if (withN1) {
      lines.push(
        `${cote};${p.code};;${p.libelle};${p.montantUsd ?? 0};${p.montantCdf ?? 0};${p.montantUsdN1 ?? ""};${p.montantCdfN1 ?? ""}`
      );
      for (const l of p.lignes || []) {
        lines.push(
          `${cote};${p.code};${l.numero};${l.libelle};${l.montantUsd ?? 0};${l.montantCdf ?? 0};${l.montantUsdN1 ?? ""};${l.montantCdfN1 ?? ""}`
        );
      }
    } else {
      lines.push(`${cote};${p.code};;${p.libelle};${p.montantUsd ?? 0};${p.montantCdf ?? 0}`);
      for (const l of p.lignes || []) {
        lines.push(`${cote};${p.code};${l.numero};${l.libelle};${l.montantUsd ?? 0};${l.montantCdf ?? 0}`);
      }
    }
  };
  for (const p of bilan.actif.postes) pushPoste("ACTIF", p);
  if (withN1) {
    lines.push(
      `ACTIF;TOTAL;;Total actif;${bilan.actif.totalUsd ?? 0};${bilan.actif.totalCdf ?? 0};${bilan.actif.totalUsdN1 ?? ""};${bilan.actif.totalCdfN1 ?? ""}`
    );
  } else {
    lines.push(`ACTIF;TOTAL;;Total actif;${bilan.actif.totalUsd ?? 0};${bilan.actif.totalCdf ?? 0}`);
  }
  for (const p of bilan.passif.postes) pushPoste("PASSIF", p);
  if (withN1) {
    lines.push(
      `PASSIF;TOTAL;;Total passif;${bilan.passif.totalUsd ?? 0};${bilan.passif.totalCdf ?? 0};${bilan.passif.totalUsdN1 ?? ""};${bilan.passif.totalCdfN1 ?? ""}`
    );
  } else {
    lines.push(`PASSIF;TOTAL;;Total passif;${bilan.passif.totalUsd ?? 0};${bilan.passif.totalCdf ?? 0}`);
  }
  return lines.join("\n");
}

function buildAnnexesSycebnl(meta) {
  const m = meta || {};
  return {
    titre: "Annexes / notes OHADA SYCEBNL",
    norme: "OHADA SYCEBNL (EBNL)",
    items: [
      {
        code: "A1",
        libelle: "Référentiel",
        texte:
          "Comptes et états présentés selon le plan légal OHADA SYCEBNL (entité à but non lucratif / régime SMT ou projet).",
      },
      {
        code: "A2",
        libelle: "Méthode de présentation",
        texte:
          "Soldes de clôture par compte. Les soldes contraires sont reclassés (ex. découvert bancaire au passif ; avance fournisseur à l’actif).",
      },
      {
        code: "A3",
        libelle: "Axes analytiques",
        texte: m.axesResume || "Axes projet / fonds / bailleur disponibles à la saisie.",
      },
      {
        code: "A4",
        libelle: "Pièces justificatives",
        texte:
          m.pjResume ||
          "Les écritures de trésorerie / dépense exigent une pièce, un fichier joint, ou un motif d’absence.",
      },
      {
        code: "A5",
        libelle: "Comparatif N−1",
        texte: m.comparatif
          ? `Colonnes N et N−1 affichées (exercice N−1 : ${m.exerciceN1 || "—"}).`
          : "Comparatif N−1 non disponible (un seul exercice ouvert ou pas d’historique).",
      },
      {
        code: "A6",
        libelle: "Usage du document",
        texte:
          "État généré pour consultation, dépôt ou contrôle. Ne constitue pas à lui seul une certification externe.",
      },
    ],
  };
}

module.exports = {
  computeBilanSycebnl,
  appliquerComparatifN1,
  bilanToCsv,
  buildAnnexesSycebnl,
  roundMoney,
};
