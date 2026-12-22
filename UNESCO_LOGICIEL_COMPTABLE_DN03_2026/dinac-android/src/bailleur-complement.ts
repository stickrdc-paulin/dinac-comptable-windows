/** Part des bailleurs, même règle et même vocabulaire que le web 0.1.119. */

import { estLigneRessourceBudget } from "./alignement.ts";
import { idsBailleursDuProjet, type LienProjetBailleur } from "./projet-bailleurs.ts";
import { escHtml, moneyDevApp } from "./cycle-projet.ts";

export type DevisePart = "USD" | "CDF";

export type LigneRessourceTotal = {
  id?: string;
  actif?: boolean;
  axe_projet_id?: string | null;
  type_ligne?: string | null;
  typeLigne?: string | null;
  compte_prefixe?: string | null;
  comptePrefixe?: string | null;
  montant_previsionnel?: number | null;
  montantPrevisionnel?: number | null;
  montant_previsionnel_usd?: number | null;
  montantPrevisionnelUsd?: number | null;
};

export type PartBailleurApp = {
  axe_projet_id: string;
  axe_bailleur_id: string;
  montant_usd: number;
  montant_cdf: number;
};

export type ComplementDernier =
  | { statut: "pas_plusieurs" }
  | { statut: "total_nul"; total: 0 }
  | { statut: "depasse"; total: number; sommeSaisie: number; ecart: number }
  | {
      statut: "complete";
      total: number;
      sommeSaisie: number;
      montantDernier: number;
      pourcentageDernier: number;
    };

function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

export function nombreMontantSaisi(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const brut = String(v ?? "")
    .trim()
    .replace(/\s/g, "")
    .replace(/\u00a0/g, "");
  if (!brut) return 0;
  const normalise = brut.includes(",") ? brut.replace(/\./g, "").replace(",", ".") : brut;
  const n = Number(normalise);
  return Number.isFinite(n) ? n : 0;
}

