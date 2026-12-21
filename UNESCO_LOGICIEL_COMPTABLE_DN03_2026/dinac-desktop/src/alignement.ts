/** Alignement Windows 0.1.80 : la ligne budgétaire est obligatoire à la saisie, comme le projet. Le libellé reste manuel. Un dépassement alerte sans bloquer. */

export const LIBELLES_JOURNAUX: Record<string, string> = {
  BQ: "Banque",
  CA: "Caisse",
  MM: "Mobile Money",
  OD: "Opérations diverses",
  AN: "Reports à-nouveaux",
  AC: "Sorties de trésorerie",
  VE: "Entrées de trésorerie",
  TR: "Trésorerie",
};

const ORDRE_JOURNAUX = ["BQ", "CA", "MM", "OD", "AN"] as const;
const HORS_PORTE = new Set(["VE", "AC", "TR"]);

export function codeJournal(code: string): string {
  return String(code || "")
    .trim()
    .toUpperCase();
}

export function journalSaisieDepuisCode(code: string): string {
  const c = codeJournal(code);
  if (c === "ET") return "VE";
  if (c === "ST") return "AC";
  if (c === "OI") return "TR";
  return c;
}

export function libelleJournalAffiche(code: string, libelle?: string): string {
  const c = journalSaisieDepuisCode(code);
  const nom = String(libelle || "").trim();
  if ((c === "VE" || c === "AC") && (!nom || /ventes|achats/i.test(nom))) {
    return LIBELLES_JOURNAUX[c] || nom || c;
  }
  if (nom && !/^(ventes|achats|ventes \(legacy\))$/i.test(nom)) return nom;
  return LIBELLES_JOURNAUX[c] || nom || c;
}

export function codeJournalAffiche(code: string): string {
  return journalSaisieDepuisCode(code);
}

export function journalLibelleAvecCode(code: string, libelle?: string): string {
  return `${codeJournalAffiche(code)} · ${libelleJournalAffiche(code, libelle)}`;
}

export function journauxVisiblesSaisie(
  journaux: { code: string; libelle?: string }[]
): { code: string; libelle: string }[] {
  const vus = new Set<string>();
  const visibles: { code: string; libelle: string }[] = [];
  for (const journal of journaux) {
    const code = codeJournal(journal.code);
    if (!code || HORS_PORTE.has(code) || vus.has(code)) continue;
    vus.add(code);
    visibles.push({ code, libelle: libelleJournalAffiche(code, journal.libelle) });
  }
  const rang = (code: string) => {
    const i = (ORDRE_JOURNAUX as readonly string[]).indexOf(code);
    return i >= 0 ? i : 100;
  };
  return visibles.sort((a, b) => rang(a.code) - rang(b.code) || a.code.localeCompare(b.code));
}

/** Consultation : journaux déjà présents, y compris ceux qui portent des pièces historiques. */
export function journauxVisiblesConsultation(
  journaux: { code: string; libelle?: string }[]
): { code: string; libelle: string }[] {
  const vus = new Set<string>();
  const visibles: { code: string; libelle: string }[] = [];
  for (const journal of journaux) {
    const code = codeJournal(journal.code);
    if (!code || code === "TR" || vus.has(code)) continue;
    vus.add(code);
    visibles.push({ code, libelle: libelleJournalAffiche(code, journal.libelle) });
  }
  const rang = (code: string) => {
    const i = (ORDRE_JOURNAUX as readonly string[]).indexOf(code);
    return i >= 0 ? i : 100;
  };
  return visibles.sort((a, b) => rang(a.code) - rang(b.code) || a.code.localeCompare(b.code));
}

export type DroitsJournauxLocaux = {
  restreint?: boolean;
  journaux?: string[];
} | null;

/** Droits connus : ordonnateur, ou dernière lecture locale / serveur. */
export function droitsJournauxCharges(
  droits: DroitsJournauxLocaux,
  role?: string
): boolean {
  return role === "administrateur" || Boolean(droits);
}

