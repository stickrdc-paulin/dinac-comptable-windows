/**
 * Bilan professionnel OHADA SYCEBNL (EBNL) — ESM (web / Android).
 * Miroir de bilan.cjs.
 */

function roundMoney(n) {
  return Math.round(Number(n || 0) * 100) / 100;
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

/**
 * Soldes en contrevaleur CDF (debit/credit × taux_cdf).
 * Sans conversion, un mouvement USD mélangé au CDF déséquilibre actif/passif.
 */
function computeSoldes(ecritures, comptes) {
  const byId = new Map(
    (comptes || []).map((c) => [
      c.id,
      { ...c, debit: 0, credit: 0, debit_nat: 0, credit_nat: 0 },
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
      row.debit_nat = roundMoney(row.debit_nat + d);
      row.credit_nat = roundMoney(row.credit_nat + c);
      row.debit = roundMoney(row.debit + d * taux);
      row.credit = roundMoney(row.credit + c * taux);
    }
  }
  const soldes = [...byId.values()].map((c) => ({
    ...c,
    solde_brut: roundMoney(c.debit - c.credit),
    montant: soldeComptable(c, c.debit, c.credit),
  }));
  return { soldes, orphelins };
}

function lignePoste(c, montant, libelleSuffix) {
  const devise = String(c.devise || "CDF").toUpperCase();
  const base = libelleSuffix ? `${c.libelle}${libelleSuffix}` : c.libelle;
  return {
    numero: c.numero,
    libelle: `${base} (${devise})`,
    montant: roundMoney(montant),
    devise,
  };
}

function poste(code, libelle, lignes) {
  // Inclure les comptes à zéro (plan ouvert) — le total ignore les montants nuls.
  const detail = (lignes || [])
    .map((l) => ({
      numero: l.numero,
      libelle: l.libelle,
      montant: roundMoney(l.montant),
    }))
    .sort((a, b) => String(a.numero).localeCompare(String(b.numero)));
  return {
    code,
    libelle,
    montant: roundMoney(
      detail
        .filter((l) => Math.abs(Number(l.montant || 0)) > 0.0001)
        .reduce((s, l) => s + l.montant, 0)
    ),
    lignes: detail,
  };
}

function repartir(soldes, versPositif, versNegatif, suffixNegatif) {
  for (const c of soldes || []) {
    const m = Number(c.montant || 0);
    // Solde 0 / sans mouvement : côté naturel (actif / passif), pas d’exclusion.
    if (Math.abs(m) < 0.0001) {
      versPositif.push(lignePoste(c, 0));
      continue;
    }
    if (m > 0) versPositif.push(lignePoste(c, m));
    else versNegatif.push(lignePoste(c, -m, suffixNegatif || " (solde contraire)"));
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
      // Ambigu : ranger selon le sens du solde brut (D−C).
      if (Number(c.solde_brut || 0) >= 0) class4Actif.push(c);
      else class4Passif.push(c);
    } else {
      // Type / sens non renseignés : ne jamais exclure du bilan.
      if (Number(c.solde_brut || 0) >= 0) class4Actif.push(c);
      else class4Passif.push(c);
    }
  }
  repartir(class4Actif, creances, dettes, " (solde créditeur)");
  repartir(class4Passif, dettes, creances, " (solde débiteur)");

  const tresorerieCdf = [];
  const tresorerieUsd = [];
  for (const c of soldes.filter((c) => Number(c.classe) === 5)) {
    const m = Number(c.montant || 0);
    if (Math.abs(m) < 0.0001) {
      const row = lignePoste(c, 0);
      tresorerie.push(row);
      if (row.devise === "USD") tresorerieUsd.push(row);
      else tresorerieCdf.push(row);
      continue;
    }
    const row = m > 0 ? lignePoste(c, m) : null;
    const dec = m < 0 ? lignePoste(c, -m, " — découvert bancaire") : null;
    if (row) {
      tresorerie.push(row);
      if (row.devise === "USD") tresorerieUsd.push(row);
      else tresorerieCdf.push(row);
    }
    if (dec) {
      decouverts.push(dec);
    }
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
    poste("AC-TR-CDF", "Trésorerie CDF", tresorerieCdf),
    poste("AC-TR-USD", "Trésorerie USD", tresorerieUsd),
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

  const totalActif = roundMoney(
    actifPostes.reduce((s, p) => s + p.montant, 0)
  );
  const totalPassif = roundMoney(
    passifPostes.reduce((s, p) => s + p.montant, 0)
  );

  const ecartOrphelins = roundMoney(
    (orphelins || []).reduce(
      (s, o) => s + Number(o.debit_cdf || 0) - Number(o.credit_cdf || 0),
      0
    )
  );
  const equilibreBase = Math.abs(totalActif - totalPassif) < 0.005;
  const equilibre =
    equilibreBase &&
    Math.abs(ecartOrphelins) < 0.005 &&
    !(orphelins || []).length;

  function totauxDevise(code) {
    const s = soldes.filter(
      (c) => String(c.devise || "CDF").toUpperCase() === code
    );
    const treso = s.filter((c) => Number(c.classe) === 5);
    return {
      devise: code,
      nbComptes: s.filter((c) => Math.abs(Number(c.montant || 0)) > 0.0001)
        .length,
      tresorerie: roundMoney(
        treso.reduce((acc, c) => acc + Number(c.montant || 0), 0)
      ),
      totalSoldes: roundMoney(
        s.reduce((acc, c) => acc + Math.abs(Number(c.montant || 0)), 0)
      ),
    };
  }

  return {
    referentiel: "SYCEBNL",
    norme: "OHADA SYCEBNL (EBNL)",
    titre: "Bilan",
    sousTitre:
      "État de la situation financière — montants en contrevaleur CDF (trésorerie USD / CDF séparée)",
    date: (meta && meta.date) || new Date().toISOString().slice(0, 10),
    libelleEntite: (meta && meta.libelleEntite) || "",
    exercice: (meta && meta.exercice) || "",
    exerciceN1: (meta && meta.exerciceN1) || "",
    comparatif: false,
    actif: { postes: actifPostes, total: totalActif, totalN1: null },
    passif: { postes: passifPostes, total: totalPassif, totalN1: null },
    resultat,
    resultatN1: null,
    equilibre,
    ecart: roundMoney(totalActif - totalPassif),
    comptesOrphelins: (orphelins || []).length,
    ecartComptesOrphelins: ecartOrphelins,
    multiDevises: true,
    parDevise: {
      CDF: totauxDevise("CDF"),
      USD: totauxDevise("USD"),
    },
    tresorerie: {
      CDF: roundMoney(tresorerieCdf.reduce((s, l) => s + l.montant, 0)),
      USD: roundMoney(tresorerieUsd.reduce((s, l) => s + l.montant, 0)),
      lignes: tresorerie,
    },
  };
}

function mapPosteMontants(postes) {
  const byCode = new Map();
  for (const p of postes || []) {
    const lignes = new Map();
    for (const l of p.lignes || []) {
      lignes.set(String(l.numero), Number(l.montant || 0));
    }
    byCode.set(p.code, { montant: Number(p.montant || 0), lignes });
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
      const prev = mapN1.get(p.code) || { montant: 0, lignes: new Map() };
      const lignes = (p.lignes || []).map((l) => {
        const mN1 = prev.lignes.get(String(l.numero)) || 0;
        return {
          ...l,
          montantN1: roundMoney(mN1),
          variation: roundMoney(Number(l.montant || 0) - mN1),
        };
      });
      return {
        ...p,
        montantN1: roundMoney(prev.montant),
        variation: roundMoney(Number(p.montant || 0) - prev.montant),
        lignes,
      };
    });
    const totalN1 = roundMoney((coteN1 && coteN1.total) || 0);
    return {
      postes,
      total: coteN.total,
      totalN1,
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

export function bilanToCsv(bilan) {
  const withN1 = !!(bilan && bilan.comparatif);
  const lines = [
    withN1
      ? "cote;poste;numero;libelle;montant_n;montant_n1;variation"
      : "cote;poste;numero;libelle;montant",
  ];
  const pushPoste = (cote, p) => {
    if (withN1) {
      lines.push(
        `${cote};${p.code};;${p.libelle};${p.montant};${p.montantN1 ?? ""};${p.variation ?? ""}`
      );
      for (const l of p.lignes || []) {
        lines.push(
          `${cote};${p.code};${l.numero};${l.libelle};${l.montant};${l.montantN1 ?? ""};${l.variation ?? ""}`
        );
      }
    } else {
      lines.push(`${cote};${p.code};;${p.libelle};${p.montant}`);
      for (const l of p.lignes || []) {
        lines.push(`${cote};${p.code};${l.numero};${l.libelle};${l.montant}`);
      }
    }
  };
  for (const p of bilan.actif.postes) pushPoste("ACTIF", p);
  if (withN1) {
    lines.push(
      `ACTIF;TOTAL;;Total actif;${bilan.actif.total};${bilan.actif.totalN1 ?? ""};${bilan.actif.variation ?? ""}`
    );
  } else {
    lines.push(`ACTIF;TOTAL;;Total actif;${bilan.actif.total}`);
  }
  for (const p of bilan.passif.postes) pushPoste("PASSIF", p);
  if (withN1) {
    lines.push(
      `PASSIF;TOTAL;;Total passif;${bilan.passif.total};${bilan.passif.totalN1 ?? ""};${bilan.passif.variation ?? ""}`
    );
  } else {
    lines.push(`PASSIF;TOTAL;;Total passif;${bilan.passif.total}`);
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
          "Soldes de clôture par compte. Les soldes contraires sont reclassés (ex. découvert bancaire au passif ; avance fournisseur à l’actif).",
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

export { roundMoney };

export default {
  computeBilanSycebnl,
  appliquerComparatifN1,
  bilanToCsv,
  buildAnnexesSycebnl,
  roundMoney,
};
