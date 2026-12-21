/** Relances regroupées dans Échéances et retards. CDF et USD restent séparés. */

import { dateDuJour, mouvementsDesTiers } from "./suivi-local";

type Snap = Parameters<typeof mouvementsDesTiers>[0];

export type PrefillReglementApp = {
  porte: "SORTIE" | "ENTREE";
  date: string;
  libelle: string;
  montant: number;
  devise: "CDF" | "USD";
  projetId: string;
  budgetLigneId: string;
  tiersId: string;
  nomOccasionnel: string;
  compteNumero: string;
};

export type FormulaireRelanceApp = {
  origine: string;
  origineId: string;
  tiersId: string;
  tiersNom: string;
  montant: string;
  devise: "CDF" | "USD";
  date: string;
  jours: number;
  texte: string;
  projetId: string;
  projetLibelle: string;
  budgetLigneId: string;
  budgetLibelle: string;
  porte: "SORTIE" | "ENTREE";
  compteNumero: string;
  nomOccasionnel: string;
  soldeOuvert: number;
};

type SoldeApp = {
  tiersId: string;
  nom: string;
  type: string;
  devise: "CDF" | "USD";
  solde: number;
  plusAncienne: string;
  jours: number;
  texte: string;
};

type RetardApp = {
  origine: string;
  origineId: string;
  libelle: string;
  tiersNom: string;
  devise: "CDF" | "USD";
  montant: number;
  dateEcheance: string;
  jours: number;
  suiviLibelle: string;
  projetId: string;
  projetLibelle: string;
  budgetLigneId: string;
  budgetLibelle: string;
  texte: string;
  porte: "SORTIE" | "ENTREE";
};

function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

function deviseNative(value: string | undefined): "CDF" | "USD" {
  return String(value || "CDF").trim().toUpperCase() === "USD" ? "USD" : "CDF";
}

export function formatMontantDeviseApp(n: number, devise: string) {
  const montant = Number(n || 0).toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${montant} ${deviseNative(devise)}`;
}

function joursEntre(debut: string, fin: string): number {
  const a = Date.parse(`${debut}T00:00:00Z`);
  const b = Date.parse(`${fin}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return 0;
  return Math.round((b - a) / 86400000);
}

function nomTiers(snap: Snap, tiersId: string) {
  const t = (snap.tiers || []).find((x: { id?: string }) => x.id === tiersId) as
    | { code?: string; nom?: string; type_tiers?: string }
    | undefined;
  if (!t) return tiersId;
  return `${t.code || ""} — ${t.nom || ""}`.replace(/^ — /, "");
}

export function soldesTiersApp(snap: Snap, jour = dateDuJour()): SoldeApp[] {
  const map = new Map<
    string,
    { tiersId: string; devise: "CDF" | "USD"; debit: number; credit: number; plusAncienne: string }
  >();
  for (const m of mouvementsDesTiers(snap)) {
    if (m.lettrage.trim()) continue;
    const cle = `${m.tiersId}|${m.devise}`;
    const actuel = map.get(cle) || {
      tiersId: m.tiersId,
      devise: m.devise,
      debit: 0,
      credit: 0,
      plusAncienne: m.date,
    };
    actuel.debit = roundMoney(actuel.debit + m.debit);
    actuel.credit = roundMoney(actuel.credit + m.credit);
    if (m.date && m.date < actuel.plusAncienne) actuel.plusAncienne = m.date;
    map.set(cle, actuel);
  }
  return [...map.values()]
    .map((s) => {
      const solde = roundMoney(s.debit - s.credit);
      const t = (snap.tiers || []).find((x: { id?: string }) => x.id === s.tiersId) as
        | { type_tiers?: string; code?: string; nom?: string }
        | undefined;
      const jours = joursEntre(s.plusAncienne, jour);
      const nom = nomTiers(snap, s.tiersId);
      const sens = solde >= 0 ? "débiteur" : "créditeur";
      return {
        tiersId: s.tiersId,
        nom,
        type: t?.type_tiers || "",
        devise: s.devise,
        solde,
        plusAncienne: s.plusAncienne,
        jours,
        texte: [
          "DINAC — texte de relance",
          `Au ${jour}`,
          "",
          nom,
          `Solde encore ouvert : ${formatMontantDeviseApp(solde, s.devise)} ${sens}`,
          `Plus ancienne écriture non lettrée : ${s.plusAncienne} (${jours} jours)`,
          "",
          "Ce texte prépare la relance. Il n’envoie rien et ne lettre aucun mouvement.",
          "Les montants CDF et USD restent séparés.",
        ].join("\n"),
      };
    })
    .filter((s) => Math.abs(s.solde) > 0.009)
    .sort((a, b) => b.jours - a.jours || a.nom.localeCompare(b.nom));
}

