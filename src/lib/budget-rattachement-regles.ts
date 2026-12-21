/**
 * Rattachement des pièces déjà saisies : une seule ligne du budget du projet,
 * d’après les comptes déjà comptabilisés. Aucune ligne n’est inventée.
 */

export type LigneBudgetRattachement = {
  id: string;
  code: string;
  compte_prefixe: string;
  axe_projet_id: string | null;
  actif?: boolean;
};

export type ChoixLigneBudget =
  | { ok: true; ligneId: string; code: string }
  | { ok: false; raison: string };

function prefixeLePlusLong(
  numero: string,
  lignes: LigneBudgetRattachement[]
): LigneBudgetRattachement | null {
  let meilleure: LigneBudgetRattachement | null = null;
  for (const ligne of lignes) {
    const pref = String(ligne.compte_prefixe || "").trim();
    if (!pref || !numero.startsWith(pref)) continue;
    if (
      !meilleure ||
      pref.length > String(meilleure.compte_prefixe || "").trim().length
    ) {
      meilleure = ligne;
    }
  }
  return meilleure;
}

export function choisirLigneBudgetPourPiece(opts: {
  projetId: string | null | undefined;
  comptes: string[];
  lignesBudget: LigneBudgetRattachement[];
}): ChoixLigneBudget {
  const projetId = String(opts.projetId || "").trim();
  if (!projetId) {
    return { ok: false, raison: "La pièce n’a pas de projet unique." };
  }
  const lignesProjet = opts.lignesBudget.filter(
    (l) => l.actif !== false && String(l.axe_projet_id || "") === projetId
  );
  if (!lignesProjet.length) {
    return {
      ok: false,
      raison: "Le projet n’a aucune ligne budgétaire déjà définie.",
    };
  }
  const choisies = new Map<string, LigneBudgetRattachement>();
  for (const brut of opts.comptes) {
    const numero = String(brut || "").trim();
    if (!numero) continue;
    const ligne = prefixeLePlusLong(numero, lignesProjet);
    if (ligne) choisies.set(ligne.id, ligne);
  }
  if (choisies.size === 0) {
    return {
      ok: false,
      raison:
        "Aucun compte de la pièce ne correspond à une ligne déjà définie du budget du projet.",
    };
  }
  if (choisies.size > 1) {
    const codes = [...choisies.values()].map((l) => l.code).sort();
    return {
      ok: false,
      raison: `Plusieurs lignes du budget correspondent (${codes.join(", ")}). Aucun rattachement forcé.`,
    };
  }
  const unique = [...choisies.values()][0];
  return { ok: true, ligneId: unique.id, code: unique.code };
}
