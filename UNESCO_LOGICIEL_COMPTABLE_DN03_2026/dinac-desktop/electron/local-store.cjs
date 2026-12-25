const path = require("node:path");
const fs = require("node:fs");
const { randomUUID } = require("node:crypto");

/**
 * Référentiel SYCEBNL — chemins candidats (packagé + dév).
 * Cause crash 0.1.9 : require ../../dinac-referentiel-sycebnl hors asar.
 */
function resolveSycebnlDir() {
  const candidates = [
    // 1) Vendored dans l’asar (electron/sycebnl) — chemin principal installé
    path.join(__dirname, "sycebnl"),
    // 2) extraResources (resources/dinac-referentiel-sycebnl)
    process.resourcesPath
      ? path.join(process.resourcesPath, "dinac-referentiel-sycebnl")
      : null,
    // 3) Monorepo dév : ../dinac-referentiel-sycebnl
    path.join(__dirname, "..", "..", "dinac-referentiel-sycebnl"),
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "rules.cjs"))) return dir;
  }
  throw new Error(
    "Référentiel SYCEBNL introuvable (rules.cjs). Cherché : " +
      candidates.join(" | ")
  );
}

const sycebnlDir = resolveSycebnlDir();
const sycebnlRules = require(path.join(sycebnlDir, "rules.cjs"));
const planLock = require(path.join(__dirname, "sycebnl", "plan-lock.cjs"));
const projetFonds = require(path.join(sycebnlDir, "projet-fonds.cjs"));
const { computeEmploisRessources } = require(
  path.join(sycebnlDir, "emplois-ressources.cjs")
);
const {
  filtrerEcrituresParAxes,
  filtresActifs,
} = require("./filtre-axes.cjs");
const {
  filtrerAxesLocaux,
  filtrerEcrituresLocales,
  filtrerBudgetLocal,
  idsRestriction,
} = require("./droits-projets-local.cjs");
const {
  computeBilanSycebnl,
  appliquerComparatifN1,
  bilanToCsv,
  bilanToCsvLegal,
  bilanToCsvComplet,
  buildAnnexesSycebnl,
} = require(path.join(sycebnlDir, "bilan.cjs"));
const {
  computeCompteExploitation,
  computeRecoTresorerie,
  computeExecutionBudgetaire,
} = require(path.join(sycebnlDir, "etats-extra.cjs"));