/** Journaux encore ouverts au compte. L’ordonnateur n’est pas restreint. */
export function journauxAutorisesSaisie(
  journaux: { code: string; libelle?: string }[],
  droits: DroitsJournauxLocaux,
  role?: string
): { code: string; libelle: string }[] {
  const visibles = journauxVisiblesSaisie(journaux).filter(
    (j) => j.code !== "AN" || role === "administrateur" || role === "validateur"
  );
  if (role === "administrateur") return visibles;
  if (!droits) return [];
  if (!droits.restreint) return visibles;
  const ouverts = new Set<string>();
  for (const brut of droits.journaux || []) {
    const code = journalSaisieDepuisCode(brut);
    if (code === "TR" || code === "VE" || code === "AC") {
      ouverts.add("BQ");
      ouverts.add("CA");
      ouverts.add("MM");
    } else if (code) {
      ouverts.add(code);
    }
  }
  return visibles.filter((j) => ouverts.has(codeJournal(j.code)));
}

export function journalPorteOuvert(
  porte: string,
  droits: DroitsJournauxLocaux,
  role?: string
): boolean {
  if (role === "administrateur") return true;
  if (!droits) return false;
  if (!droits.restreint) return true;
  const porteSaisie = porte === "ACHAT" ? "DIVERSES" : porteSaisieDepuisCode(porte);
  const ouverts = new Set<string>();
  for (const brut of droits.journaux || []) {
    const code = journalSaisieDepuisCode(brut);
    if (code === "TR" || code === "VE" || code === "AC") {
      ouverts.add("BQ");
      ouverts.add("CA");
      ouverts.add("MM");
    } else if (code) {
      ouverts.add(code);
    }
  }
  if (porteSaisie === "ENTREE" || porteSaisie === "SORTIE") {
    return ouverts.has("BQ") || ouverts.has("CA") || ouverts.has("MM");
  }
  if (porteSaisie === "DIVERSES") return ouverts.has("OD");
  if (porteSaisie === "REPORT") return ouverts.has("AN");
  return ouverts.has(journalSaisieDepuisCode(porte));
}

export function journalEnregistrementTreso(numeroCompte: string): "BQ" | "CA" | "MM" | null {
  const n = String(numeroCompte || "");
  if (n.startsWith("52")) return "BQ";
  if (n.startsWith("53")) return "CA";
  if (n.startsWith("57")) return "MM";
  return null;
}

export type PorteSaisie = "ENTREE" | "SORTIE" | "DIVERSES" | "REPORT";

export const PORTES_SAISIE: { id: PorteSaisie; label: string; aide: string }[] = [
  { id: "ENTREE", label: "Entrée", aide: "Réception de fonds. Contrepartie hors trésorerie, puis banque, caisse ou mobile money." },
  { id: "SORTIE", label: "Sortie", aide: "Paiement. Compte à payer, puis banque, caisse ou mobile money." },
  { id: "DIVERSES", label: "Diverses", aide: "Opération diverse. Les comptes restent ceux du plan autorisé." },
  { id: "REPORT", label: "Report", aide: "Reports à-nouveaux. Réservé au Validateur." },
];

export function porteSaisieDepuisCode(code: string): PorteSaisie | "" {
  const c = codeJournal(code);
  if (c === "ENTREE" || c === "ET" || c === "VE") return "ENTREE";
  if (c === "SORTIE" || c === "ST" || c === "AC") return "SORTIE";
  if (c === "DIVERSES" || c === "OD") return "DIVERSES";
  if (c === "REPORT" || c === "AN") return "REPORT";
  return "";
}

export function portesSaisieVisibles(
  journauxAutorises: string[],
  role?: string
): PorteSaisie[] {
  const ouverts = new Set(journauxAutorises.map((c) => codeJournal(c)));
  const portes: PorteSaisie[] = [];
  if (ouverts.has("BQ") || ouverts.has("CA") || ouverts.has("MM")) portes.push("ENTREE", "SORTIE");
  if (ouverts.has("OD")) portes.push("DIVERSES");
  if ((role === "validateur" || role === "administrateur") && ouverts.has("AN")) portes.push("REPORT");
  return portes;
}

export function compteChargeOuImmoAchat(compte: { numero?: string; classe?: number }): boolean {
  const classe = Number(compte.classe || String(compte.numero || "0")[0] || 0);
  return classe === 2 || classe === 6;
}

export function compteFournisseurAchat(compte: { numero?: string }): boolean {
  const n = String(compte.numero || "");
  return n.startsWith("401") || n.startsWith("404");
}