export function retardsApp(
  cache: {
    jour?: string;
    echeances?: {
      id?: string;
      type_echeance?: string;
      libelle?: string;
      devise?: string;
      montant_principal?: string | number;
      date_echeance?: string;
      suiviLibelle?: string;
      suiviPaiement?: boolean;
      axe_projet_id?: string | null;
      budget_ligne_id?: string | null;
    }[];
    salaires?: {
      id?: string;
      libelle?: string;
      montant?: number;
      devise?: string;
      dateEcheance?: string | null;
      suiviLibelle?: string;
    }[];
  } | null,
  snap: Snap,
  jour = dateDuJour()
): RetardApp[] {
  const axes = ((snap as { axes?: { id: string; code: string; libelle: string; type_axe?: string }[] }).axes ||
    []) as { id: string; code: string; libelle: string; type_axe?: string }[];
  const budget = ((snap as { budget?: { lignes?: { id: string; code: string; libelle: string }[] } }).budget
    ?.lignes || []) as { id: string; code: string; libelle: string }[];
  const out: RetardApp[] = [];
  for (const e of cache?.echeances || []) {
    const suivi = String(e.suiviLibelle || "");
    if (suivi !== "En retard" && suivi !== "Dû") continue;
    const devise = deviseNative(e.devise);
    const montant = Number(e.montant_principal || 0);
    const dateEcheance = String(e.date_echeance || "");
    const jours = dateEcheance ? joursEntre(dateEcheance, jour) : 0;
    const projet = axes.find((a) => a.id === e.axe_projet_id);
    const ligne = budget.find((b) => b.id === e.budget_ligne_id);
    const porte = e.type_echeance === "pret" ? "ENTREE" : "SORTIE";
    out.push({
      origine: e.suiviPaiement ? "achat_credit" : "echeance",
      origineId: String(e.id || e.libelle || ""),
      libelle: String(e.libelle || ""),
      tiersNom: String(e.libelle || ""),
      devise,
      montant,
      dateEcheance,
      jours,
      suiviLibelle: suivi,
      projetId: String(e.axe_projet_id || ""),
      projetLibelle: projet ? `${projet.code} — ${projet.libelle}` : "",
      budgetLigneId: String(e.budget_ligne_id || ""),
      budgetLibelle: ligne ? `${ligne.code} — ${ligne.libelle}` : "",
      porte,
      texte: [
        "DINAC — texte de relance",
        `Au ${jour}`,
        "",
        String(e.libelle || ""),
        `Montant encore dû : ${formatMontantDeviseApp(montant, devise)}`,
        `Date d’échéance : ${dateEcheance || "à préciser"}`,
        `Jours de retard : ${jours}`,
        "",
        "Ce texte prépare la relance. Il n’envoie rien et n’écrit aucune pièce.",
        "Les montants CDF et USD restent séparés.",
      ].join("\n"),
    });
  }
  for (const s of cache?.salaires || []) {
    const suivi = String(s.suiviLibelle || "");
    if (suivi !== "En retard" && suivi !== "Dû") continue;
    const dateEcheance = String(s.dateEcheance || "");
    const jours = dateEcheance ? joursEntre(dateEcheance, jour) : 0;
    out.push({
      origine: "salaire",
      origineId: String(s.id || s.libelle || ""),
      libelle: String(s.libelle || ""),
      tiersNom: String(s.libelle || ""),
      devise: "CDF",
      montant: Number(s.montant || 0),
      dateEcheance,
      jours,
      suiviLibelle: suivi,
      projetId: "",
      projetLibelle: "",
      budgetLigneId: "",
      budgetLibelle: "",
      porte: "SORTIE",
      texte: [
        "DINAC — texte de relance",
        `Au ${jour}`,
        "",
        String(s.libelle || ""),
        `Montant encore dû : ${formatMontantDeviseApp(Number(s.montant || 0), "CDF")}`,
        `Date d’échéance : ${dateEcheance || "à préciser"}`,
        `Jours de retard : ${jours}`,
        "",
        "Ce texte prépare la relance. Il n’envoie rien et n’écrit aucune pièce.",
      ].join("\n"),
    });
  }
  return out;
}

