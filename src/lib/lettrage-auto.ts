/** Lettrage automatique des tiers : compensation dans la même devise native. */

import { normalizeDevise, roundMoney, type DeviseCode } from "./currency";

export const SEUIL_ECART_DEFAUT = 1;
export const COMPTE_ECART_CHARGE = "651000";
export const COMPTE_ECART_PRODUIT = "707000";

export type MouvementLettrage = {
  ligneId: string;
  date: string;
  debit: number | string;
  credit: number | string;
  devise?: string | null;
  lettrage?: string | null;
  libelle?: string | null;
  numero?: number | null;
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

function ouvert(m: MouvementLettrage): LigneOuverte | null {
  if (String(m.lettrage || "").trim()) return null;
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

export function proposerLettrageAuto(
  mouvements: MouvementLettrage[],
  opts?: { seuilEcart?: number; codesUtilises?: string[] }
): ResultatLettrageAuto {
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
    .map(ouvert)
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
  return { groupes, seuilEcart: seuil };
}

export function analyserSelectionLettrage(
  mouvements: MouvementLettrage[],
  ligneIds: string[],
  seuilEcart = SEUIL_ECART_DEFAUT
): GroupeLettrage[] {
  const ids = new Set(ligneIds);
  const choisis = mouvements.filter((m) => ids.has(m.ligneId));
  const groupes: GroupeLettrage[] = [];
  for (const devise of ["CDF", "USD"] as DeviseCode[]) {
    const lignes = choisis
      .map(ouvert)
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