export function compteAutorisePorte(
  compte: { numero?: string; classe?: number },
  porte: string
): boolean {
  const p = porteSaisieDepuisCode(porte);
  if (!p || p === "DIVERSES" || p === "REPORT") return true;
  const n = String(compte.numero || "");
  const classe = Number(compte.classe || n[0] || 0);
  if (classe === 5) return /^(52|53|57)/.test(n);
  if (n === "478100" || n === "478200" || n === "676000" || n === "776000" || /^702/.test(n)) return false;
  if (p === "ENTREE") return classe === 1 || classe === 4 || classe === 7;
  return classe === 1 || classe === 4 || classe === 6;
}

export function journalPourEnregistrement(
  porte: string,
  numeroDebit: string,
  numeroCredit: string,
  journaux: { code: string }[]
): string {
  if (porte === "ACHAT") return "OD";
  const porteSaisie = porteSaisieDepuisCode(porte);
  if (porteSaisie === "DIVERSES") return "OD";
  if (porteSaisie === "REPORT") return "AN";
  const p = porteSaisie === "ENTREE" || porteSaisie === "SORTIE" ? "TR" : journalSaisieDepuisCode(porte);
  if (p !== "TR") return p || "OD";
  const choisi =
    journalEnregistrementTreso(numeroDebit) ||
    journalEnregistrementTreso(numeroCredit) ||
    "BQ";
  if (journaux.some((j) => codeJournal(j.code) === choisi)) return choisi;
  const fallback = journaux.find((j) =>
    ["BQ", "CA", "MM", "TR"].includes(codeJournal(j.code))
  );
  return fallback ? codeJournal(fallback.code) : choisi;
}

export function piecesDuPorte(
  ecritures: any[],
  journaux: { id: string; code: string }[],
  porte: string
): any[] {
  const ids = new Set(
    journaux
      .filter((j) => journalSaisieDepuisCode(j.code) === journalSaisieDepuisCode(porte))
      .map((j) => j.id)
  );
  return ecritures.filter((e) => {
    if (e.journal_id && ids.has(e.journal_id)) return true;
    return journalSaisieDepuisCode(String(e.journal_code || "")) === journalSaisieDepuisCode(porte);
  });
}

export type SensTri = "asc" | "desc";
export type TriTable = { col: number; sens: SensTri };

const triMemoire = new Map<string, TriTable>();

function rangDevise(devise: string): number {
  return String(devise || "").toUpperCase() === "USD" ? 1 : 0;
}

function deviseDepuisTexte(valeur: string): "CDF" | "USD" | null {
  if (/\busd\b/i.test(valeur)) return "USD";
  if (/\bcdf\b/i.test(valeur)) return "CDF";
  return null;
}

function nombreDepuisTexte(valeur: string): number | null {
  const brut = valeur
    .replace(/\u00a0/g, " ")
    .replace(/\s/g, "")
    .replace(",", ".")
    .replace(/[^\d.+-]/g, "");
  if (!brut || brut === "-" || brut === "." || brut === "+") return null;
  const n = Number(brut);
  return Number.isFinite(n) ? n : null;
}

function dateDepuisTexte(valeur: string): string | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(valeur);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const fr = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(valeur);
  if (fr) return `${fr[3]}-${fr[2]}-${fr[1]}`;
  return null;
}

export function comparerCellules(a: string, b: string): number {
  const da = deviseDepuisTexte(a);
  const db = deviseDepuisTexte(b);
  const na = nombreDepuisTexte(a);
  const nb = nombreDepuisTexte(b);
  if (da && db && na != null && nb != null) {
    const rd = rangDevise(da) - rangDevise(db);
    if (rd !== 0) return rd;
    return na === nb ? 0 : na < nb ? -1 : 1;
  }
  const ta = dateDepuisTexte(a);
  const tb = dateDepuisTexte(b);
  if (ta && tb) return ta.localeCompare(tb);
  if (na != null && nb != null && /[\d]/.test(a) && /[\d]/.test(b)) {
    const seulementNombre =
      /^[\d\s.,+\-−]+(?:\s*(?:cdf|usd|%))?$/i.test(a.trim()) &&
      /^[\d\s.,+\-−]+(?:\s*(?:cdf|usd|%))?$/i.test(b.trim());
    if (seulementNombre) return na === nb ? 0 : na < nb ? -1 : 1;
  }
  return a.trim().toLocaleLowerCase("fr").localeCompare(b.trim().toLocaleLowerCase("fr"), "fr", {
    numeric: true,
    sensitivity: "base",
  });
}