export function formulaireDepuisSolde(ligne: SoldeApp, jour = dateDuJour()): FormulaireRelanceApp {
  return {
    origine: "solde",
    origineId: `${ligne.tiersId}|${ligne.devise}`,
    tiersId: ligne.tiersId,
    tiersNom: ligne.nom,
    montant: Math.abs(ligne.solde).toLocaleString("fr-FR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
    devise: ligne.devise,
    date: jour,
    jours: ligne.jours,
    texte: ligne.texte,
    projetId: "",
    projetLibelle: "",
    budgetLigneId: "",
    budgetLibelle: "",
    porte: ligne.solde < 0 ? "SORTIE" : "ENTREE",
    compteNumero: "",
    nomOccasionnel: "",
    soldeOuvert: Math.abs(ligne.solde),
  };
}

export function formulaireDepuisRetard(ligne: RetardApp, jour = dateDuJour()): FormulaireRelanceApp {
  return {
    origine: ligne.origine,
    origineId: ligne.origineId,
    tiersId: "",
    tiersNom: ligne.tiersNom,
    montant: Math.abs(ligne.montant).toLocaleString("fr-FR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
    devise: ligne.devise,
    date: jour,
    jours: ligne.jours,
    texte: ligne.texte,
    projetId: ligne.projetId,
    projetLibelle: ligne.projetLibelle,
    budgetLigneId: ligne.budgetLigneId,
    budgetLibelle: ligne.budgetLibelle,
    porte: ligne.porte,
    compteNumero: "",
    nomOccasionnel: ligne.tiersNom,
    soldeOuvert: Math.abs(ligne.montant),
  };
}

export function htmlSoldesEtRetards(opts: {
  snap: Snap;
  cache: Parameters<typeof retardsApp>[0];
  form: FormulaireRelanceApp | null;
  canWrite: boolean;
  esc: (s: string) => string;
}): string {
  const jour = dateDuJour();
  const soldes = soldesTiersApp(opts.snap, jour);
  const retards = retardsApp(opts.cache, opts.snap, jour);
  const soldesHtml = soldes
    .map((s) => {
      const geste = s.jours >= 30 ? "Relancer" : "Suivre";
      const bouton =
        opts.canWrite && s.jours >= 30
          ? `<button type="button" class="btn secondary btn-relancer-solde" data-tiers="${opts.esc(s.tiersId)}" data-devise="${s.devise}">${geste}</button>`
          : geste;
      return `<tr><td>${opts.esc(s.nom)}</td><td>${opts.esc(s.type || "—")}</td><td class="num">${opts.esc(formatMontantDeviseApp(s.solde, s.devise))}</td><td>${opts.esc(s.plusAncienne)}</td><td class="num">${s.jours}</td><td>${s.jours >= 30 ? "Relance à préparer" : "Suivi en cours"}</td><td>${bouton}</td></tr>`;
    })
    .join("");
  const retardsHtml = retards
    .map(
      (r) =>
        `<tr><td>${opts.esc(r.libelle)}</td><td>${opts.esc(r.tiersNom || "—")}</td><td class="num">${opts.esc(formatMontantDeviseApp(r.montant, r.devise))}</td><td>${opts.esc(r.dateEcheance || "Échéance à préciser")}</td><td class="num">${r.jours}</td><td>${opts.esc(r.projetLibelle || "—")}</td><td>${opts.esc(r.budgetLibelle || "—")}</td><td>${opts.esc(r.suiviLibelle)}</td><td>${
          opts.canWrite
            ? `<button type="button" class="btn secondary btn-relancer-retard" data-origine="${opts.esc(r.origine)}" data-id="${opts.esc(r.origineId)}" data-devise="${r.devise}">Relancer</button>`
            : "Relancer"
        }</td></tr>`
    )
    .join("");
  const form = opts.form;
  const formHtml = form
    ? `<div class="panel" id="formulaire-relance">
        <h3>Relance préremplie</h3>
        <p class="hint">Tiers, montant, devise, projet, ligne, date et jours de retard sont repris de la ligne. Rien n’est envoyé. Aucune pièce n’est écrite tant que la saisie n’est pas confirmée.</p>
        <div class="grid-2">
          <div><label>Tiers</label><input id="relance-tiers" value="${opts.esc(form.tiersNom)}" readonly/></div>
          <div><label>Montant</label><input id="relance-montant" value="${opts.esc(form.montant)}"/></div>
          <div><label>Devise</label><input id="relance-devise" value="${opts.esc(form.devise)}" readonly/></div>
          <div><label>Date</label><input id="relance-date" type="date" value="${opts.esc(form.date)}"/></div>
          <div><label>Jours de retard</label><input id="relance-jours" value="${form.jours}" readonly/></div>
          <div><label>Projet</label><input id="relance-projet" value="${opts.esc(form.projetLibelle || "Non rattaché")}" readonly/></div>
          <div><label>Ligne budgétaire</label><input id="relance-ligne" value="${opts.esc(form.budgetLibelle || "Non rattachée")}" readonly/></div>
        </div>
        <label>Texte</label>
        <textarea id="relance-texte" rows="7">${opts.esc(form.texte)}</textarea>
        <p class="hint">Montant affiché : ${opts.esc(form.montant)} ${opts.esc(form.devise)}.</p>
        <div class="actions">
          <button type="button" id="btn-finaliser-relance">Finaliser la relance</button>
          <button type="button" class="secondary" id="btn-regler-relance">Régler — ouvrir la saisie préremplie</button>
        </div>
      </div>`
    : "";
  return `<div id="soldes-tiers">
      <h3>Soldes tiers encore ouverts</h3>
      <p class="hint">Même liste que l’ancien écran Relances. CDF et USD restent séparés. Zéro s’affiche 0,00 avec la devise. Au ${opts.esc(jour)}.</p>
      <table><thead><tr><th>Tiers</th><th>Type</th><th>Solde ouvert</th><th>Plus ancienne</th><th>Jours</th><th>Suivi</th><th>Geste proposé</th></tr></thead>
      <tbody>${soldesHtml || `<tr><td colspan="7">Aucun solde de tiers ouvert. ${opts.esc(formatMontantDeviseApp(0, "USD"))} · ${opts.esc(formatMontantDeviseApp(0, "CDF"))}.</td></tr>`}</tbody></table>
    </div>
    <div id="retards-relance">
      <h3>Lignes en retard — geste proposé</h3>
      <p class="hint">Le logiciel préremplit la relance. Le règlement n’ouvre la saisie qu’après contrôle. Rien n’est écrit sans confirmation.</p>
      <table><thead><tr><th>Ligne</th><th>Tiers</th><th>Montant</th><th>Échéance</th><th>Jours</th><th>Projet</th><th>Ligne budgétaire</th><th>Suivi</th><th>Geste proposé</th></tr></thead>
      <tbody>${retardsHtml || `<tr><td colspan="9">Aucune ligne en retard.</td></tr>`}</tbody></table>
    </div>
    ${formHtml}`;
}

export function nombreMontantAffiche(brut: string) {
  const t = String(brut || "")
    .replace(/\s/g, "")
    .replace(",", ".");
  const n = Number(t);
  return Number.isFinite(n) ? n : 0;
}

export function appliquerPrefillSaisie(prefill: PrefillReglementApp | null) {
  if (!prefill) return;
  const date = document.querySelector('input[name="dateEcriture"]') as HTMLInputElement | null;
  const libelle = document.querySelector('input[name="libelle"]') as HTMLInputElement | null;
  const montant = document.getElementById("montant") as HTMLInputElement | null;
  const debit = document.getElementById("d1") as HTMLInputElement | null;
  const credit = document.getElementById("c2amt") as HTMLInputElement | null;
  const devise = document.getElementById("devise-saisie") as HTMLSelectElement | null;
  const projet = document.getElementById("saisie-projet") as HTMLSelectElement | null;
  const budget = document.getElementById("saisie-budget") as HTMLSelectElement | null;
  if (date && prefill.date) date.value = prefill.date;
  if (libelle && prefill.libelle) libelle.value = prefill.libelle;
  if (montant) montant.value = String(prefill.montant);
  if (debit) debit.value = String(prefill.montant);
  if (credit) credit.value = String(prefill.montant);
  if (devise) devise.value = prefill.devise;
  if (projet && prefill.projetId) {
    projet.value = prefill.projetId;
    projet.dispatchEvent(new Event("change"));
  }
  if (budget && prefill.budgetLigneId) budget.value = prefill.budgetLigneId;
  const tiers = document.getElementById("liste-tiers") as HTMLSelectElement | null;
  const occasionnel = document.getElementById("nom-occasionnel") as HTMLInputElement | null;
  if (tiers && prefill.tiersId) {
    tiers.value = prefill.tiersId;
    tiers.dispatchEvent(new Event("change"));
  } else if (occasionnel && prefill.nomOccasionnel) {
    occasionnel.value = prefill.nomOccasionnel;
  }
}
