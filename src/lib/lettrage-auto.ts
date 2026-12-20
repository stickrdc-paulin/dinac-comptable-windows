/** Lettrage automatique : compensation dans la même devise native.
 *  Sur un compte général, les remises à zéro de trésorerie restent lettrables.
 *  Sur un tiers, elles restent écartées si elles n’ont pas de lien de tiers. */

import { normalizeDevise, roundMoney, type DeviseCode } from "./currency";

export const SEUIL_ECART_DEFAUT = 1;
export const COMPTE_ECART_CHARGE = "651000";
export const COMPTE_ECART_PRODUIT = "707000";

/** Date d’écriture d’écart : dernier mouvement, ramenée dans l’exercice ouvert. */
export function dateEcartDansExercice(
  datesMouvements: string[],
  dateDebut: string,
  dateFin: string,
  aujourdhui = new Date().toISOString().slice(0, 10)
): string {
  const triees = datesMouvements
    .map((d) => String(d || "").slice(0, 10))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  let date = triees.at(-1) || aujourdhui;
  if (date < dateDebut) date = dateDebut;
  if (date > dateFin) date = dateFin;
  return date;
}

export type MouvementLettrage = {
  ligneId: string;
  date: string;
  debit: number | string;
  credit: number | string;
  devise?: string | null;
  lettrage?: string | null;
  libelle?: string | null;
  libellePiece?: string | null;
  piece?: string | null;
  numero?: number | null;
  tiersId?: string | null;
};

export type MouvementEcarte = {
  ligneId: string;
  motif: string;
};

export type SensEcart = "charge" | "produit";

export type PropositionEcart = {
  montant: number;
  devise: DeviseCode;
  sens: SensEcart;
  compteEcart: string;
  libelle: string;
};

export type GroupeLettrage = {
  code: string;
  devise: DeviseCode;
  ligneIds: string[];
  debit: number;
  credit: number;
  equilibre: boolean;
  ecart: number;
  ecritureEcart: PropositionEcart | null;
};

export type ResultatLettrageAuto = {
  groupes: GroupeLettrage[];
  seuilEcart: number;
  ecartes: MouvementEcarte[];
};

export type ResultatPreLettrage = {
  groupes: GroupeLettrage[];
  seuilEcart: number;
  ecartes: MouvementEcarte[];
};

type LigneOuverte = {
  ligneId: string;
  date: string;
  debit: number;
  credit: number;
  montant: number;
  sens: "debit" | "credit";
  devise: DeviseCode;
  numero: number;
};