function premierSens(th: Element): SensTri {
  const t = String(th.textContent || "").toLowerCase();
  if (th.classList.contains("num")) return "desc";
  if (/date|montant|débit|debit|crédit|credit|solde|n°|nb/.test(t)) return "desc";
  return "asc";
}

function trierTable(table: HTMLTableElement, col: number, sens: SensTri) {
  const tbody = table.tBodies[0];
  if (!tbody) return;
  const rows = [...tbody.rows].filter((r) => !r.classList.contains("bilan-total"));
  const totaux = [...tbody.rows].filter((r) => r.classList.contains("bilan-total"));
  const dir = sens === "asc" ? 1 : -1;
  rows.sort((ra, rb) => {
    const a = ra.cells[col]?.textContent || "";
    const b = rb.cells[col]?.textContent || "";
    return comparerCellules(a, b) * dir;
  });
  for (const r of rows) tbody.appendChild(r);
  for (const r of totaux) tbody.appendChild(r);
}

function marquerEntetes(table: HTMLTableElement, tri: TriTable | null) {
  const ths = table.tHead?.rows[0]?.cells;
  if (!ths) return;
  [...ths].forEach((th, i) => {
    th.classList.add("tri");
    const brut = (th.getAttribute("data-libelle") || th.textContent || "").replace(/\s[▲▼]$/, "");
    th.setAttribute("data-libelle", brut);
    th.textContent = tri && tri.col === i ? `${brut} ${tri.sens === "desc" ? "▼" : "▲"}` : brut;
  });
}

export function bindTableSort(root: ParentNode | null, scope: string) {
  if (!root) return;
  const tables = [...root.querySelectorAll("table")];
  tables.forEach((table, idx) => {
    const key = `${scope}:${idx}`;
    const actuel = triMemoire.get(key) || null;
    marquerEntetes(table, actuel);
    if (actuel) trierTable(table, actuel.col, actuel.sens);
    const ths = table.tHead?.rows[0]?.cells;
    if (!ths) return;
    [...ths].forEach((th, col) => {
      th.addEventListener("click", () => {
        const prev = triMemoire.get(key);
        let sens: SensTri;
        if (prev && prev.col === col) sens = prev.sens === "desc" ? "asc" : "desc";
        else sens = premierSens(th);
        const suivant = { col, sens };
        triMemoire.set(key, suivant);
        marquerEntetes(table, suivant);
        trierTable(table, col, sens);
      });
    });
  });
}

function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

function normalizeDevise(v: unknown): "CDF" | "USD" {
  return String(v || "").toUpperCase() === "USD" ? "USD" : "CDF";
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
  journal?: string | null;
};

export type GroupeLettrage = {
  code: string;
  devise: "CDF" | "USD";
  ligneIds: string[];
  debit: number;
  credit: number;
  equilibre: boolean;
  ecart: number;
};

export type ResultatLettrage = {
  groupes: GroupeLettrage[];
  ecartes: { ligneId: string; motif: string }[];
};

type LigneOuverte = {
  ligneId: string;
  date: string;
  debit: number;
  credit: number;
  montant: number;
  sens: "debit" | "credit";
  devise: "CDF" | "USD";
  numero: number;
};