function formatNombre(n: number): string {
  return roundMoney(n).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatPourcentage(n: number): string {
  return `${roundMoney(n).toFixed(2).replace(".", ",")} %`;
}

function montantDevise(ligne: LigneRessourceTotal, devise: DevisePart): number {
  if (devise === "USD") {
    return roundMoney(Number(ligne.montant_previsionnel_usd ?? ligne.montantPrevisionnelUsd ?? 0));
  }
  return roundMoney(Number(ligne.montant_previsionnel ?? ligne.montantPrevisionnel ?? 0));
}

export function totalRessourceProjet(
  lignes: LigneRessourceTotal[],
  projetId: string,
  devise: DevisePart
): number {
  const projet = String(projetId || "").trim();
  if (!projet) return 0;
  let total = 0;
  for (const ligne of lignes) {
    if (ligne.actif === false) continue;
    if (String(ligne.axe_projet_id || "") !== projet) continue;
    if (!estLigneRessourceBudget(ligne)) continue;
    total += montantDevise(ligne, devise);
  }
  return roundMoney(total);
}

export function pourcentageDuTotal(montant: number, total: number): number | null {
  const t = roundMoney(total);
  if (t === 0) return null;
  return roundMoney((roundMoney(montant) / t) * 100);
}

export function complementDernierBailleur(opts: {
  nombreBailleurs: number;
  totalRessource: number;
  montantsSaufDernier: number[];
}): ComplementDernier {
  if (opts.nombreBailleurs < 2) return { statut: "pas_plusieurs" };
  const total = roundMoney(opts.totalRessource);
  if (total === 0) return { statut: "total_nul", total: 0 };
  const attendus = opts.nombreBailleurs - 1;
  const montants = opts.montantsSaufDernier.slice(0, attendus).map((n) => roundMoney(n));
  while (montants.length < attendus) montants.push(0);
  const sommeSaisie = roundMoney(montants.reduce((s, n) => s + n, 0));
  if (sommeSaisie > total) {
    return { statut: "depasse", total, sommeSaisie, ecart: roundMoney(sommeSaisie - total) };
  }
  const montantDernier = roundMoney(total - sommeSaisie);
  return {
    statut: "complete",
    total,
    sommeSaisie,
    montantDernier,
    pourcentageDernier: pourcentageDuTotal(montantDernier, total) ?? 0,
  };
}

function montantPart(part: PartBailleurApp | undefined, devise: DevisePart): number {
  if (!part) return 0;
  return devise === "USD" ? Number(part.montant_usd || 0) : Number(part.montant_cdf || 0);
}

export function bailleursDuProjetTries(
  bailleurs: { id: string; code: string; libelle: string }[],
  liens: LienProjetBailleur[],
  projetId: string
) {
  const ids = new Set(idsBailleursDuProjet(liens, projetId));
  return bailleurs
    .filter((b) => ids.has(b.id))
    .slice()
    .sort((a, b) => a.code.localeCompare(b.code, "fr"));
}

export function htmlPartDesBailleurs(opts: {
  canWrite: boolean;
  online: boolean;
  projets: { id: string; code: string; libelle: string }[];
  bailleurs: { id: string; code: string; libelle: string }[];
  liens: LienProjetBailleur[];
  lignes: LigneRessourceTotal[];
  parts: PartBailleurApp[];
  projetId: string;
  saisie: Record<string, string>;
  message: string;
  erreur: string;
}): string {
  const projetId = opts.projetId;
  const bailleursProjet = bailleursDuProjetTries(opts.bailleurs, opts.liens, projetId);
  const dernier = bailleursProjet.length >= 2 ? bailleursProjet[bailleursProjet.length - 1] : null;
  const saufDernier = dernier ? bailleursProjet.slice(0, -1) : bailleursProjet;
  const partDe = (bailleurId: string) =>
    opts.parts.find((p) => p.axe_projet_id === projetId && p.axe_bailleur_id === bailleurId);
  const cle = (bailleurId: string, devise: DevisePart) => `${bailleurId}:${devise}`;
  const valeur = (bailleurId: string, devise: DevisePart) => {
    const key = cle(bailleurId, devise);
    if (opts.saisie[key] != null) return opts.saisie[key];
    return formatNombre(montantPart(partDe(bailleurId), devise));
  };
  const pret = (devise: DevisePart) => {
    if (!dernier) return false;
    const deja = opts.parts.some((p) => p.axe_projet_id === projetId);
    return saufDernier.every((b) => opts.saisie[cle(b.id, devise)] != null || deja);
  };

  let corps = "";
  if (projetId && bailleursProjet.length < 2) {
    corps = `<p class="hint">Ce projet a ${bailleursProjet.length} bailleur${bailleursProjet.length > 1 ? "s" : ""}. Le reste du dernier bailleur s’applique à partir de deux bailleurs.</p>`;
  } else if (projetId && dernier) {
    corps = (["USD", "CDF"] as DevisePart[])
      .map((devise) => {
        const total = totalRessourceProjet(opts.lignes, projetId, devise);
        const ready = pret(devise);
        const complement = complementDernierBailleur({
          nombreBailleurs: bailleursProjet.length,
          totalRessource: total,
          montantsSaufDernier: saufDernier.map((b) => nombreMontantSaisi(valeur(b.id, devise))),
        });
        const champs = bailleursProjet
          .map((b, index) => {
            const estDernier = index === bailleursProjet.length - 1;
            let montantMontre = nombreMontantSaisi(valeur(b.id, devise));
            let brut = valeur(b.id, devise);
            if (estDernier && ready && complement.statut === "complete") {
              montantMontre = complement.montantDernier;
              brut = formatNombre(complement.montantDernier);
            }
            const pct = total === 0 ? null : pourcentageDuTotal(montantMontre, total);
            const disabled = !opts.canWrite || !opts.online || estDernier ? "disabled" : "";
            return `<label style="display:block;margin-top:.4rem">${escHtml(b.code)} — ${escHtml(b.libelle)}${estDernier ? " · dernier bailleur" : ""}
              <input data-part-bailleur="${escHtml(b.id)}" data-part-devise="${devise}" inputmode="decimal" ${disabled} ${estDernier ? "readonly" : ""} value="${escHtml(brut)}"/>
              <span class="hint" data-part-affiche="${escHtml(b.id)}" data-part-devise="${devise}">${moneyDevApp(montantMontre, devise)}${pct != null && (!estDernier || (ready && complement.statut === "complete")) ? ` · ${formatPourcentage(pct)}` : ""}</span>
            </label>`;
          })
          .join("");
        return `<div style="margin-top:.75rem">
          <h3>${devise} · total Ressource ${moneyDevApp(total, devise)}</h3>
          ${total === 0 ? `<p class="hint">Le total Ressource ${devise} est encore ${moneyDevApp(0, devise)}. Le reste et le pourcentage ne sont pas calculés.</p>` : ""}
          <p class="hint" id="part-ecart-${devise}" style="color:#8b2e2e${ready && complement.statut === "depasse" ? "" : ";display:none"}">${
            ready && complement.statut === "depasse"
              ? `La somme des bailleurs déjà saisis dépasse le total Ressource de ${moneyDevApp(complement.ecart, devise)}. Le dernier bailleur n’est pas mis à un montant négatif.`
              : ""
          }</p>
          ${champs}
        </div>`;
      })
      .join("");
  }

  return `<section id="part-des-bailleurs" style="margin-top:1rem">
    <h2>Part des bailleurs</h2>
    <p class="hint">Pour un projet à plusieurs bailleurs, chaque bailleur sauf le dernier reçoit un montant saisi à la main. Son pourcentage s’affiche à côté. Seul le dernier bailleur reçoit le montant restant, pour que la somme fasse le total des lignes Ressource actives du projet, dans la même devise. USD et CDF restent séparés, sans conversion. Le montant enregistré reste un montant.</p>
    <label>Projet
      <select id="complement-projet">
        <option value="">— Choisir un projet —</option>
        ${opts.projets.map((p) => `<option value="${escHtml(p.id)}"${p.id === projetId ? " selected" : ""}>${escHtml(p.code)} — ${escHtml(p.libelle)}</option>`).join("")}
      </select>
    </label>
    ${corps}
    ${opts.message ? `<p class="hint">${escHtml(opts.message)}</p>` : ""}
    ${opts.erreur ? `<p style="color:#8b2e2e">${escHtml(opts.erreur)}</p>` : ""}
  </section>`;
}

export function preparerEnvoiParts(opts: {
  bailleurs: { id: string; code: string; libelle: string }[];
  liens: LienProjetBailleur[];
  lignes: LigneRessourceTotal[];
  parts: PartBailleurApp[];
  projetId: string;
  saisie: Record<string, string>;
  devise: DevisePart;
}):
  | { pret: false }
  | { pret: true; complet: false }
  | {
      pret: true;
      complet: true;
      parts: { bailleurId: string; montantUsd: number; montantCdf: number }[];
    } {
  const bailleursProjet = bailleursDuProjetTries(opts.bailleurs, opts.liens, opts.projetId);
  if (!opts.projetId || bailleursProjet.length < 2) return { pret: false };
  const dernier = bailleursProjet[bailleursProjet.length - 1];
  const saufDernier = bailleursProjet.slice(0, -1);
  const deja = opts.parts.some((p) => p.axe_projet_id === opts.projetId);
  const pret = saufDernier.every(
    (b) => opts.saisie[`${b.id}:${opts.devise}`] != null || deja
  );
  if (!pret) return { pret: false };
  const valeur = (bailleurId: string) => {
    const key = `${bailleurId}:${opts.devise}`;
    if (opts.saisie[key] != null) return nombreMontantSaisi(opts.saisie[key]);
    const actuel = opts.parts.find(
      (p) => p.axe_projet_id === opts.projetId && p.axe_bailleur_id === bailleurId
    );
    return montantPart(actuel, opts.devise);
  };
  const total = totalRessourceProjet(opts.lignes, opts.projetId, opts.devise);
  const complement = complementDernierBailleur({
    nombreBailleurs: bailleursProjet.length,
    totalRessource: total,
    montantsSaufDernier: saufDernier.map((b) => valeur(b.id)),
  });
  if (complement.statut !== "complete") return { pret: true, complet: false };
  return {
    pret: true,
    complet: true,
    parts: partsAEnvoyer({
      bailleursProjet,
      dernierId: dernier.id,
      devise: opts.devise,
      parts: opts.parts,
      projetId: opts.projetId,
      saisie: opts.saisie,
      montantDernier: complement.montantDernier,
    }),
  };
}

export function partsAEnvoyer(opts: {
  bailleursProjet: { id: string }[];
  dernierId: string;
  devise: DevisePart;
  parts: PartBailleurApp[];
  projetId: string;
  saisie: Record<string, string>;
  montantDernier: number;
}) {
  return opts.bailleursProjet.map((b) => {
    const actuel = opts.parts.find((p) => p.axe_projet_id === opts.projetId && p.axe_bailleur_id === b.id);
    const key = `${b.id}:${opts.devise}`;
    const saisi =
      opts.saisie[key] != null
        ? nombreMontantSaisi(opts.saisie[key])
        : opts.devise === "USD"
          ? Number(actuel?.montant_usd || 0)
          : Number(actuel?.montant_cdf || 0);
    const montantDevise = b.id === opts.dernierId ? opts.montantDernier : saisi;
    return {
      bailleurId: b.id,
      montantUsd: opts.devise === "USD" ? montantDevise : Number(actuel?.montant_usd || 0),
      montantCdf: opts.devise === "CDF" ? montantDevise : Number(actuel?.montant_cdf || 0),
    };
  });
}
