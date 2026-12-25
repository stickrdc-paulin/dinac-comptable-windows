/**
 * Bilan professionnel OHADA SYCEBNL (EBNL) — ESM (web / Android). Miroir des sources web.
 * Stick : colonnes CDF|USD = soldes natifs pour TOUS les comptes (pas seulement
 * trésorerie ; pas de contrevaleur fictive pour remplir l’autre colonne).
 * Totaux Actif=Passif en devise principale (CDF / contrevaleur d’équilibre
 * uniquement pour l’identité comptable — champ `montant`).
 */

function roundMoney(n) {
  return Math.round(Number(n || 0) * 100) / 100;
}

function csvMontant(n) {
  if (n == null || n === "") return "";
  const v = roundMoney(Number(n));
  return (Number.isFinite(v) ? v : 0).toFixed(2).replace(".", ",");
}

function soldeComptable(compte, debit, credit) {
  const d = Number(debit || 0);
  const c = Number(credit || 0);
  const brut = d - c;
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

function tauxLigne(l) {
  const t = Number(l && l.taux_cdf != null ? l.taux_cdf : 1);
  return t > 0 ? t : 1;
}

/** Compte trésorerie (classe 5). Tous les comptes saisissables portent CDF + USD. */
function isCompteTresoMultiDevise(c) {
  if (c && c.autorise_saisie === false) return false;
  if (Number(c.classe) === 5) return true;
  const n = String((c && c.numero) || "");
  return /^(52|53|54|55|57|58)/.test(n);
}

function normalizeDeviseCode(v, fallback = "CDF") {
  const s = String(v == null ? "" : v)
    .trim()
    .toUpperCase();
  if (s === "USD" || s === "US$" || s === "$") return "USD";
  if (s === "CDF" || s === "FC" || s === "CDF.") return "CDF";
  return fallback;
}

function deviseLigneEffective(l, compte) {
  if (l && l.devise != null && String(l.devise).trim() !== "") {
    return normalizeDeviseCode(l.devise);
  }
  if (compte && compte.devise != null && String(compte.devise).trim() !== "") {
    return normalizeDeviseCode(compte.devise);
  }
  return "CDF";
}

/**
 * Agrège soldes natifs par devise de ligne + contrevaleur CDF (identité Actif=Passif).
 * Ne remplit jamais une colonne devise par conversion automatique.
 */
function computeSoldes(ecritures, comptes) {
  const byId = new Map(
    (comptes || []).map((c) => [
      c.id,
      {
        ...c,
        debit: 0,
        credit: 0,
        debit_nat: 0,
        credit_nat: 0,
        debit_cdf: 0,
        credit_cdf: 0,
        debit_usd: 0,
        credit_usd: 0,
      },
    ])
  );
  const orphelins = [];
  for (const e of ecritures || []) {
    for (const l of e.lignes || []) {
      const id = l.compte_id || l.compteId;
      const row = byId.get(id);
      const taux = tauxLigne(l);
      const d = Number(l.debit || 0);
      const c = Number(l.credit || 0);
      if (!row) {
        orphelins.push({
          compte_id: id,
          debit_cdf: roundMoney(d * taux),
          credit_cdf: roundMoney(c * taux),
        });
        continue;
      }
      const devise = deviseLigneEffective(l, row);
      row.debit_nat = roundMoney(row.debit_nat + d);
      row.credit_nat = roundMoney(row.credit_nat + c);
      row.debit = roundMoney(row.debit + d * taux);
      row.credit = roundMoney(row.credit + c * taux);
      if (devise === "USD") {
        row.debit_usd = roundMoney(row.debit_usd + d);
        row.credit_usd = roundMoney(row.credit_usd + c);
      } else {
        row.debit_cdf = roundMoney(row.debit_cdf + d);
        row.credit_cdf = roundMoney(row.credit_cdf + c);
      }
    }
  }
  const soldes = [...byId.values()].map((c) => {
    const multi = isCompteTresoMultiDevise(c);
    const montantCv = soldeComptable(c, c.debit, c.credit);
    const montantCdf = soldeComptable(c, c.debit_cdf, c.credit_cdf);
    const montantUsd = soldeComptable(c, c.debit_usd, c.credit_usd);
    return {
      ...c,
      treso_multi: multi,
      solde_brut: roundMoney(c.debit - c.credit),
      // Identité Actif=Passif (devise principale / contrevaleur d’équilibre).
      montant: montantCv,
      montant_cdf: montantCdf,
      montant_usd: montantUsd,
    };
  });
  return { soldes, orphelins };
}

function lignePoste(c, montant, libelleSuffix, extras) {
  const multi = !!(c && c.treso_multi);
  const deviseCompte =
    c.devise == null || String(c.devise).trim() === ""
      ? multi
        ? "MULTI"
        : "CDF"
      : normalizeDeviseCode(c.devise);
  const base = libelleSuffix ? `${c.libelle}${libelleSuffix}` : c.libelle;
  // Un numéro porte CDF et USD : ne pas coller la devise stockée au libellé.
  const libelle = base;
  const out = {
    numero: c.numero,
    libelle,
    montant: roundMoney(montant),
    devise: multi ? "MULTI" : deviseCompte,
  };
  if (extras && typeof extras === "object") {
    Object.assign(out, extras);
  }
  // Toujours exposer les natifs (alignement Balance) — jamais null → « 0,00 USD » trompeur.
  out.biDevises = true;
  out.montantCdf = roundMoney(
    extras && extras.montantCdf != null ? extras.montantCdf : c.montant_cdf || 0
  );
  out.montantUsd = roundMoney(
    extras && extras.montantUsd != null ? extras.montantUsd : c.montant_usd || 0
  );
  return out;
}

function poste(code, libelle, lignes) {
  // Inclure les comptes à zéro (plan ouvert) — le total ignore les montants nuls.
  const detail = (lignes || [])
    .map((l) => ({
      numero: l.numero,
      libelle: l.libelle,
      montant: roundMoney(l.montant),
      devise: l.devise,
      biDevises: !!l.biDevises,
      montantCdf:
        l.montantCdf != null ? roundMoney(l.montantCdf) : undefined,
      montantUsd:
        l.montantUsd != null ? roundMoney(l.montantUsd) : undefined,
    }))
    .sort((a, b) => String(a.numero).localeCompare(String(b.numero)));
  return {
    code,
    libelle,
    // `montant` = contrevaleur CDF (identité Actif=Passif).
    montant: roundMoney(
      detail
        .filter((l) => Math.abs(Number(l.montant || 0)) > 0.0001)
        .reduce((s, l) => s + l.montant, 0)
    ),
    // Affichage colonnes = natifs (somme des lignes).
    montantCdf: roundMoney(
      detail
        .filter((l) => Math.abs(Number(l.montantCdf || 0)) > 0.0001)
        .reduce((s, l) => s + Number(l.montantCdf || 0), 0)
    ),
    montantUsd: roundMoney(
      detail
        .filter((l) => Math.abs(Number(l.montantUsd || 0)) > 0.0001)
        .reduce((s, l) => s + Number(l.montantUsd || 0), 0)
    ),
    lignes: detail,
  };
}

function repartir(soldes, versPositif, versNegatif, suffixNegatif) {
  for (const c of soldes || []) {
    const m = Number(c.montant || 0);
    const mc = Number(c.montant_cdf || 0);
    const mu = Number(c.montant_usd || 0);
    // Solde 0 / sans mouvement : côté naturel (actif / passif), pas d’exclusion.
    if (Math.abs(m) < 0.0001 && Math.abs(mc) < 0.0001 && Math.abs(mu) < 0.0001) {
      versPositif.push(
        lignePoste(c, 0, null, { montantCdf: 0, montantUsd: 0 })
      );
      continue;
    }
    // Découvert / solde CV négatif → reclassement passif ; natifs abs(négatifs).
    if (m < 0 || (Math.abs(m) < 0.0001 && (mc < 0 || mu < 0))) {
      versNegatif.push(
        lignePoste(
          c,
          Math.abs(m) || Math.abs(mc) + Math.abs(mu),
          suffixNegatif || " (solde contraire)",
          {
            montantCdf: mc < 0 ? -mc : 0,
            montantUsd: mu < 0 ? -mu : 0,
          }
        )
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
    versPositif.push(
      lignePoste(c, m, null, { montantCdf: mc, montantUsd: mu })
    );
  }
}

export function computeBilanSycebnl(ecritures, comptes, meta) {
  const { soldes, orphelins } = computeSoldes(ecritures, comptes);
  const charges = soldes.filter(
    (c) => c.type_compte === "charge" || Number(c.classe) === 6
  );
  const produits = soldes.filter(
    (c) => c.type_compte === "produit" || Number(c.classe) === 7
  );
  const totalCharges = roundMoney(
    charges.reduce((s, c) => s + soldeComptable(c, c.debit, c.credit), 0)
  );
  const totalProduits = roundMoney(
    produits.reduce((s, c) => s + soldeComptable(c, c.debit, c.credit), 0)
  );
  const resultat = roundMoney(totalProduits - totalCharges);
  const totalChargesCdf = roundMoney(
    charges.reduce((s, c) => s + soldeComptable(c, c.debit_cdf, c.credit_cdf), 0)
  );
  const totalProduitsCdf = roundMoney(
    produits.reduce((s, c) => s + soldeComptable(c, c.debit_cdf, c.credit_cdf), 0)
  );
  const totalChargesUsd = roundMoney(
    charges.reduce((s, c) => s + soldeComptable(c, c.debit_usd, c.credit_usd), 0)
  );
  const totalProduitsUsd = roundMoney(
    produits.reduce((s, c) => s + soldeComptable(c, c.debit_usd, c.credit_usd), 0)
  );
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

  const class4 = soldes.filter((c) => Number(c.classe) === 4);
  const class4Actif = [];
  const class4Passif = [];
  for (const c of class4) {
    const estActif =
      c.type_compte === "actif" || c.sens_solde === "debiteur";
    const estPassif =
      c.type_compte === "passif" || c.sens_solde === "crediteur";
    if (estActif && !estPassif) class4Actif.push(c);
    else if (estPassif && !estActif) class4Passif.push(c);
    else if (estActif && estPassif) {
      if (Number(c.solde_brut || 0) >= 0) class4Actif.push(c);
      else class4Passif.push(c);
    } else {
      if (Number(c.solde_brut || 0) >= 0) class4Actif.push(c);
      else class4Passif.push(c);
    }
  }
  repartir(class4Actif, creances, dettes, " (solde créditeur)");
  repartir(class4Passif, dettes, creances, " (solde débiteur)");

  // Une seule trésorerie : lignes bi-devises natives (pas AC-TR-CDF / AC-TR-USD séparés).
  for (const c of soldes.filter((c) => Number(c.classe) === 5)) {
    const m = Number(c.montant || 0);
    const mc = Number(c.montant_cdf || 0);
    const mu = Number(c.montant_usd || 0);
    if (Math.abs(m) < 0.0001 && Math.abs(mc) < 0.0001 && Math.abs(mu) < 0.0001) {
      tresorerie.push(
        lignePoste(c, 0, null, { montantCdf: 0, montantUsd: 0 })
      );
      continue;
    }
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
    tresorerie.push(
      lignePoste(c, m, null, { montantCdf: mc, montantUsd: mu })
    );
  }

  repartir(
    soldes.filter((c) => Number(c.classe) === 1),
    fondsPos,
    fondsNeg,
    " (solde débiteur)"
  );
  for (const l of fondsNeg) {
    fondsPos.push({ ...l, montant: roundMoney(-l.montant) });
  }

  for (const l of immoNeg) dettes.push(l);
  for (const l of stocksNeg) dettes.push(l);
  for (const l of decouverts) dettes.push(l);

  const actifPostes = [
    poste("AI", "Actif immobilisé", immoPos),
    poste("AC-ST", "Stocks et en-cours", stocksPos),
    poste("AC-CR", "Créances et emplois assimilés", creances),
    poste("AC-TR", "Trésorerie (USD | CDF natifs)", tresorerie),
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
          biDevises: true,
          montantCdf: roundMoney(resultatCdf),
          montantUsd: roundMoney(resultatUsd),
        },
      ],
    },
    poste("DT", "Dettes et ressources assimilées", dettes),
  ];

  const totalActif = roundMoney(
    actifPostes.reduce((s, p) => s + p.montant, 0)
  );
  const totalPassif = roundMoney(
    passifPostes.reduce((s, p) => s + p.montant, 0)
  );
  const totalActifUsd = roundMoney(
    actifPostes.reduce((s, p) => s + Number(p.montantUsd || 0), 0)
  );
  const totalPassifUsd = roundMoney(
    passifPostes.reduce((s, p) => s + Number(p.montantUsd || 0), 0)
  );
  const totalActifCdf = roundMoney(
    actifPostes.reduce((s, p) => s + Number(p.montantCdf || 0), 0)
  );
  const totalPassifCdf = roundMoney(
    passifPostes.reduce((s, p) => s + Number(p.montantCdf || 0), 0)
  );

  const ecartOrphelins = roundMoney(
    (orphelins || []).reduce(
      (s, o) => s + Number(o.debit_cdf || 0) - Number(o.credit_cdf || 0),
      0
    )
  );
  const equilibreCv = Math.abs(totalActif - totalPassif) < 0.005;
  const equilibreCdf = Math.abs(totalActifCdf - totalPassifCdf) < 0.005;
  const equilibreUsd = Math.abs(totalActifUsd - totalPassifUsd) < 0.005;
  // Identité officielle : unité monétaire légale. Les colonnes natives
  // CDF et USD restent affichées ; après une conversion, elles peuvent
  // ne plus égaler Actif et Passif séparément.
  const equilibreBase = equilibreCv;
  const equilibre =
    equilibreBase &&
    Math.abs(ecartOrphelins) < 0.005 &&
    !(orphelins || []).length;

  const tresoCdfNat = roundMoney(
    tresorerie.reduce((s, l) => s + Number(l.montantCdf || 0), 0)
  );
  const tresoUsdNat = roundMoney(
    tresorerie.reduce((s, l) => s + Number(l.montantUsd || 0), 0)
  );

  return {
    referentiel: "SYCEBNL",
    norme: "OHADA SYCEBNL (EBNL)",
    titre: "Bilan",
    sousTitre:
      "Situation financière — Actif = Passif en unité monétaire légale. Quantités natives CDF et USD conservées.",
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
    resultatN1: null,
    equilibre,
    equilibreCv,
    equilibreCdf,
    equilibreUsd,
    ecart: roundMoney(totalActif - totalPassif),
    ecartCdf: roundMoney(totalActifCdf - totalPassifCdf),
    ecartUsd: roundMoney(totalActifUsd - totalPassifUsd),
    comptesOrphelins: (orphelins || []).length,
    ecartComptesOrphelins: ecartOrphelins,
    multiDevises: true,
    devisePrincipale: "CDF",
    parDevise: {
      CDF: {
        devise: "CDF",
        tresorerie: tresoCdfNat,
        totalSoldes: totalActif,
      },
      USD: {
        devise: "USD",
        tresorerie: tresoUsdNat,
        totalSoldes: totalActifUsd,
      },
    },
    tresorerie: {
      CDF: tresoCdfNat,
      USD: tresoUsdNat,
      lignes: tresorerie,
    },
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

export function appliquerComparatifN1(bilanN, bilanN1) {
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

/**
 * Bilan légal en francs : devise d’origine (USD puis CDF) puis contrevaleur.
 * N’invente aucun compte. Les colonnes natives restent celles du bilan observable.
 */
export function bilanToCsvLegal(bilan) {
  const lines = [
    "cote;poste;numero;libelle;montant_usd_origine;montant_cdf_origine;contrevaleur_cdf",
  ];
  const pushPoste = (cote, p) => {
    lines.push(
      `${cote};${p.code};;${p.libelle};${csvMontant(p.montantUsd ?? 0)};${csvMontant(p.montantCdf ?? 0)};${csvMontant(p.montant ?? 0)}`
    );
    for (const l of p.lignes || []) {
      lines.push(
        `${cote};${p.code};${l.numero};${l.libelle};${csvMontant(l.montantUsd ?? 0)};${csvMontant(l.montantCdf ?? 0)};${csvMontant(l.montant ?? 0)}`
      );
    }
  };
  for (const p of bilan.actif.postes) pushPoste("ACTIF", p);
  lines.push(
    `ACTIF;TOTAL;;Total actif;${csvMontant(bilan.actif.totalUsd ?? 0)};${csvMontant(bilan.actif.totalCdf ?? 0)};${csvMontant(bilan.actif.total)}`
  );
  for (const p of bilan.passif.postes) pushPoste("PASSIF", p);
  lines.push(
    `PASSIF;TOTAL;;Total passif;${csvMontant(bilan.passif.totalUsd ?? 0)};${csvMontant(bilan.passif.totalCdf ?? 0)};${csvMontant(bilan.passif.total)}`
  );
  return lines.join("\n");
}

function montantCompletDepuisContrevaleur(contrevaleurCdf, devise, tauxFcParUsd) {
  const cv = roundMoney(contrevaleurCdf);
  if (devise === "CDF") return cv;
  const taux = Number(tauxFcParUsd);
  if (!(taux > 0)) return null;
  return roundMoney(cv / taux);
}

/**
 * Bilan complet dans la devise choisie : tout le patrimoine après conversion
 * en unité monétaire légale, puis lecture dans la devise demandée.
 * Ce n’est pas la somme des seuls soldes nés dans cette devise.
 * L’export USD ou « les deux » exige le cours (FC pour 1 USD).
 */
export function bilanToCsvComplet(bilan, opts) {
  const devise = String((opts && opts.devise) || "CDF").toUpperCase();
  const taux = Number(opts && opts.tauxFcParUsd);
  const deux = devise === "DEUX" || devise === "LES_DEUX" || devise === "USD_CDF";
  if ((devise === "USD" || deux) && !(taux > 0)) {
    throw new Error("TAUX_EXPORT_BILAN_REQUIS");
  }
  const cours = deux || devise === "USD" ? csvMontant(taux) : "";
  const lines = [
    deux
      ? "cote;poste;numero;libelle;montant_usd;montant_cdf;cours_fc_par_usd;mention"
      : `cote;poste;numero;libelle;devise;montant;cours_fc_par_usd;mention`,
  ];
  const mention =
    devise === "USD" || deux
      ? "Bilan complet de gestion. Ne remplace pas le bilan légal en francs."
      : "Bilan complet en francs, patrimoine converti. État légal.";
  const cell = (cv) => {
    if (deux) {
      return `${csvMontant(montantCompletDepuisContrevaleur(cv, "USD", taux))};${csvMontant(montantCompletDepuisContrevaleur(cv, "CDF", taux))}`;
    }
    return `${devise === "USD" ? "USD" : "CDF"};${csvMontant(montantCompletDepuisContrevaleur(cv, devise === "USD" ? "USD" : "CDF", taux))}`;
  };
  const pushPoste = (cote, p) => {
    lines.push(`${cote};${p.code};;${p.libelle};${cell(p.montant)};${cours};${mention}`);
    for (const l of p.lignes || []) {
      lines.push(
        `${cote};${p.code};${l.numero};${l.libelle};${cell(l.montant)};${cours};${mention}`
      );
    }
  };
  for (const p of bilan.actif.postes) pushPoste("ACTIF", p);
  lines.push(
    `ACTIF;TOTAL;;Total actif;${cell(bilan.actif.total)};${cours};${mention}`
  );
  for (const p of bilan.passif.postes) pushPoste("PASSIF", p);
  lines.push(
    `PASSIF;TOTAL;;Total passif;${cell(bilan.passif.total)};${cours};${mention}`
  );
  return lines.join("\n");
}

export function bilanToCsv(bilan) {
  const withN1 = !!(bilan && bilan.comparatif);
  const lines = [
    withN1
      ? "cote;poste;numero;libelle;montant_usd;montant_cdf;montant_usd_n1;montant_cdf_n1"
      : "cote;poste;numero;libelle;montant;montant_usd;montant_cdf",
  ];
  const pushPoste = (cote, p) => {
    if (withN1) {
      lines.push(
        `${cote};${p.code};;${p.libelle};${csvMontant(p.montantUsd ?? "")};${csvMontant(p.montantCdf ?? "")};${csvMontant(p.montantUsdN1 ?? "")};${csvMontant(p.montantCdfN1 ?? "")}`
      );
      for (const l of p.lignes || []) {
        lines.push(
          `${cote};${p.code};${l.numero};${l.libelle};${csvMontant(l.montantUsd ?? "")};${csvMontant(l.montantCdf ?? "")};${csvMontant(l.montantUsdN1 ?? "")};${csvMontant(l.montantCdfN1 ?? "")}`
        );
      }
    } else {
      lines.push(
        `${cote};${p.code};;${p.libelle};${csvMontant(p.montant)};${csvMontant(p.montantUsd ?? "")};${csvMontant(p.montantCdf ?? "")}`
      );
      for (const l of p.lignes || []) {
        lines.push(
          `${cote};${p.code};${l.numero};${l.libelle};${csvMontant(l.montant)};${csvMontant(l.montantUsd ?? "")};${csvMontant(l.montantCdf ?? "")}`
        );
      }
    }
  };
  for (const p of bilan.actif.postes) pushPoste("ACTIF", p);
  if (withN1) {
    lines.push(
      `ACTIF;TOTAL;;Total actif;${csvMontant(bilan.actif.totalUsd ?? "")};${csvMontant(bilan.actif.totalCdf ?? "")};${csvMontant(bilan.actif.totalUsdN1 ?? "")};${csvMontant(bilan.actif.totalCdfN1 ?? "")}`
    );
  } else {
    lines.push(
      `ACTIF;TOTAL;;Total actif;${csvMontant(bilan.actif.total)};${csvMontant(bilan.actif.totalUsd ?? "")};${csvMontant(bilan.actif.totalCdf ?? "")}`
    );
  }
  for (const p of bilan.passif.postes) pushPoste("PASSIF", p);
  if (withN1) {
    lines.push(
      `PASSIF;TOTAL;;Total passif;${csvMontant(bilan.passif.totalUsd ?? "")};${csvMontant(bilan.passif.totalCdf ?? "")};${csvMontant(bilan.passif.totalUsdN1 ?? "")};${csvMontant(bilan.passif.totalCdfN1 ?? "")}`
    );
  } else {
    lines.push(
      `PASSIF;TOTAL;;Total passif;${csvMontant(bilan.passif.total)};${csvMontant(bilan.passif.totalUsd ?? "")};${csvMontant(bilan.passif.totalCdf ?? "")}`
    );
  }
  return lines.join("\n");
}

export function buildAnnexesSycebnl(meta) {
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
          "Soldes de clôture par compte. Trésorerie : quantités natives USD et CDF sur le même numéro. Totaux Actif = Passif en unité monétaire légale. Après une conversion, le CDF natif et l’USD natif ne s’équilibrent plus séparément. Les soldes contraires sont reclassés (ex. découvert bancaire au passif).",
      },
      {
        code: "A3",
        libelle: "Axes analytiques",
        texte:
          m.axesResume ||
          "Axes projet / fonds / bailleur disponibles à la saisie.",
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

export { roundMoney, isCompteTresoMultiDevise };

export default {
  computeBilanSycebnl,
  appliquerComparatifN1,
  bilanToCsv,
  bilanToCsvLegal,
  bilanToCsvComplet,
  buildAnnexesSycebnl,
  roundMoney,
};