export function texteMouvement(m: MouvementLettrage): string {
  return `${m.piece || ""} ${m.libellePiece || ""} ${m.libelle || ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Remise à zéro de trésorerie ou sa contrepassation, hors vrai mouvement de tiers. */
export function estRemiseAZeroTresorerie(m: MouvementLettrage): boolean {
  const t = texteMouvement(m);
  return (
    t.includes("reset-tresorerie") ||
    t.includes("cp-reset") ||
    t.includes("remise a zero tresorerie") ||
    t.includes("contrepass reset")
  );
}

export function estMouvementTiersALettrer(m: MouvementLettrage): boolean {
  if (!estRemiseAZeroTresorerie(m)) return true;
  return Boolean(String(m.tiersId || "").trim());
}

export function motifEcartement(m: MouvementLettrage): string | null {
  if (estMouvementTiersALettrer(m)) return null;
  return "Remise à zéro de trésorerie ou contrepassation, sans lien de tiers : ce n’est pas un mouvement du tiers à lettrer.";
}

export function codePreLettrage(code: string): string {
  return String(code || "")
    .trim()
    .toLowerCase()
    .slice(0, 12);
}

export function estCodePreLettrage(code: string | null | undefined): boolean {
  const c = String(code || "").trim();
  return Boolean(c) && c === c.toLowerCase() && c !== c.toUpperCase();
}

export function mouvementLettrageDepuisLigne(m: {
  ligne_id: string;
  date_ecriture: string;
  debit: string | number;
  credit: string | number;
  devise?: string | null;
  lettrage?: string | null;
  libelle?: string | null;
  libelle_piece?: string | null;
  piece?: string | null;
  numero_ecriture?: number | null;
  tiers_id?: string | null;
}): MouvementLettrage {
  return {
    ligneId: m.ligne_id,
    date: m.date_ecriture,
    debit: m.debit,
    credit: m.credit,
    devise: m.devise,
    lettrage: m.lettrage,
    libelle: m.libelle,
    libellePiece: m.libelle_piece,
    piece: m.piece,
    numero: m.numero_ecriture,
    tiersId: m.tiers_id,
  };
}

function ouvert(m: MouvementLettrage, compteGeneral = false): LigneOuverte | null {
  if (String(m.lettrage || "").trim()) return null;
  if (!compteGeneral && !estMouvementTiersALettrer(m)) return null;
  const debit = roundMoney(Number(m.debit || 0));
  const credit = roundMoney(Number(m.credit || 0));
  if (debit > 0.009 && credit > 0.009) return null;
  if (debit <= 0.009 && credit <= 0.009) return null;
  return {
    ligneId: m.ligneId,
    date: String(m.date || ""),
    debit,
    credit,
    montant: debit > 0.009 ? debit : credit,
    sens: debit > 0.009 ? "debit" : "credit",
    devise: normalizeDevise(m.devise),
    numero: Number(m.numero || 0),
  };
}

function comparerLignes(a: LigneOuverte, b: LigneOuverte): number {
  const d = a.date.localeCompare(b.date);
  if (d !== 0) return d;
  if (a.numero !== b.numero) return a.numero - b.numero;
  return a.ligneId.localeCompare(b.ligneId);
}

function totaux(lignes: LigneOuverte[]): { debit: number; credit: number } {
  return {
    debit: roundMoney(lignes.reduce((s, l) => s + l.debit, 0)),
    credit: roundMoney(lignes.reduce((s, l) => s + l.credit, 0)),
  };
}

function prochainCode(utilises: Set<string>): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (let n = 1; n <= 3; n++) {
    const max = alphabet.length ** n;
    for (let i = 0; i < max; i++) {
      let x = i;
      let code = "";
      for (let k = 0; k < n; k++) {
        code = alphabet[x % alphabet.length] + code;
        x = Math.floor(x / alphabet.length);
      }
      if (!utilises.has(code)) {
        utilises.add(code);
        return code;
      }
    }
  }
  const fallback = `L${utilises.size + 1}`;
  utilises.add(fallback);
  return fallback;
}

function sousEnsemble(
  lignes: LigneOuverte[],
  cible: number
): LigneOuverte[] | null {
  if (lignes.length === 0 || lignes.length > 12) return null;
  const cibleC = Math.round(cible * 100);
  const n = lignes.length;
  const limite = 1 << n;
  let meilleur: LigneOuverte[] | null = null;
  for (let masque = 1; masque < limite; masque++) {
    let somme = 0;
    const pris: LigneOuverte[] = [];
    for (let i = 0; i < n; i++) {
      if (masque & (1 << i)) {
        somme += Math.round(lignes[i].montant * 100);
        pris.push(lignes[i]);
      }
    }
    if (somme === cibleC) {
      if (!meilleur || pris.length < meilleur.length) meilleur = pris;
    }
  }
  return meilleur;
}

function propositionEcart(
  debit: number,
  credit: number,
  devise: DeviseCode
): PropositionEcart {
  const ecart = roundMoney(debit - credit);
  const montant = roundMoney(Math.abs(ecart));
  if (ecart > 0) {
    return {
      montant,
      devise,
      sens: "charge",
      compteEcart: COMPTE_ECART_CHARGE,
      libelle: `Écart de règlement ${montant.toFixed(2)} ${devise} — charge`,
    };
  }
  return {
    montant,
    devise,
    sens: "produit",
    compteEcart: COMPTE_ECART_PRODUIT,
    libelle: `Écart de règlement ${montant.toFixed(2)} ${devise} — produit`,
  };
}

function groupeDepuis(
  lignes: LigneOuverte[],
  code: string,
  seuil: number
): GroupeLettrage | null {
  if (lignes.length < 2) return null;
  const { debit, credit } = totaux(lignes);
  if (debit <= 0.009 || credit <= 0.009) return null;
  const ecart = roundMoney(debit - credit);
  const abs = Math.abs(ecart);
  const equilibre = abs < 0.005;
  if (!equilibre && abs - seuil > 0.005) return null;
  const devise = lignes[0].devise;
  return {
    code,
    devise,
    ligneIds: lignes.map((l) => l.ligneId),
    debit,
    credit,
    equilibre,
    ecart,
    ecritureEcart: equilibre ? null : propositionEcart(debit, credit, devise),
  };
}

function retirer(source: LigneOuverte[], pris: LigneOuverte[]): LigneOuverte[] {
  const ids = new Set(pris.map((l) => l.ligneId));
  return source.filter((l) => !ids.has(l.ligneId));
}

function proposerDevise(
  lignes: LigneOuverte[],
  seuil: number,
  codes: Set<string>
): GroupeLettrage[] {
  const groupes: GroupeLettrage[] = [];
  let debits = lignes.filter((l) => l.sens === "debit").sort(comparerLignes);
  let credits = lignes.filter((l) => l.sens === "credit").sort(comparerLignes);

  for (const d of [...debits]) {
    const j = credits.findIndex((c) => Math.abs(c.montant - d.montant) < 0.005);
    if (j < 0) continue;
    const c = credits[j];
    const g = groupeDepuis([d, c], prochainCode(codes), seuil);
    if (!g) continue;
    groupes.push(g);
    debits = retirer(debits, [d]);
    credits = retirer(credits, [c]);
  }

  for (const d of [...debits]) {
    const sous = sousEnsemble(credits, d.montant);
    if (!sous) continue;
    const g = groupeDepuis([d, ...sous], prochainCode(codes), seuil);
    if (!g) continue;
    groupes.push(g);
    debits = retirer(debits, [d]);
    credits = retirer(credits, sous);
  }

  for (const c of [...credits]) {
    const sous = sousEnsemble(debits, c.montant);
    if (!sous) continue;
    const g = groupeDepuis([c, ...sous], prochainCode(codes), seuil);
    if (!g) continue;
    groupes.push(g);
    credits = retirer(credits, [c]);
    debits = retirer(debits, sous);
  }

  const reste = [...debits, ...credits];
  if (reste.length >= 2) {
    const { debit, credit } = totaux(reste);
    const gap = Math.abs(roundMoney(debit - credit));
    if (debit > 0.009 && credit > 0.009 && gap < 0.005) {
      const g = groupeDepuis(reste, prochainCode(codes), seuil);
      if (g) groupes.push(g);
      return groupes;
    }
  }

  for (const d of [...debits]) {
    let meilleur: LigneOuverte | null = null;
    let meilleurGap = Number.POSITIVE_INFINITY;
    for (const c of credits) {
      const gap = Math.abs(roundMoney(d.montant - c.montant));
      if (gap < 0.005 || gap - seuil > 0.005) continue;
      if (gap < meilleurGap) {
        meilleur = c;
        meilleurGap = gap;
      }
    }
    if (!meilleur) continue;
    const g = groupeDepuis([d, meilleur], prochainCode(codes), seuil);
    if (!g) continue;
    groupes.push(g);
    debits = retirer(debits, [d]);
    credits = retirer(credits, [meilleur]);
  }

  return groupes;
}

function mouvementsEcartes(
  mouvements: MouvementLettrage[],
  compteGeneral = false
): MouvementEcarte[] {
  if (compteGeneral) return [];
  return mouvements
    .filter((m) => !String(m.lettrage || "").trim())
    .map((m) => {
      const motif = motifEcartement(m);
      return motif ? { ligneId: m.ligneId, motif } : null;
    })
    .filter((x): x is MouvementEcarte => x != null);
}

function proposerGroupes(
  mouvements: MouvementLettrage[],
  opts: {
    seuilEcart?: number;
    codesUtilises?: string[];
    minuscules?: boolean;
    compteGeneral?: boolean;
  }
): { groupes: GroupeLettrage[]; seuilEcart: number } {
  const seuil = roundMoney(
    opts?.seuilEcart == null ? SEUIL_ECART_DEFAUT : Number(opts.seuilEcart)
  );
  const codes = new Set(
    (opts?.codesUtilises || [])
      .map((c) => String(c || "").trim().toUpperCase())
      .filter(Boolean)
  );
  for (const m of mouvements) {
    const code = String(m.lettrage || "").trim().toUpperCase();
    if (code) codes.add(code);
  }
  const ouverts = mouvements
    .map((m) => ouvert(m, Boolean(opts.compteGeneral)))
    .filter((l): l is LigneOuverte => l != null);
  const groupes: GroupeLettrage[] = [];
  for (const devise of ["CDF", "USD"] as DeviseCode[]) {
    groupes.push(
      ...proposerDevise(
        ouverts.filter((l) => l.devise === devise),
        Number.isFinite(seuil) && seuil >= 0 ? seuil : SEUIL_ECART_DEFAUT,
        codes
      )
    );
  }
  if (opts.minuscules) {
    return {
      groupes: groupes.map((g) => ({ ...g, code: codePreLettrage(g.code) })),
      seuilEcart: seuil,
    };
  }
  return { groupes, seuilEcart: seuil };
}

export function proposerLettrageAuto(
  mouvements: MouvementLettrage[],
  opts?: { seuilEcart?: number; codesUtilises?: string[]; compteGeneral?: boolean }
): ResultatLettrageAuto {
  const r = proposerGroupes(mouvements, opts || {});
  return { ...r, ecartes: mouvementsEcartes(mouvements, Boolean(opts?.compteGeneral)) };
}

export function proposerPreLettrage(
  mouvements: MouvementLettrage[],
  opts?: { seuilEcart?: number; codesUtilises?: string[]; compteGeneral?: boolean }
): ResultatPreLettrage {
  const r = proposerGroupes(mouvements, { ...(opts || {}), minuscules: true });
  return {
    ...r,
    ecartes: mouvementsEcartes(mouvements, Boolean(opts?.compteGeneral)),
  };
}

export function analyserSelectionLettrage(
  mouvements: MouvementLettrage[],
  ligneIds: string[],
  seuilEcart = SEUIL_ECART_DEFAUT,
  compteGeneral = false
): GroupeLettrage[] {
  const ids = new Set(ligneIds);
  const choisis = mouvements.filter((m) => ids.has(m.ligneId));
  const groupes: GroupeLettrage[] = [];
  for (const devise of ["CDF", "USD"] as DeviseCode[]) {
    const lignes = choisis
      .map((m) => ouvert(m, compteGeneral))
      .filter((l): l is LigneOuverte => l != null && l.devise === devise);
    const g = groupeDepuis(lignes, "SEL", seuilEcart);
    if (g) groupes.push(g);
    else if (lignes.length >= 2) {
      const { debit, credit } = totaux(lignes);
      if (debit > 0.009 && credit > 0.009) {
        groupes.push({
          code: "SEL",
          devise,
          ligneIds: lignes.map((l) => l.ligneId),
          debit,
          credit,
          equilibre: false,
          ecart: roundMoney(debit - credit),
          ecritureEcart: null,
        });
      }
    }
  }
  return groupes;
}