function texteMouvement(m: MouvementLettrage): string {
  return `${m.piece || ""} ${m.libellePiece || ""} ${m.libelle || ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function estRemiseAZeroTresorerie(m: MouvementLettrage): boolean {
  const t = texteMouvement(m);
  return (
    t.includes("reset-tresorerie") ||
    t.includes("cp-reset") ||
    t.includes("remise a zero tresorerie") ||
    t.includes("contrepass reset")
  );
}

function estMouvementTiersALettrer(m: MouvementLettrage): boolean {
  if (!estRemiseAZeroTresorerie(m)) return true;
  return Boolean(String(m.tiersId || "").trim());
}

function motifEcartement(m: MouvementLettrage): string | null {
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

function sousEnsemble(lignes: LigneOuverte[], cible: number): LigneOuverte[] | null {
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

function groupeDepuis(lignes: LigneOuverte[], code: string, seuil: number): GroupeLettrage | null {
  if (lignes.length < 2) return null;
  const { debit, credit } = totaux(lignes);
  if (debit <= 0.009 || credit <= 0.009) return null;
  const ecart = roundMoney(debit - credit);
  const abs = Math.abs(ecart);
  const equilibre = abs < 0.005;
  if (!equilibre && abs - seuil > 0.005) return null;
  return {
    code,
    devise: lignes[0].devise,
    ligneIds: lignes.map((l) => l.ligneId),
    debit,
    credit,
    equilibre,
    ecart,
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

function proposerGroupes(
  mouvements: MouvementLettrage[],
  opts: { seuilEcart?: number; minuscules?: boolean; compteGeneral?: boolean }
): ResultatLettrage {
  const seuil = roundMoney(opts.seuilEcart == null ? 1 : Number(opts.seuilEcart));
  const codes = new Set<string>();
  for (const m of mouvements) {
    const code = String(m.lettrage || "").trim().toUpperCase();
    if (code) codes.add(code);
  }
  const ouverts = mouvements
    .map((m) => ouvert(m, Boolean(opts.compteGeneral)))
    .filter((l): l is LigneOuverte => l != null);
  const groupes: GroupeLettrage[] = [];
  for (const devise of ["CDF", "USD"] as const) {
    groupes.push(
      ...proposerDevise(
        ouverts.filter((l) => l.devise === devise),
        Number.isFinite(seuil) && seuil >= 0 ? seuil : 1,
        codes
      )
    );
  }
  const ecartes = opts.compteGeneral
    ? []
    : mouvements
        .filter((m) => !String(m.lettrage || "").trim())
        .map((m) => {
          const motif = motifEcartement(m);
          return motif ? { ligneId: m.ligneId, motif } : null;
        })
        .filter((x): x is { ligneId: string; motif: string } => x != null);
  return {
    groupes: opts.minuscules
      ? groupes.map((g) => ({ ...g, code: codePreLettrage(g.code) }))
      : groupes,
    ecartes,
  };
}

export function proposerLettrageAuto(
  mouvements: MouvementLettrage[],
  opts?: { compteGeneral?: boolean }
): ResultatLettrage {
  return proposerGroupes(mouvements, { compteGeneral: Boolean(opts?.compteGeneral) });
}

export function proposerPreLettrage(
  mouvements: MouvementLettrage[],
  opts?: { compteGeneral?: boolean }
): ResultatLettrage {
  return proposerGroupes(mouvements, {
    minuscules: true,
    compteGeneral: Boolean(opts?.compteGeneral),
  });
}

export function mouvementsTiers(snap: any, tiersId: string): MouvementLettrage[] {
  const comptes = snap.comptes || [];
  const journaux = snap.journaux || [];
  const tiers = (snap.tiers || []).find((t: { id?: string }) => t.id === tiersId);
  const compteCollectif = String(tiers?.compte_id || "").trim();
  const out: MouvementLettrage[] = [];
  for (const e of snap.ecritures || []) {
    const journal =
      e.journal_code ||
      e.journal ||
      journaux.find((j: { id: string }) => j.id === e.journal_id)?.code ||
      "";
    for (const l of e.lignes || []) {
      const tid = String(l.tiers_id || l.tiersId || "").trim();
      const compteId = String(l.compte_id || l.compteId || "").trim();
      const lieAuTiers = tid === tiersId || (!tid && compteCollectif && compteId === compteCollectif);
      if (!lieAuTiers) continue;
      const compte = comptes.find((c) => c.id === (l.compte_id || l.compteId));
      out.push({
        ligneId: String(l.id || `${e.id || ""}:${out.length}`),
        date: String(e.date_ecriture || e.date || ""),
        debit: Number(l.debit || 0),
        credit: Number(l.credit || 0),
        devise: l.devise || compte?.devise || "CDF",
        lettrage: l.lettrage || null,
        libelle: l.libelle || e.libelle || "",
        libellePiece: e.libelle || "",
        piece: e.piece || null,
        numero: e.numero || 0,
        tiersId: tid,
        journal,
      });
    }
  }
  return out;
}

export function htmlAuxiliaireLettrage(opts: {
  mouvements: MouvementLettrage[];
  groupes: GroupeLettrage[] | null;
  mode: "pre" | "auto" | null;
  ecartes: { ligneId: string; motif: string }[];
  canWrite: boolean;
  money: (n: number, devise?: string) => string;
  esc: (s: string) => string;
}): string {
  const { mouvements, groupes, mode, ecartes, canWrite, money, esc } = opts;
  const rows = mouvements
    .map((m) => {
      const montant = Number(m.debit || 0) > 0 ? Number(m.debit) : Number(m.credit);
      const devise = String(m.devise || "CDF").toUpperCase();
      const code = String(m.lettrage || "").trim();
      const etat = !code
        ? "ouvert"
        : estCodePreLettrage(code)
          ? `pré-lettrage ${esc(code)}`
          : esc(code);
      return `<tr>
        <td>${canWrite && !code ? `<input type="checkbox" class="aux-ligne" value="${esc(m.ligneId)}"/>` : ""}</td>
        <td>${esc(m.date)}</td>
        <td>${esc(libelleJournalAffiche(String(m.journal || "")))}</td>
        <td class="num">${m.numero || ""}</td>
        <td>${esc(String(m.libelle || m.libellePiece || ""))}</td>
        <td class="num">${Number(m.debit || 0) ? money(Number(m.debit), devise) : ""}</td>
        <td class="num">${Number(m.credit || 0) ? money(Number(m.credit), devise) : ""}</td>
        <td>${esc(devise)}</td>
        <td>${etat}</td>
      </tr>`;
    })
    .join("");
  const groupesHtml = (groupes || [])
    .map(
      (g) => `<tr>
        <td>${mode === "pre" ? `<input type="checkbox" class="aux-groupe" value="${esc(g.code)}" checked/>` : ""}</td>
        <td>${esc(g.code)}</td>
        <td>${esc(g.devise)}</td>
        <td class="num">${money(g.debit, g.devise)}</td>
        <td class="num">${money(g.credit, g.devise)}</td>
        <td>${g.equilibre ? "équilibré" : `écart ${money(Math.abs(g.ecart), g.devise)}`}</td>
        <td class="num">${g.ligneIds.length}</td>
      </tr>`
    )
    .join("");
  const ecartesHtml = ecartes
    .map((e) => {
      const m = mouvements.find((x) => x.ligneId === e.ligneId);
      return `<li>${esc(m?.date || "")} · ${esc(String(m?.libelle || m?.piece || e.ligneId))} — ${esc(e.motif)}</li>`;
    })
    .join("");
  return `
    <h3>Mouvements du tiers</h3>
    <p class="hint">Le lettrage rapproche les débits et crédits d’un même tiers, dans la même devise. Rien n’est écrit tant que vous ne validez pas.</p>
    <table><thead><tr><th></th><th>Date</th><th>Journal</th><th class="num">N°</th><th>Libellé</th><th class="num">Débit</th><th class="num">Crédit</th><th>Devise</th><th>Lettrage</th></tr></thead>
    <tbody>${rows || `<tr><td colspan="9">Aucun mouvement lié à ce tiers.</td></tr>`}</tbody></table>
    <div class="actions no-print">
      <button type="button" class="secondary" id="btn-pre-lettrage">Proposer le pré-lettrage</button>
      <button type="button" class="secondary" id="btn-lettrage-auto">Proposer les rapprochements</button>
      ${
        canWrite
          ? `<button type="button" class="secondary" id="btn-lettrer-manuel">Lettrer la sélection</button>
             <button type="button" id="btn-retenir-pre">Retenir le pré-lettrage coché</button>
             <button type="button" id="btn-appliquer-auto">Lettrer les rapprochements proposés</button>
             <button type="button" class="secondary" id="btn-confirmer-pre">Passer en lettrage définitif</button>`
          : `<p class="hint">Consultation seule — le lettrage reste réservé aux rôles d’écriture.</p>`
      }
    </div>
    ${
      groupes
        ? `<h3>${mode === "pre" ? "Pré-lettrage proposé" : "Rapprochements proposés"}</h3>
           <p class="hint">${
             groupes.length
               ? mode === "pre"
                 ? `${groupes.length} pré-lettrage(s) proposé(s). Ce n’est pas un lettrage définitif. Rien n’est écrit tant que vous ne retenez pas.`
                 : `${groupes.length} rapprochement(s) proposé(s). Rien n’est écrit tant que vous ne validez pas.`
               : mode === "pre"
                 ? "Aucun pré-lettrage proposé. Rien n’a été pré-lettré ni lettré."
                 : "Aucun rapprochement proposé. Rien n’a été lettré."
           }</p>
           <table><thead><tr><th></th><th>Code</th><th>Devise</th><th class="num">Débit</th><th class="num">Crédit</th><th>État</th><th class="num">Lignes</th></tr></thead>
           <tbody>${groupesHtml || `<tr><td colspan="7">Aucune proposition.</td></tr>`}</tbody></table>`
        : ""
    }
    ${ecartesHtml ? `<h3>Mouvements écartés</h3><ul>${ecartesHtml}</ul>` : ""}
  `;
}

const PREFIXE_CODE_TIERS: Record<string, string> = {
  fournisseur: "F",
  client: "C",
  agent: "A",
  prestataire: "P",
  autre: "AU",
};

/** Prochain code du type. La série est séparée. Un code déjà pris est sauté. */
export function prochainCodeTiers(
  typeTiers: string,
  fiches: { code?: string | null; type_tiers?: string | null }[]
) {
  const type = PREFIXE_CODE_TIERS[typeTiers] ? typeTiers : "autre";
  const prefixe = PREFIXE_CODE_TIERS[type];
  const pris = new Set(
    fiches.map((f) => String(f.code || "").trim().toUpperCase()).filter(Boolean)
  );
  let max = 0;
  let largeur = 3;
  const motif = new RegExp(`^${prefixe}(\\d+)$`);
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
  let code = `${prefixe}${String(suivant).padStart(largeur, "0")}`;
  while (pris.has(code)) {
    suivant += 1;
    code = `${prefixe}${String(suivant).padStart(largeur, "0")}`;
  }
  return code;
}

export type TypeLigneBudget = "ressource" | "depense";

export function estCompteFondsOuSubvention(numero: string): boolean {
  const n = String(numero || "").trim();
  if (!n || /^702/.test(n)) return false;
  return /^(101|161|162|163|164|165|462|463|464|701|707|751)/.test(n);
}

export function harmoniserPrefixeBudget(prefixe: string | null | undefined): string {
  const p = String(prefixe || "").trim();
  if (/^421?/.test(p) || p === "42") return "641";
  return p;
}

function estPrefixeFondsRessource(prefixe: string): boolean {
  return /^(101|161|162|163|164|165|462|463|464)/.test(prefixe);
}

/** Type déduit du compte OHADA : fonds et classe 7 = Ressource ; classes 2, 6, 8 = Dépense. */
export function typeLigneDepuisCompte(
  prefixe: string | null | undefined
): TypeLigneBudget | null {
  const p = harmoniserPrefixeBudget(prefixe);
  if (!p) return null;
  if (estPrefixeFondsRessource(p) || /^7/.test(p)) return "ressource";
  if (/^[268]/.test(p)) return "depense";
  return null;
}

export function typeLigneEnregistre(ligne: {
  type_ligne?: string | null;
  typeLigne?: string | null;
  compte_prefixe?: string | null;
  comptePrefixe?: string | null;
}): TypeLigneBudget | null {
  const enregistre = String(ligne.type_ligne || ligne.typeLigne || "")
    .trim()
    .toLowerCase();
  if (enregistre === "ressource" || enregistre === "depense") {
    return enregistre;
  }
  return typeLigneDepuisCompte(ligne.compte_prefixe || ligne.comptePrefixe);
}

function estRessourceCanonique(ligne: {
  code?: string | null;
  libelle?: string | null;
}): boolean {
  const code = String(ligne.code || "")
    .trim()
    .toUpperCase();
  if (code === "RBAIL" || code === "RPROP") return true;
  const libelle = String(ligne.libelle || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return (
    libelle === "ressources recues du bailleur" ||
    libelle === "ressources propres de l organisation"
  );
}

export function libelleTypeLigne(type: TypeLigneBudget | null): string {
  if (type === "ressource") return "Ressource";
  if (type === "depense") return "Dépense";
  return "Type à préciser";
}

export function estLigneRessourceBudget(ligne: {
  code?: string | null;
  libelle?: string | null;
  compte_prefixe?: string | null;
  comptePrefixe?: string | null;
  type_ligne?: string | null;
  typeLigne?: string | null;
}): boolean {
  return (
    typeLigneEnregistre(ligne) === "ressource" && estRessourceCanonique(ligne)
  );
}

export function estLigneDepenseBudget(ligne: {
  compte_prefixe?: string | null;
  comptePrefixe?: string | null;
  type_ligne?: string | null;
  typeLigne?: string | null;
}): boolean {
  return typeLigneEnregistre(ligne) === "depense";
}

export function axeProjetLigneBudget(ligne: {
  axe_projet_id?: string | null;
  axeProjetId?: string | null;
}): string {
  return String(ligne.axe_projet_id || ligne.axeProjetId || "").trim();
}
