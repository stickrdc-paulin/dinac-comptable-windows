/**
 * Soldes fonds projet + garde-fou (utilisés ≤ décaissés/reçus).
 * Partagé Windows (CJS) — miroir logique web dinac-comptable/src/lib/projet-fonds.ts.
 */

function roundMoney(n) {
  return Math.round(Number(n || 0) * 100) / 100;
}

function isCompteFondsRecus(numero) {
  const n = String(numero || "");
  if (/^702/.test(n)) return false;
  return /^(101|161|162|163|164|165|462|463|464|701|751|707)/.test(n);
}

function isCompteFondsUtilises(classe) {
  const c = Number(classe);
  return c === 2 || c === 6;
}

function isCompteQuotePartFonds(numero) {
  return /^702/.test(String(numero || ""));
}

function pieceToucheQuotePart(lignes, comptesById) {
  return (lignes || []).some((l) => {
    const meta = comptesById.get(l.compte_id || l.compteId || l.compte_id);
    return isCompteQuotePartFonds(l.numero || (meta && meta.numero) || "");
  });
}

function montantCv(debit, credit, taux) {
  const t = Number(taux);
  const rate = t && t > 0 ? t : 1;
  return {
    d: roundMoney(Number(debit || 0) * rate),
    c: roundMoney(Number(credit || 0) * rate),
  };
}

/**
 * @param {Array} ecritures — avec lignes[]
 * @param {Array} comptes
 * @param {string|null} exerciceId
 */
function getSoldesFondsParProjetsLocal(ecritures, comptes, exerciceId) {
  const byCompte = new Map((comptes || []).map((c) => [c.id, c]));
  const byId = {};

  function ensure(id) {
    if (!byId[id]) {
      byId[id] = {
        axeId: id,
        fondsDecaisses: 0,
        fondsUtilises: 0,
        fondsDisponible: 0,
        sourceDecaisses: "aucun",
        devise: "CDF",
      };
    }
    return byId[id];
  }

  for (const e of ecritures || []) {
    if (exerciceId && e.exercice_id && e.exercice_id !== exerciceId) continue;
    const quotePart = pieceToucheQuotePart(e.lignes, byCompte);
    for (const l of e.lignes || []) {
      const axe = l.axe_projet_id || e.axe_projet_id;
      if (!axe) continue;
      const compte = byCompte.get(l.compte_id || l.compteId);
      if (!compte || compte.actif === false) continue;
      const { d, c } = montantCv(l.debit, l.credit, l.taux_cdf);
      const s = ensure(axe);
      if (isCompteFondsRecus(compte.numero)) {
        if (quotePart) continue;
        s.fondsDecaisses = roundMoney(s.fondsDecaisses + (c - d));
        if (s.fondsDecaisses !== 0) s.sourceDecaisses = "ecritures";
      } else if (isCompteFondsUtilises(compte.classe)) {
        s.fondsUtilises = roundMoney(s.fondsUtilises + (d - c));
      }
    }
  }

  for (const s of Object.values(byId)) {
    s.fondsDecaisses = roundMoney(Math.max(0, s.fondsDecaisses));
    s.fondsUtilises = roundMoney(s.fondsUtilises);
    s.fondsDisponible = roundMoney(s.fondsDecaisses - s.fondsUtilises);
    if (s.fondsDecaisses > 0) s.sourceDecaisses = "ecritures";
  }
  return byId;
}

function impactPieceFondsProjet(lignes, comptesById, axeProjetIdGlobal) {
  const out = {};
  function ensure(id) {
    if (!out[id]) out[id] = { deltaRecus: 0, deltaUtilises: 0 };
    return out[id];
  }
  const quotePart = pieceToucheQuotePart(lignes, comptesById);
  for (const l of lignes || []) {
    const axe = l.axeProjetId || l.axe_projet_id || axeProjetIdGlobal || null;
    if (!axe) continue;
    const meta = comptesById.get(l.compteId || l.compte_id);
    const numero = l.numero || (meta && meta.numero) || "";
    const classe =
      l.classe != null
        ? Number(l.classe)
        : Number((meta && meta.classe) || 0);
    const { d, c } = montantCv(l.debit, l.credit, l.taux_cdf);
    const s = ensure(axe);
    if (isCompteFondsRecus(numero)) {
      if (quotePart) continue;
      s.deltaRecus = roundMoney(s.deltaRecus + (c - d));
    } else if (isCompteFondsUtilises(classe)) {
      s.deltaUtilises = roundMoney(s.deltaUtilises + (d - c));
    }
  }
  return out;
}

function messageFondsProjetInsuffisants(d) {
  return (
    `Fonds projet insuffisants : disponibles ne peuvent pas être négatifs. ` +
    `Reçus (décaissés) ${Number(d.fondsDecaisses).toFixed(2)} CDF, ` +
    `déjà utilisés ${roundMoney(d.fondsUtilises - d.pieceUtilises).toFixed(2)} CDF, ` +
    `cette pièce +${Number(d.pieceUtilises).toFixed(2)} CDF ` +
    `(manque ${Number(d.manque).toFixed(2)} CDF). ` +
    `Saisir d’abord un reçu de fonds (ex. D banque/caisse · C 101000 / 162000 / 462000 / 701000) avec l’axe projet.`
  );
}

function controlerFondsProjetApresPiece(opts) {
  const soldesAvant = opts.soldesAvant || {};
  const impact = opts.impact || {};
  for (const [axeId, delta] of Object.entries(impact)) {
    if (!(delta.deltaUtilises > 0.009)) continue;
    const avant = soldesAvant[axeId];
    const recus = roundMoney(
      Math.max(0, Number((avant && avant.fondsDecaisses) || 0) + delta.deltaRecus)
    );
    const utilises = roundMoney(
      Number((avant && avant.fondsUtilises) || 0) + delta.deltaUtilises
    );
    if (utilises <= recus + 0.009) continue;
    return {
      ok: false,
      detail: {
        code: "FONDS_PROJET_INSUFFISANTS",
        axeProjetId: axeId,
        fondsDecaisses: recus,
        fondsUtilises: utilises,
        pieceUtilises: roundMoney(delta.deltaUtilises),
        manque: roundMoney(utilises - recus),
      },
    };
  }
  return { ok: true };
}

/**
 * Contrôle complet avant enregistrement local.
 */
function controlerFondsProjetPourSaisie(opts) {
  const comptes = opts.comptes || [];
  const comptesById = new Map(comptes.map((c) => [c.id, c]));
  const impact = impactPieceFondsProjet(
    opts.lignes || [],
    comptesById,
    opts.axeProjetId || null
  );
  if (!Object.keys(impact).length) return { ok: true };
  const soldesAvant = getSoldesFondsParProjetsLocal(
    opts.ecritures || [],
    comptes,
    opts.exerciceId || null
  );
  return controlerFondsProjetApresPiece({ soldesAvant, impact });
}

module.exports = {
  roundMoney,
  isCompteFondsRecus,
  isCompteFondsUtilises,
  isCompteQuotePartFonds,
  getSoldesFondsParProjetsLocal,
  impactPieceFondsProjet,
  controlerFondsProjetApresPiece,
  controlerFondsProjetPourSaisie,
  messageFondsProjetInsuffisants,
};