function createLocalStore(getRoot) {
  function ensureDir(p) {
    fs.mkdirSync(p, { recursive: true });
  }

  function readJson(file, fallback) {
    try {
      return JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
      return fallback;
    }
  }

  function writeJson(file, data) {
    ensureDir(path.dirname(file));
    fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
  }

  function paths() {
    const root = getRoot();
    return {
      root,
      comptes: path.join(root, "snapshot-comptes.json"),
      journaux: path.join(root, "snapshot-journaux.json"),
      exercices: path.join(root, "snapshot-exercices.json"),
      ecritures: path.join(root, "snapshot-ecritures.json"),
      tiers: path.join(root, "snapshot-tiers.json"),
      banque: path.join(root, "snapshot-banque.json"),
      audit: path.join(root, "snapshot-audit.json"),
      profil: path.join(root, "snapshot-profil.json"),
      axes: path.join(root, "snapshot-axes.json"),
      projetBailleurs: path.join(root, "snapshot-projet-bailleurs.json"),
      taux: path.join(root, "cache-taux-change.json"),
      budget: path.join(root, "cache-budget.json"),
      rhAgents: path.join(root, "cache-rh-agents.json"),
      outbox: path.join(root, "outbox.jsonl"),
      meta: path.join(root, "meta.json"),
    };
  }

  function metaLocale() {
    return readJson(paths().meta, {});
  }

  function ensureAxesDefaults(existing) {
    if (idsRestriction(metaLocale()) != null) {
      return filtrerAxesLocaux(existing || [], metaLocale());
    }
    if (Array.isArray(existing) && existing.length > 0) return existing;
    let defaults = [];
    try {
      const raw = JSON.parse(
        fs.readFileSync(path.join(sycebnlDir, "axes.defaults.json"), "utf8")
      );
      defaults = Array.isArray(raw.axes) ? raw.axes : [];
    } catch {
      defaults = [];
    }
    const now = new Date().toISOString();
    const seeded = defaults.map((a) => ({
      id: randomUUID(),
      code: a.code,
      libelle: a.libelle,
      type_axe: a.type_axe,
      actif: true,
      cree_le: now,
    }));
    if (seeded.length) saveEntity("axes", seeded);
    return seeded;
  }

  function loadEntity(name) {
    const p = paths();
    const map = {
      comptes: p.comptes,
      journaux: p.journaux,
      exercices: p.exercices,
      ecritures: p.ecritures,
      tiers: p.tiers,
      banque: p.banque,
      audit: p.audit,
      profil: p.profil,
      axes: p.axes,
      taux: p.taux,
      budget: p.budget,
      rhAgents: p.rhAgents,
    };
    const file = map[name];
    if (!file) return null;
    if (name === "banque") {
      return readJson(file, { comptes_bancaires: [], releves: [] });
    }
    if (name === "profil") {
      const data = readJson(file, { record: null });
      return data.record || data || null;
    }
    if (name === "taux") {
      return readJson(file, {
        date: null,
        tauxAchatUsd: null,
        tauxVenteUsd: null,
        historique: [],
      });
    }
    if (name === "budget") {
      return filtrerBudgetLocal(
        readJson(file, { exercice: null, lignes: [] }),
        metaLocale()
      );
    }
    const data = readJson(file, { records: [] });
    const records = Array.isArray(data) ? data : data.records || [];
    if (name === "axes") return ensureAxesDefaults(records);
    if (name === "ecritures") {
      return filtrerEcrituresLocales(records, metaLocale());
    }
    return records;
  }

  function saveEntity(name, records, serveurHeure) {
    const p = paths();
    ensureDir(p.root);
    if (name === "banque") {
      writeJson(p.banque, records);
    } else if (name === "profil") {
      writeJson(p.profil, {
        serveur_heure: serveurHeure || null,
        record: records,
      });
    } else if (name === "taux" || name === "budget") {
      writeJson(p[name], {
        ...(records && typeof records === "object" ? records : {}),
        serveur_heure: serveurHeure || null,
        cached_at: new Date().toISOString(),
      });
    } else {
      const file = {
        comptes: p.comptes,
        journaux: p.journaux,
        exercices: p.exercices,
        ecritures: p.ecritures,
        tiers: p.tiers,
        audit: p.audit,
        axes: p.axes,
        projetBailleurs: p.projetBailleurs,
        rhAgents: p.rhAgents,
      }[name];
      writeJson(file, { serveur_heure: serveurHeure || null, records });
    }
  }

  function enregistrerRestrictionProjets(metaPatch) {
    const meta = readJson(paths().meta, {});
    writeJson(paths().meta, {
      ...meta,
      projets_restreints: metaPatch && metaPatch.projets_restreints === true,
      projets_autorises: Array.isArray(metaPatch && metaPatch.projets_autorises)
        ? metaPatch.projets_autorises
        : metaPatch && metaPatch.projets_restreints === true
          ? []
          : null,
    });
  }

  function applyBundle(bundle, serveurHeure) {
    if (bundle.comptes) saveEntity("comptes", bundle.comptes, serveurHeure);
    if (bundle.journaux) saveEntity("journaux", bundle.journaux, serveurHeure);
    if (bundle.exercices) saveEntity("exercices", bundle.exercices, serveurHeure);
    if (bundle.ecritures) saveEntity("ecritures", bundle.ecritures, serveurHeure);
    if (bundle.tiers) saveEntity("tiers", bundle.tiers, serveurHeure);
    if (bundle.banque) saveEntity("banque", bundle.banque, serveurHeure);
    if (bundle.audit) saveEntity("audit", bundle.audit, serveurHeure);
    if (bundle.profil) saveEntity("profil", bundle.profil, serveurHeure);
    if (bundle.axes) saveEntity("axes", bundle.axes, serveurHeure);
    const meta = readJson(paths().meta, {});
    if (Array.isArray(bundle.projet_bailleurs)) {
      saveEntity("projetBailleurs", bundle.projet_bailleurs, serveurHeure);
      meta.projet_bailleurs_connus = true;
    }
    writeJson(paths().meta, {
      ...meta,
      serveur_heure: serveurHeure,
      last_full_pull_at: new Date().toISOString(),
      referentiel: "SYCEBNL",
      projets_restreints: bundle.projets_restreints === true,
      projets_autorises: Array.isArray(bundle.projets_autorises)
        ? bundle.projets_autorises
        : bundle.projets_restreints === true
          ? []
          : null,
    });
  }

  function readOutbox() {
    const { outbox } = paths();
    if (!fs.existsSync(outbox)) return [];
    return fs
      .readFileSync(outbox, "utf8")
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  }

  function writeOutbox(ops) {
    const { outbox, root } = paths();
    ensureDir(root);
    const body =
      ops.map((o) => JSON.stringify(o)).join("\n") + (ops.length ? "\n" : "");
    fs.writeFileSync(outbox, body, "utf8");
  }

  function appendOutbox(op) {
    const ops = readOutbox();
    ops.push(op);
    writeOutbox(ops);
    return ops;
  }

  function roundMoney(n) {
    return Math.round(Number(n || 0) * 100) / 100;
  }

  function csvMontant(n) {
    if (n == null || n === "") return "";
    const v = roundMoney(Number(n));
    return (Number.isFinite(v) ? v : 0).toFixed(2).replace(".", ",");
  }

  function computeBalance(filtres) {
    const ecritures = filtrerEcrituresParAxes(loadEntity("ecritures"), filtres);
    const comptes = loadEntity("comptes");
    const map = new Map();
    for (const c of comptes) {
      map.set(c.id, {
        id: c.id,
        numero: c.numero,
        libelle: c.libelle,
        debit: 0,
        credit: 0,
      });
    }
    for (const e of ecritures) {
      for (const l of e.lignes || []) {
        const row = map.get(l.compte_id);
        if (!row) continue;
        row.debit = roundMoney(row.debit + Number(l.debit || 0));
        row.credit = roundMoney(row.credit + Number(l.credit || 0));
      }
    }
    return [...map.values()]
      .map((r) => ({
        ...r,
        solde: roundMoney(r.debit - r.credit),
      }))
      .filter((r) => r.debit || r.credit)
      .sort((a, b) => String(a.numero).localeCompare(String(b.numero)));
  }

  function computeGrandLivre(compteId, filtres) {
    const ecritures = filtrerEcrituresParAxes(loadEntity("ecritures"), filtres);
    const comptes = loadEntity("comptes") || [];
    const numeroParId = new Map(comptes.map((c) => [c.id, c.numero]));
    const mouvements = [];
    for (const e of ecritures) {
      for (const l of e.lignes || []) {
        if (compteId && l.compte_id !== compteId) continue;
        const deviseBrute = String(l.devise || "CDF").toUpperCase();
        const autres = [
          ...new Set(
            (e.lignes || [])
              .filter((autre) => autre.compte_id && autre.compte_id !== l.compte_id)
              .map((autre) => numeroParId.get(autre.compte_id) || "")
              .filter(Boolean)
          ),
        ];
        mouvements.push({
          date: e.date_ecriture,
          piece: e.piece,
          libelle: l.libelle || e.libelle,
          journal: e.journal_code,
          debit: Number(l.debit || 0),
          credit: Number(l.credit || 0),
          devise: deviseBrute === "USD" ? "USD" : "CDF",
          lettrage: l.lettrage || "",
          ecriture_id: e.id,
          compte_id: l.compte_id,
          contrepartie: autres.length === 1 ? autres[0] : autres.length > 1 ? "Multiples" : "",
        });
      }
    }
    mouvements.sort((a, b) => {
      const compte = String(a.compte_id || "").localeCompare(String(b.compte_id || ""));
      if (compte) return compte;
      return String(a.date).localeCompare(String(b.date));
    });
    const cumulParCompte = new Map();
    return mouvements.map((m) => {
      const cle = `${m.compte_id || ""}|${m.devise}`;
      const cumul = roundMoney((cumulParCompte.get(cle) || 0) + m.debit - m.credit);
      cumulParCompte.set(cle, cumul);
      return { ...m, cumul };
    });
  }

  function filterEcrituresExercice(ecritures, exercice) {
    if (!exercice) return ecritures || [];
    const id = exercice.id;
    const debut = exercice.date_debut || exercice.dateDebut;
    const fin = exercice.date_fin || exercice.dateFin;
    return (ecritures || []).filter((e) => {
      if (id && e.exercice_id === id) return true;
      if (debut && fin && e.date_ecriture) {
        return e.date_ecriture >= debut && e.date_ecriture <= fin;
      }
      return !id;
    });
  }

  function pickExercicesCourantEtN1() {
    const exercices = [...(loadEntity("exercices") || [])].sort((a, b) =>
      String(b.date_debut || b.dateDebut || "").localeCompare(
        String(a.date_debut || a.dateDebut || "")
      )
    );
    const courant =
      exercices.find((e) => !e.cloture) || exercices[0] || null;
    let n1 = null;
    if (courant) {
      n1 =
        exercices.find(
          (e) =>
            e.id !== courant.id &&
            String(e.date_debut || e.dateDebut || "") <
              String(courant.date_debut || courant.dateDebut || "")
        ) || null;
    }
    return { courant, n1, exercices };
  }

  function computeEtats(filtres) {
    const comptes = loadEntity("comptes");
    const profil = loadEntity("profil");
    const axes = loadEntity("axes");
    const allEcritures = filtrerEcrituresParAxes(loadEntity("ecritures"), filtres);
    const { courant, n1 } = pickExercicesCourantEtN1();
    let ecrituresN = filterEcrituresExercice(allEcritures, courant);
    if (
      courant &&
      ecrituresN.length === 0 &&
      (allEcritures || []).length > 0 &&
      !n1 &&
      !filtresActifs(filtres)
    ) {
      // Un seul exercice : conserver l’historique local même sans exercice_id
      ecrituresN = allEcritures;
    }
    const ecrituresN1 = n1
      ? filterEcrituresExercice(allEcritures, n1)
      : [];

    const balance = computeBalance(filtres);
    const byId = new Map(comptes.map((c) => [c.id, c]));
    let charges = 0;
    let produits = 0;
    let actifs = 0;
    let passifs = 0;
    for (const b of balance) {
      const c = byId.get(b.id);
      if (!c) continue;
      if (c.type_compte === "charge") charges = roundMoney(charges + b.solde);
      if (c.type_compte === "produit")
        produits = roundMoney(produits + -b.solde);
      if (c.type_compte === "actif") actifs = roundMoney(actifs + b.solde);
      if (c.type_compte === "passif")
        passifs = roundMoney(passifs + -b.solde);
    }

    const emploisRessources = computeEmploisRessources(ecrituresN, comptes);
    const emploisRessourcesN1 = n1
      ? computeEmploisRessources(ecrituresN1, comptes)
      : null;

    const libelleEntite = (profil && profil.libelle) || "DINAC";
    const bilanBrut = computeBilanSycebnl(ecrituresN, comptes, {
      date:
        (courant && (courant.date_fin || courant.dateFin)) ||
        new Date().toISOString().slice(0, 10),
      libelleEntite,
      exercice: (courant && (courant.libelle || courant.code)) || "",
      exerciceN1: (n1 && (n1.libelle || n1.code)) || "",
    });
    const bilanN1 = n1
      ? computeBilanSycebnl(ecrituresN1, comptes, {
          date: n1.date_fin || n1.dateFin || "",
          libelleEntite,
          exercice: n1.libelle || n1.code || "",
        })
      : null;
    const bilan = appliquerComparatifN1(bilanBrut, bilanN1);

    const withPj = (allEcritures || []).filter(
      (e) => e.piece_jointe_nom || e.piece_jointe_chemin || e.piece
    ).length;
    const withMotif = (allEcritures || []).filter(
      (e) => e.piece_justifiee_absence || e.motif_absence_piece
    ).length;
    const axesResume = `Axes actifs : ${(axes || [])
      .map((a) => `${a.type_axe} ${a.code}`)
      .join(", ") || "aucun"}.`;
    const annexes = buildAnnexesSycebnl({
      comparatif: !!bilan.comparatif,
      exerciceN1: bilan.exerciceN1,
      axesResume,
      pjResume: `${withPj} écriture(s) avec pièce / fichier ; ${withMotif} avec motif d’absence. Stockage local des fichiers (indépendant du NAS).`,
    });

    const cdrN1 = emploisRessourcesN1
      ? {
          charges: emploisRessourcesN1.emplois,
          produits: emploisRessourcesN1.ressources,
          resultat: emploisRessourcesN1.solde,
        }
      : null;

    const compteExploitation = computeCompteExploitation(ecrituresN, comptes);
    const dateDebut =
      (courant && (courant.date_debut || courant.dateDebut)) || null;
    const recoTresorerie = computeRecoTresorerie(
      ecrituresN,
      comptes,
      dateDebut
    );
    const budgetCache = loadEntity("budget") || { lignes: [] };
    const executionBudgetaire = computeExecutionBudgetaire(
      ecrituresN,
      comptes,
      budgetCache.lignes || []
    );

    return {
      resultat: roundMoney(produits - charges),
      resultatCdf: roundMoney(bilan.resultatCdf || 0),
      resultatUsd: roundMoney(bilan.resultatUsd || 0),
      charges,
      produits,
      chargesCdf: roundMoney(bilan.totalChargesCdf || 0),
      chargesUsd: roundMoney(bilan.totalChargesUsd || 0),
      produitsCdf: roundMoney(bilan.totalProduitsCdf || 0),
      produitsUsd: roundMoney(bilan.totalProduitsUsd || 0),
      actifs,
      passifs,
      emploisRessources,
      emploisRessourcesN1,
      cdrN1,
      bilan,
      annexes,
      compteExploitation,
      recoTresorerie,
      executionBudgetaire,
      exerciceCourant: courant
        ? {
            id: courant.id,
            code: courant.code,
            libelle: courant.libelle,
          }
        : null,
      exerciceN1: n1
        ? { id: n1.id, code: n1.code, libelle: n1.libelle }
        : null,
    };
  }

  function piecesDir() {
    return path.join(getRoot(), "pieces");
  }

  function savePieceJointeLocale(ecritureId, nom, base64) {
    if (!nom || !base64) return null;
    const safeName = String(nom)
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
      .slice(0, 180);
    const dir = path.join(piecesDir(), String(ecritureId));
    ensureDir(dir);
    const dest = path.join(dir, safeName);
    const buf = Buffer.from(String(base64), "base64");
    fs.writeFileSync(dest, buf);
    return dest;
  }

  function resolvePieceJointePath(chemin) {
    if (!chemin) return null;
    if (fs.existsSync(chemin)) return chemin;
    return null;
  }

  function createEcritureLocal(payload, userId) {
    let lignes = Array.isArray(payload.lignes) ? payload.lignes : [];
    const journaux = loadEntity("journaux");
    let comptes = loadEntity("comptes");
    const conserverHistorique =
      payload.origine === "extourne" ||
      payload.reportsAnouveau ||
      payload.reevaluationDevises;
    if (!conserverHistorique) {
      comptes = planLock.assurerRemplacementsLocaux(comptes, randomUUID);
      saveEntity("comptes", comptes);
      lignes = planLock.remapperLignesNouvelleSaisie(lignes, comptes);
      for (const l of lignes) {
        const id = l.compteId || l.compte_id;
        const compte = comptes.find((c) => String(c.id) === String(id));
        if (!compte) continue;
        if (
          !payload.reevaluationDevises &&
          !payload.reportsAnouveau &&
          !payload.ecritureReglement &&
          planLock.compteResultatChangeFinancier(compte.numero)
        ) {
          throw new Error(
            "676000 et 776000 sont réservés à la clôture des disponibilités et au règlement d’un emprunt ou d’un prêt."
          );
        }
        if (
          payload.ecritureChange &&
          !planLock.compteAutoriseChangeSycebnl(compte.numero)
        ) {
          throw new Error(
            "Pièce de change : seule la trésorerie de l’annexe SYCEBNL est autorisée."
          );
        }
      }
    }
    const journalCode = String(payload.journalCode || "OD");
    const profil = loadEntity("profil");
    const check = sycebnlRules.validateEcritureSycebnl({
      journalCode,
      lignes,
      comptes,
      journaux,
      piece: payload.piece,
      acceptPieceTexte: true,
      pieceJustifieeAbsence: payload.pieceJustifieeAbsence,
      motifAbsencePiece: payload.motifAbsencePiece,
      pieceJointeNom: payload.pieceJointeNom,
      axeProjetId: payload.axeProjetId,
      requireAxeProjet:
        profil && profil.type_entite === "projet_developpement",
    });
    if (!check.ok) throw new Error(check.code || "ECRITURE_INVALIDE");

    const journal = journaux.find((j) => j.code === journalCode);
    if (!journal) throw new Error("JOURNAL_INCONNU");
    const exercices = loadEntity("exercices");
    const exercice =
      [...exercices]
        .sort((a, b) =>
          String(b.date_debut || b.dateDebut || "").localeCompare(
            String(a.date_debut || a.dateDebut || "")
          )
        )
        .find((e) => !e.cloture) || exercices[0];
    if (!exercice) throw new Error("AUCUN_EXERCICE");

    const ecritures = loadEntity("ecritures");
    const projetCheck = projetFonds.controlerFondsProjetPourSaisie({
      lignes,
      comptes,
      ecritures,
      exerciceId: exercice.id,
      axeProjetId: payload.axeProjetId || null,
    });
    if (!projetCheck.ok) {
      throw new Error(
        projetFonds.messageFondsProjetInsuffisants(projetCheck.detail)
      );
    }

    const same = ecritures.filter(
      (e) => e.journal_id === journal.id && e.exercice_id === exercice.id
    );
    const numero =
      same.reduce((m, e) => Math.max(m, Number(e.numero || 0)), 0) + 1;
    const now = new Date().toISOString();
    const id = randomUUID();
    const record = {
      id,
      exercice_id: exercice.id,
      journal_id: journal.id,
      journal_code: journalCode,
      numero,
      date_ecriture: String(payload.dateEcriture || now.slice(0, 10)),
      piece: payload.piece || null,
      piece_justifiee_absence: !!payload.pieceJustifieeAbsence,
      motif_absence_piece: payload.motifAbsencePiece || null,
      piece_jointe_nom: payload.pieceJointeNom || null,
      piece_jointe_chemin: null,
      axe_projet_id: payload.axeProjetId || null,
      axe_fonds_id: payload.axeFondsId || null,
      axe_bailleur_id: payload.axeBailleurId || null,
      libelle: String(payload.libelle || ""),
      validee: false,
      cree_par: userId,
      cree_le: now,
      lignes: lignes.map((l) => ({
        id: randomUUID(),
        ecriture_id: id,
        compte_id: l.compteId || l.compte_id,
        libelle: l.libelle || payload.libelle,
        debit: roundMoney(l.debit || 0),
        credit: roundMoney(l.credit || 0),
        devise: String(
          l.devise ||
            (comptes.find((c) => c.id === (l.compteId || l.compte_id)) || {}).devise ||
            "CDF"
        ).toUpperCase(),
        taux_cdf: Number(l.taux_cdf || 1) || 1,
        montant_saisi:
          l.montant_saisi != null ? roundMoney(l.montant_saisi) : null,
        devise_saisie: l.devise_saisie || null,
        tiers_id: l.tiersId || l.tiers_id || null,
        axe_projet_id: payload.axeProjetId || null,
        axe_fonds_id: payload.axeFondsId || null,
        axe_bailleur_id: payload.axeBailleurId || null,
        lettrage: null,
        pointe: false,
      })),
    };
    if (payload.pieceJointeBase64 && payload.pieceJointeNom) {
      try {
        record.piece_jointe_chemin = savePieceJointeLocale(
          id,
          payload.pieceJointeNom,
          payload.pieceJointeBase64
        );
      } catch {
        // PJ locale : échec fichier n'empêche pas l'écriture si le nom est déjà enregistré
      }
    }
    ecritures.push(record);
    saveEntity("ecritures", ecritures);
    const op = {
      client_op_id: randomUUID(),
      entity: "ecritures",
      action: "create",
      payload: {
        journalCode,
        dateEcriture: record.date_ecriture,
        piece: record.piece,
        libelle: record.libelle,
        pieceJustifieeAbsence: record.piece_justifiee_absence,
        motifAbsencePiece: record.motif_absence_piece,
        pieceJointeNom: record.piece_jointe_nom,
        pieceJointeChemin: record.piece_jointe_chemin,
        axeProjetId: record.axe_projet_id,
        axeFondsId: record.axe_fonds_id,
        axeBailleurId: record.axe_bailleur_id,
        lignes: record.lignes.map((l) => ({
          compteId: l.compte_id,
          libelle: l.libelle,
          debit: l.debit,
          credit: l.credit,
          devise: l.devise,
          taux_cdf: l.taux_cdf,
          montant_saisi: l.montant_saisi,
          devise_saisie: l.devise_saisie,
          tiersId: l.tiers_id || undefined,
        })),
      },
      created_at: now,
    };
    appendOutbox(op);
    return { record, pending: readOutbox().length };
  }

  function setRelevePointe(releveId, pointe) {
    const banque = loadEntity("banque") || {
      comptes_bancaires: [],
      releves: [],
    };
    const releves = banque.releves || [];
    const r = releves.find((x) => x.id === releveId);
    if (!r) throw new Error("RELEVE_INCONNU");
    r.pointe = !!pointe;
    saveEntity("banque", banque);
    appendOutbox({
      client_op_id: randomUUID(),
      entity: "banque",
      action: "pointage_releve",
      payload: { id: releveId, pointe: !!pointe },
      created_at: new Date().toISOString(),
    });
    return { record: r, pending: readOutbox().length };
  }

  function setLignePointe(ligneId, pointe) {
    const ecritures = loadEntity("ecritures");
    for (const e of ecritures) {
      for (const l of e.lignes || []) {
        if (l.id === ligneId) {
          l.pointe = !!pointe;
          saveEntity("ecritures", ecritures);
          appendOutbox({
            client_op_id: randomUUID(),
            entity: "ecritures",
            action: "pointage_ligne",
            payload: { ligneId, pointe: !!pointe },
            created_at: new Date().toISOString(),
          });
          return { record: l, pending: readOutbox().length };
        }
      }
    }
    throw new Error("LIGNE_INCONNUE");
  }

  function mouvementsBanqueLocaux() {
    const comptes = loadEntity("comptes");
    const byId = new Map((comptes || []).map((c) => [c.id, c]));
    const rows = [];
    for (const e of loadEntity("ecritures") || []) {
      for (const l of e.lignes || []) {
        const c = byId.get(l.compte_id);
        if (!c || Number(c.classe) !== 5) continue;
        rows.push({
          ligne_id: l.id,
          date: e.date_ecriture,
          journal: e.journal_code,
          numero: e.numero,
          compte: c.numero,
          libelle: l.libelle || e.libelle,
          debit: Number(l.debit || 0),
          credit: Number(l.credit || 0),
          pointe: !!l.pointe,
        });
      }
    }
    return rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }

  function prochainCodeTiersLocal(typeTiers, fiches) {
    const prefixes = { fournisseur: "F", client: "C", agent: "A", prestataire: "P", autre: "AU" };
    const type = prefixes[typeTiers] ? typeTiers : "autre";
    const prefixe = prefixes[type];
    const pris = new Set(fiches.map((f) => String(f.code || "").trim().toUpperCase()).filter(Boolean));
    let max = 0;
    let largeur = 3;
    const motif = new RegExp("^" + prefixe + "(\\d+)$");
    for (const fiche of fiches) {
      if (String(fiche.type_tiers || "") !== type) continue;
      const code = String(fiche.code || "").trim().toUpperCase();
      const m = code.match(motif);
      if (!m) continue;
      const n = Number(m[1]);
      if (n > max) {
        max = n;
        largeur = Math.max(3, m[1].length);
      }
    }
    let suivant = max + 1;
    let code = prefixe + String(suivant).padStart(largeur, "0");
    while (pris.has(code)) {
      suivant += 1;
      code = prefixe + String(suivant).padStart(largeur, "0");
    }
    return code;
  }

  function createTiersLocal(payload) {
    const now = new Date().toISOString();
    const id = randomUUID();
    const tiersExistants = loadEntity("tiers");
    const typeTiers = String(payload.type_tiers || "autre");
    const record = {
      id,
      code: String(payload.code || "").trim() || prochainCodeTiersLocal(typeTiers, tiersExistants),
      nom: String(payload.nom || "").trim(),
      type_tiers: String(payload.type_tiers || "autre"),
      compte_id: payload.compte_id || null,
      telephone: payload.telephone || null,
      email: payload.email || null,
      actif: true,
    };
    const tiers = tiersExistants;
    if (tiers.some((t) => t.code === record.code)) {
      throw new Error("CODE_TIERS_DUP");
    }
    tiers.push(record);
    tiers.sort((a, b) => String(a.code).localeCompare(String(b.code)));
    saveEntity("tiers", tiers);
    appendOutbox({
      client_op_id: randomUUID(),
      entity: "tiers",
      action: "create",
      payload: record,
      created_at: now,
    });
    return { record, pending: readOutbox().length };
  }

  function exportCsv(type, filtres) {
    if (type === "bilan") {
      const etats = computeEtats(filtres);
      return bilanToCsv(etats.bilan);
    }
    if (type === "bilan-legal") {
      const etats = computeEtats(filtres);
      return bilanToCsvLegal(etats.bilan);
    }
    if (
      type === "bilan-complet-cdf" ||
      type === "bilan-complet-usd" ||
      type === "bilan-complet-deux"
    ) {
      const etats = computeEtats(filtres);
      const taux = readJson("taux", {
        tauxAchatUsd: null,
        tauxDirectionUsd: null,
      });
      const cours = Number(taux.tauxDirectionUsd || taux.tauxAchatUsd || 0);
      const devise =
        type === "bilan-complet-usd"
          ? "USD"
          : type === "bilan-complet-deux"
            ? "DEUX"
            : "CDF";
      return bilanToCsvComplet(etats.bilan, {
        devise,
        tauxFcParUsd: cours,
      });
    }
    if (type === "cdr" || type === "emplois-ressources") {
      const etats = computeEtats(filtres);
      const er = etats.emploisRessources || {};
      const labelEmplois =
        type === "emplois-ressources" ? "emplois" : "charges";
      const labelRessources =
        type === "emplois-ressources" ? "ressources" : "produits";
      const labelSolde =
        type === "emplois-ressources"
          ? "solde_ressources_moins_emplois"
          : "resultat_produits_moins_charges";
      const lines = [
        "etat;cote;numero;libelle;montant_cdf;montant_usd",
        `${type};${labelEmplois};;;${csvMontant(er.emploisCdf ?? etats.charges)};${csvMontant(er.emploisUsd ?? 0)}`,
        `${type};${labelRessources};;;${csvMontant(er.ressourcesCdf ?? etats.produits)};${csvMontant(er.ressourcesUsd ?? 0)}`,
        `${type};${labelSolde};;;${csvMontant(er.soldeCdf ?? etats.resultat)};${csvMontant(er.soldeUsd ?? 0)}`,
      ];
      for (const l of er.lignesEmplois || []) {
        lines.push(
          `${type};${labelEmplois};${l.numero || ""};${l.libelle || ""};${csvMontant(l.montantCdf ?? l.montant ?? 0)};${csvMontant(l.montantUsd || 0)}`
        );
      }
      for (const l of er.lignesRessources || []) {
        lines.push(
          `${type};${labelRessources};${l.numero || ""};${l.libelle || ""};${csvMontant(l.montantCdf ?? l.montant ?? 0)};${csvMontant(l.montantUsd || 0)}`
        );
      }
      return lines.join("\n");
    }
    if (type === "compte-exploitation") {
      const ce = computeEtats(filtres).compteExploitation || {};
      const lines = ["cote;numero;libelle;montant_cdf;montant_usd"];
      for (const l of ce.lignesCharges || []) {
        lines.push(
          `charges;${l.numero};${l.libelle};${csvMontant(l.montantCdf ?? l.montant)};${csvMontant(l.montantUsd || 0)}`
        );
      }
      for (const l of ce.lignesRessources || []) {
        lines.push(
          `ressources;${l.numero};${l.libelle};${csvMontant(l.montantCdf ?? l.montant)};${csvMontant(l.montantUsd || 0)}`
        );
      }
      lines.push(`total_charges;;;${csvMontant(ce.totalChargesCdf ?? ce.totalCharges ?? 0)};${csvMontant(ce.totalChargesUsd || 0)}`);
      lines.push(`total_ressources;;;${csvMontant(ce.totalRessourcesCdf ?? ce.totalRessources ?? 0)};${csvMontant(ce.totalRessourcesUsd || 0)}`);
      lines.push(`solde_operations;;;${csvMontant(ce.soldeOperationsCdf ?? ce.soldeOperations ?? 0)};${csvMontant(ce.soldeOperationsUsd || 0)}`);
      return lines.join("\n");
    }
    if (type === "reco-tresorerie") {
      const rt = computeEtats(filtres).recoTresorerie || {};
      const lines = [
        "numero;libelle;famille;ouverture_cdf;ouverture_usd;debits_cdf;debits_usd;credits_cdf;credits_usd;cloture_cdf;cloture_usd",
      ];
      for (const l of rt.lignes || []) {
        lines.push(
          `${l.numero};${l.libelle};${l.famille};${csvMontant(l.ouvertureCdf ?? l.ouverture)};${csvMontant(l.ouvertureUsd ?? 0)};${csvMontant(l.debitsCdf ?? l.debits)};${csvMontant(l.debitsUsd ?? 0)};${csvMontant(l.creditsCdf ?? l.credits)};${csvMontant(l.creditsUsd ?? 0)};${csvMontant(l.clotureCdf ?? l.cloture)};${csvMontant(l.clotureUsd ?? 0)}`
        );
      }
      return lines.join("\n");
    }
    if (type === "execution-budgetaire") {
      const eb = computeEtats(filtres).executionBudgetaire || {};
      const lines = [
        "code;libelle;type;prefixe;previsionnel_usd;previsionnel_cdf;realise_usd;realise_cdf;disponible_usd;disponible_cdf;taux_usd_pct;taux_cdf_pct",
      ];
      for (const l of eb.lignes || []) {
        lines.push(
          `${l.code};${l.libelle};${l.type_ligne || ""};${l.compte_prefixe};${csvMontant(l.previsionnelUsd ?? 0)};${csvMontant(l.previsionnel)};${csvMontant(l.realiseUsd ?? 0)};${csvMontant(l.realise)};${csvMontant(l.disponibleUsd ?? 0)};${csvMontant(l.disponible ?? 0)};${l.tauxExecutionUsd ?? ""};${l.tauxExecution ?? ""}`
        );
      }
      return lines.join("\n");
    }
    if (type === "balance") {
      const rows = computeBalance(filtres);
      const lines = ["numero;libelle;debit;credit;solde"];
      for (const r of rows) {
        lines.push(
          `${r.numero};${r.libelle};${csvMontant(r.debit)};${csvMontant(r.credit)};${csvMontant(r.solde)}`
        );
      }
      return lines.join("\n");
    }
    if (type === "comptes") {
      const rows = loadEntity("comptes");
      const lines = ["numero;libelle;classe;type;actif"];
      for (const r of rows) {
        lines.push(
          `${r.numero};${r.libelle};${r.classe};${r.type_compte};${r.actif}`
        );
      }
      return lines.join("\n");
    }
    if (type === "ecritures") {
      const rows = loadEntity("ecritures");
      const comptes = loadEntity("comptes");
      const parId = new Map((comptes || []).map((c) => [c.id, c]));
      const out = [
        "date;journal;numero;piece;libelle;compte;debit;credit;devise",
      ];
      for (const e of rows) {
        for (const l of e.lignes || []) {
          const compte = parId.get(l.compte_id || l.compteId);
          const devise =
            String(l.devise || compte?.devise || "CDF").toUpperCase() === "USD"
              ? "USD"
              : "CDF";
          out.push(
            `${e.date_ecriture};${e.journal_code};${e.numero};${e.piece || ""};${e.libelle};${compte?.numero || ""};${csvMontant(l.debit)};${csvMontant(l.credit)};${devise}`
          );
        }
      }
      return out.join("\n");
    }
    throw new Error("TYPE_EXPORT_INCONNU");
  }

  return {
    paths,
    loadEntity,
    saveEntity,
    applyBundle,
    enregistrerRestrictionProjets,
    readOutbox,
    writeOutbox,
    appendOutbox,
    computeBalance,
    computeGrandLivre,
    computeEtats,
    createEcritureLocal,
    createTiersLocal,
    setRelevePointe,
    setLignePointe,
    mouvementsBanqueLocaux,
    exportCsv,
    savePieceJointeLocale,
    resolvePieceJointePath,
    piecesDir,
    computeEmploisRessources: () =>
      computeEmploisRessources(loadEntity("ecritures"), loadEntity("comptes")),
    readJson,
    writeJson,
  };
}

module.exports = { createLocalStore };
