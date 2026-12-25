import "./styles.css";
import { App as CapApp } from "@capacitor/app";
import { Share } from "@capacitor/share";
import * as api from "./api";
import * as store from "./store";
import {
  bailleursPourProjet,
  codesBailleursProjet,
  idBailleurSiUnique,
  liensConnus,
  messageProjetSansBailleur,
  projetsPourSaisie,
} from "./projet-bailleurs";
import {
  bailleursDuProjetTries,
  complementDernierBailleur,
  formatPourcentage,
  htmlPartDesBailleurs,
  nombreMontantSaisi,
  pourcentageDuTotal,
  preparerEnvoiParts,
  totalRessourceProjet,
  type DevisePart,
  type PartBailleurApp,
} from "./bailleur-complement";
import type { Snapshot, User } from "./store";
import * as update from "./update";
import {
  computeEmploisRessources,
  computeBilanSycebnl,
  appliquerComparatifN1,
  buildAnnexesSycebnl,
  computeRecoTresorerie,
} from "./sycebnl";
import {
  compteDansArbreOfficiel,
  nouvelleSaisieAutoriseeSurCompte,
} from "./plan-lock";
import {
  bindTableSort,
  htmlAuxiliaireLettrage,
  journalLibelleAvecCode,
  journalPourEnregistrement,
  journalEnregistrementTreso,
  droitsJournauxCharges,
  journalPorteOuvert,
  journauxAutorisesSaisie,
  journauxVisiblesConsultation,
  journauxVisiblesSaisie,
  PORTES_SAISIE,
  compteAutorisePorte,
  porteSaisieDepuisCode,
  portesSaisieVisibles,
  compteChargeOuImmoAchat,
  compteFournisseurAchat,
  libelleJournalAffiche,
  mouvementsTiers,
  piecesDuPorte,
  proposerLettrageAuto,
  proposerPreLettrage,
  prochainCodeTiers,
  estLigneDepenseBudget,
  estLigneRessourceBudget,
  libelleTypeLigne,
  typeLigneEnregistre,
  axeProjetLigneBudget,
  type GroupeLettrage,
} from "./alignement";
import {
  htmlEtatsSuivi,
  htmlLettrageComptes,
  mouvementsDuCompte,
  type VueSuivi,
} from "./suivi-local";
import {
  dateAffichee,
  htmlClotureProjet,
  htmlEngagementAvantFonds,
  htmlNouveauProjet,
  htmlPersonnel,
  libellePhaseApp,
  moneyDevApp,
  phraseClotureProjet,
  exerciceCourantDepuisListe,
  soldesNatifOf,
  typesTiersSansAgent,
  type AutorisationEngagementApp,
  type AxeProjetApp,
  type EtatClotureApp,
  type PersonnelApp,
} from "./cycle-projet";
import {
  htmlConversionTreso,
  lignesConversionTreso,
  type SensChangeApp,
} from "./conversion-treso";
import {
  appliquerPrefillSaisie,
  formulaireDepuisRetard,
  formulaireDepuisSolde,
  htmlSoldesEtRetards,
  nombreMontantAffiche,
  retardsApp,
  soldesTiersApp,
  type FormulaireRelanceApp,
  type PrefillReglementApp,
} from "./relances-echeances";
import { filtrerEcrituresParAxes } from "./filtre-axes";

/** Parité web / Windows — mêmes groupes et libellés métier FR (réf. Sage). */
const NAV_GROUPS = [
  {
    id: "demarrer",
    label: "Démarrer",
    items: [{ id: "accueil", label: "Accueil" }],
  },
  {
    id: "saisie",
    label: "Saisie",
    items: [
      { id: "saisie-assistee", label: "Saisie des écritures" },
      { id: "echeances", label: "Échéances et retards" },
      { id: "cloture-exercice", label: "Clôture d’exercice" },
    ],
  },
  {
    id: "consultation",
    label: "Consultation",
    items: [
      { id: "journaux", label: "Journaux" },
      { id: "grand-livre", label: "Grand livre" },
      { id: "balance", label: "Balance" },
      { id: "tiers", label: "Auxiliaire (tiers)" },
      { id: "lettrage-comptes", label: "Lettrage des comptes" },
      { id: "relances", label: "Relances" },
      { id: "banque", label: "Rapprochement bancaire" },
      { id: "etats", label: "États financiers" },
      { id: "etats-suivi", label: "États de suivi" },
    ],
  },
  {
    id: "parametres",
    label: "Paramètres",
    items: [
      { id: "plan", label: "Plan SYCEBNL" },
      { id: "parametres-rh", label: "Paramètres RH" },
      { id: "parametres-change", label: "Taux de change" },
      { id: "parametres-budget", label: "Budget prévisionnel" },
      { id: "parametres-projets", label: "Projets" },
      { id: "parametres-bailleurs", label: "Bailleurs" },
      { id: "a-propos", label: "À propos" },
    ],
  },
  {
    id: "rh",
    label: "RH",
    items: [{ id: "rh", label: "RH — paiements des salaires" }],
  },
  {
    id: "admin",
    label: "Administration",
    items: [
      { id: "utilisateurs", label: "Droits / utilisateurs" },
      { id: "tracabilite", label: "Traçabilité" },
      { id: "export", label: "Export" },
    ],
  },
  {
    id: "aide",
    label: "Aide",
    items: [{ id: "aide", label: "Guide / FAQ" }],
  },
] as const;

type ModuleId =
  | "accueil"
  | "plan"
  | "parametres-rh"
  | "parametres-change"
  | "parametres-budget"
  | "parametres-projets"
  | "parametres-bailleurs"
  | "a-propos"
  | "ecritures"
  | "saisie-assistee"
  | "echeances"
  | "cloture-exercice"
  | "journaux"
  | "grand-livre"
  | "balance"
  | "tiers"
  | "lettrage-comptes"
  | "relances"
  | "banque"
  | "etats"
  | "etats-suivi"
  | "rh"
  | "utilisateurs"
  | "tracabilite"
  | "export"
  | "aide";

const MODULE_LABEL: Record<ModuleId, string> = {
  accueil: "Accueil",
  plan: "Plan SYCEBNL",
  "parametres-rh": "Paramètres RH",
  "parametres-change": "Taux de change",
  "parametres-budget": "Budget prévisionnel",
  "parametres-projets": "Projets",
  "parametres-bailleurs": "Bailleurs",
  "a-propos": "À propos",
  ecritures: "Saisie des écritures",
  "saisie-assistee": "Saisie des écritures",
  echeances: "Échéances et retards",
  "cloture-exercice": "Clôture d’exercice",
  journaux: "Journaux",
  "grand-livre": "Grand livre",
  balance: "Balance",
  tiers: "Auxiliaire (tiers)",
  "lettrage-comptes": "Lettrage des comptes",
  relances: "Relances",
  banque: "Rapprochement bancaire",
  etats: "États financiers",
  "etats-suivi": "États de suivi",
  rh: "RH — paiements des salaires",
  utilisateurs: "Droits / utilisateurs",
  tracabilite: "Traçabilité",
  export: "Export",
  aide: "Guide / FAQ",
};

const ALL_FUNCS: { id: ModuleId; label: string }[] = NAV_GROUPS.flatMap((g) =>
  g.items.filter((i) => i.id !== "accueil").map((i) => ({ id: i.id as ModuleId, label: i.label }))
);

const appEl = document.getElementById("app")!;
let user: User | null = null;
let online = false;
let pending = 0;
let apiUrlCourante = "";

function serveurLocal(url: string) {
  return /https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::|\/|$)/i.test(String(url || ""));
}

function libelleConnexion() {
  if (!online) return "Hors ligne";
  return serveurLocal(apiUrlCourante) ? "Connecté au serveur local" : "Connecté au live";
}

function referencePieceJournal(e: {
  piece?: string | null;
  piece_jointe_nom?: string | null;
  journal_code?: string | null;
  journal?: string | null;
  numero?: string | number | null;
}) {
  const piece = String(e.piece || "").trim();
  if (piece) return piece;
  const jointe = String(e.piece_jointe_nom || "").trim();
  if (jointe) return jointe;
  const journal = String(e.journal_code || e.journal || "").trim();
  const numero = e.numero == null || e.numero === "" ? "" : String(e.numero).trim();
  if (journal && numero) return `${journal}-${numero}`;
  return numero;
}
let message = "";
let error = "";
let moduleId: ModuleId = "accueil";
let journalPorteSaisie = "";
let formRelance: FormulaireRelanceApp | null = null;
let prefillReglementApp: PrefillReglementApp | null = null;
let tiersTypeNouveau = "fournisseur";
let snap: Snapshot | null = null;
let expireLe: string | null = null;
let syncTimer: number | undefined;
let menuOpen = false;
let appVersion = "";
let journalFilterPorte: string | null = null;
let filtreAxeProjet = "";
let filtreAxeFonds = "";
let filtreAxeBailleur = "";
let glCompteId = "";
let auxiliaireTiersId: string | null = null;
let auxiliaireMode: "pre" | "auto" | null = null;
let auxiliaireGroupes: GroupeLettrage[] | null = null;
let auxiliaireEcartes: { ligneId: string; motif: string }[] = [];
let echeancesCache: Record<string, unknown> | null = null;
let echeancesEchec = false;
let echeancesEnCours = false;
let tauxCache: Record<string, unknown> | null = null;
let budgetCache: Record<string, unknown> | null = null;
let budgetSaisiePret = false;
let suiviVue: VueSuivi = "balance-tiers";
let suiviTiersId = "";
let lettrageCompteId = "";
let lettrageCompteProposition = "";
let lettrageCompteGroupes: { ligneIds: string[]; code: string }[] = [];
let lettrageComptePreGroupes: { ligneIds: string[]; code: string }[] = [];
let clotureCache: Record<string, unknown> | null = null;
let clotureEchec = false;
let clotureEnCours = false;
let personnelCache: PersonnelApp[] = [];
let engagementsCache: AutorisationEngagementApp[] = [];
let projetEditionId = "";
let clotureProjetId = "";
let clotureProjetDate = "";
let clotureProjetEtat: EtatClotureApp | null = null;
let cycleCharge = false;
let personnelCharge = false;
let complementProjetId = "";
let complementSaisie: Record<string, string> = {};
let complementMsg = "";
let complementErr = "";
let assisteeCache: { brouillard?: unknown[]; modeles?: unknown[]; abonnements?: unknown[] } | null = null;
let journauxDroitsCache: { restreint?: boolean; journaux?: string[] } | null = null;
let compteBanqueChoisi = "";
let rapprochementCache: {
  compteId?: string;
  propositions?: { releveId?: string; ligneId?: string; montant?: number; devise?: string }[];
  message?: string;
} | null = null;
let latestRemoteVersion: string | null = null;
let filtreListePlan: "tous" | "actifs" | "sommeil" = "tous";
let ficheCompteId = "";

function esc(s: string) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function money(n: number) {
  return Number(n || 0).toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function montantPieceLignes(
  lignes: { debit?: number; credit?: number; devise?: string; compte_id?: string; compteId?: string }[] | undefined,
  comptes?: { id: string; devise?: string }[]
) {
  let debitCdf = 0;
  let debitUsd = 0;
  let creditCdf = 0;
  let creditUsd = 0;
  for (const l of lignes || []) {
    const compte = (comptes || []).find((c) => c.id === (l.compte_id || l.compteId));
    const usd = String(l.devise || compte?.devise || "CDF").toUpperCase() === "USD";
    if (usd) {
      debitUsd += Number(l.debit || 0);
      creditUsd += Number(l.credit || 0);
    } else {
      debitCdf += Number(l.debit || 0);
      creditCdf += Number(l.credit || 0);
    }
  }
  const cdf = debitCdf !== 0 || creditCdf !== 0;
  const usd = debitUsd !== 0 || creditUsd !== 0;
  const montantCdf = Math.abs(debitCdf) >= 0.005 ? debitCdf : creditCdf;
  const montantUsd = Math.abs(debitUsd) >= 0.005 ? debitUsd : creditUsd;
  if (cdf && usd) return `${moneyDev(montantUsd, "USD")} · ${moneyDev(montantCdf, "CDF")}`;
  if (usd) return moneyDev(montantUsd, "USD");
  return moneyDev(montantCdf, "CDF");
}

function moneyDev(n: number, devise: string = "CDF") {
  return `${money(n)} ${devise}`;
}

function moneyCdfUsd(cdf: number, usd: number) {
  return `${moneyDev(usd, "USD")} · ${moneyDev(cdf, "CDF")}`;
}

function canSaisirEcritures(role: string | undefined) {
  return role === "administrateur" || role === "validateur" || role === "saisie";
}

function canEcrireDirectement(role: string | undefined) {
  return role === "administrateur" || role === "validateur";
}

function canWriteAxes(role: string | undefined) {
  return role === "administrateur" || role === "validateur";
}

function canWriteBudget(role: string | undefined) {
  return role === "administrateur" || role === "validateur";
}

function typeListeCompte(autoriseSaisie?: boolean) {
  return autoriseSaisie === false ? "Total" : "Détail";
}

function comptePasseListePlan(actif: boolean | undefined, filtre: "tous" | "actifs" | "sommeil") {
  if (filtre === "actifs") return actif !== false;
  if (filtre === "sommeil") return actif === false;
  return true;
}

function idCompteDepuisSaisie(valeur: string) {
  const q = String(valeur || "").trim();
  const comptes = (snap?.comptes || []) as { id: string; numero: string; libelle?: string }[];
  const parId = comptes.find((c) => c.id === q);
  if (parId) return parId.id;
  const parNumero = comptes.find((c) => c.numero === q);
  if (parNumero) return parNumero.id;
  const forme = q.match(/^(.*) — (\S+)$/);
  if (forme) {
    const parFin = comptes.find((c) => c.numero === forme[2]);
    if (parFin) return parFin.id;
    const parDebut = comptes.find((c) => c.numero === forme[1]);
    if (parDebut) return parDebut.id;
  }
  const qn = q.toLowerCase();
  const parLibelle = comptes.filter((c) => String(c.libelle || "").trim().toLowerCase() === qn);
  return parLibelle.length === 1 ? parLibelle[0].id : "";
}

function datalistNumerosComptes(id: string, porte = "", filtreAchat: "" | "debit" | "credit" = "") {
  const opts = ((snap?.comptes || []) as { numero: string; libelle: string; classe?: number; actif?: boolean; autorise_saisie?: boolean }[])
    .filter((c) => c.actif !== false && c.autorise_saisie !== false)
    .filter(
      (c) =>
        nouvelleSaisieAutoriseeSurCompte(c) &&
        compteDansArbreOfficiel(c.numero) &&
        !/^(676|776)/.test(String(c.numero || ""))
    )
    .filter((c) => {
      if (filtreAchat === "debit") return compteChargeOuImmoAchat(c);
      if (filtreAchat === "credit") return compteFournisseurAchat(c);
      return !porte || porte === "ACHAT" || compteAutorisePorte(c, porte);
    })
    .map((c) => `<option value="${esc(c.libelle)} — ${esc(c.numero)}">${esc(c.numero)}</option>`)
    .join("");
  return `<datalist id="${id}">${opts}</datalist>`;
}

type TiersSaisie = {
  id?: string;
  code: string;
  nom: string;
  type_tiers: string;
  actif?: boolean;
  compte_id?: string | null;
};

function htmlChoixTiersSaisie(porte: string) {
  if (porte !== "SORTIE" && porte !== "ENTREE" && porte !== "DIVERSES" && porte !== "ACHAT") return "";
  const client = porte === "ENTREE";
  const liste = ((snap?.tiers || []) as TiersSaisie[]).filter((t) => {
    if (t.actif === false) return false;
    return client
      ? t.type_tiers === "client"
      : t.type_tiers === "fournisseur" || t.type_tiers === "prestataire";
  });
  const opts = liste
    .map((t) => `<option value="${esc(t.id || "")}">${esc(t.code)} — ${esc(t.nom)}</option>`)
    .join("");
  return `<label>${client ? "Clients enregistrés" : "Fournisseurs enregistrés"}</label>
    <select name="tiersId" id="liste-tiers"><option value="">Aucun — tiers occasionnel</option>${opts}</select>
    <label>Nom occasionnel</label>
    <input name="nomOccasionnel" id="nom-occasionnel" placeholder="Taxi, main-d’œuvre occasionnelle…" />
    <p class="hint">La liste vient de l’auxiliaire tiers. Le nom occasionnel figure sur la pièce, sans fiche permanente obligatoire.</p>`;
}

function nomTiersDepuisForm(fd: FormData) {
  const tiersId = String(fd.get("tiersId") || "").trim();
  const choisi = ((snap?.tiers || []) as TiersSaisie[]).find((t) => t.id === tiersId);
  if (choisi) return { tiersId, nom: choisi.nom };
  return { tiersId: "", nom: String(fd.get("nomOccasionnel") || "").trim() };
}

function natureCompte(numero: string, classe: number, typeCompte?: string) {
  const n = String(numero || "").replace(/\D/g, "");
  if (n.startsWith("40") || n.startsWith("481")) return "Fournisseur";
  if (n.startsWith("41")) return "Client";
  if (n.startsWith("42")) return "Personnel";
  if (n.startsWith("52") || n.startsWith("53") || n.startsWith("54")) return "Banque";
  if (n.startsWith("55")) return "Mobile money";
  if (n.startsWith("57")) return "Caisse";
  if (classe === 6) return "Charge";
  if (classe === 7) return "Produit";
  if (classe === 1) return "Ressources";
  if (classe === 2) return "Immobilisation";
  if (classe === 4) return "Tiers";
  if (classe === 5) return "Trésorerie";
  const t = String(typeCompte || "").toLowerCase();
  if (t === "charge") return "Charge";
  if (t === "produit") return "Produit";
  if (t === "actif") return "Actif";
  if (t === "passif") return "Passif";
  return "Général";
}

function soldesCompteLocal(
  ecritures: { lignes?: { compte_id?: string; compteId?: string; debit?: number; credit?: number; devise?: string }[] }[],
  comptes: { id: string; devise?: string; sens_solde?: string }[],
  compteId: string
) {
  const compte = comptes.find((c) => c.id === compteId);
  let cdf = 0;
  let usd = 0;
  for (const e of ecritures || []) {
    for (const l of e.lignes || []) {
      if ((l.compte_id || l.compteId) !== compteId) continue;
      const montant = Number(l.debit || 0) - Number(l.credit || 0);
      const devise = String(l.devise || compte?.devise || "CDF").toUpperCase();
      if (devise === "USD") usd += montant;
      else cdf += montant;
    }
  }
  const crediteur = String(compte?.sens_solde || "").toLowerCase() === "crediteur";
  return {
    cdf: crediteur ? -cdf : cdf,
    usd: crediteur ? -usd : usd,
  };
}

function boutonInterroger(compteId: string, numero?: string) {
  return `<button type="button" class="secondary btn-interroger-compte" data-id="${esc(compteId)}" data-numero="${esc(numero || "")}">Interroger</button>`;
}

async function refreshSnap() {
  try {
    apiUrlCourante = String((await store.getConfig()).apiUrl || "");
  } catch {
    /* garde l’URL déjà connue */
  }
  snap = await store.snapshot();
  pending = snap.pending || 0;
}

async function refreshOnline() {
  const prev = online;
  online = user ? await api.sessionLive() : await api.isOnline();
  if (user && !prev && online) {
    message = "Connexion rétablie — synchronisation automatique…";
    render();
    await loadJournauxDroits(true);
    await doSync();
  } else if (user && prev !== online) {
    render();
  }
}

async function doSync() {
  error = "";
  online = user ? await api.sessionLive() : await api.isOnline();
  if (!online) {
    message = "Hors ligne — vous travaillez sur le cache local.";
    await refreshSnap();
    render();
    return;
  }
  const res = await api.fullSync();
  await refreshSnap();
  if (!res.ok) {
    error = (res as any).erreur || "Échec synchronisation automatique";
  } else {
    message = `Données à jour · ${snap?.comptes?.length || 0} comptes · file ${pending}`;
    if ((res as any).conflicts?.length) {
      message += ` · ${(res as any).conflicts.length} conflit(s)`;
    }
  }
  render();
}

function startSyncLoop(sec: number) {
  if (syncTimer) window.clearInterval(syncTimer);
  syncTimer = window.setInterval(() => {
    if (!user) return;
    void (async () => {
      const prev = online;
      await refreshOnline();
      if (online && prev) await doSync();
    })();
  }, Math.max(10, sec || 20) * 1000);
}

function exerciceLabel() {
  const ex = exerciceCourantDepuisListe(snap?.exercices || []);
  if (!ex) return "Aucun exercice ouvert";
  return `Exercice ${esc(ex.code || ex.libelle || "—")} · ouvert`;
}

const LOGINS_DEMO_LIVRE = ["admin", "validateur", "saisie1", "tresorerie", "lecture"];

function livreCourant(): "exercice" | "reel" {
  const login = String(user?.login || "").toLowerCase();
  if (LOGINS_DEMO_LIVRE.includes(login)) return "exercice";
  return user?.livre === "reel" ? "reel" : "exercice";
}

function peutChoisirLivre(): boolean {
  const login = String(user?.login || "").toLowerCase();
  return Boolean(user) && !LOGINS_DEMO_LIVRE.includes(login);
}

function choixLivreHtml(): string {
  const livre = livreCourant();
  const libelle = livre === "reel" ? "Livre réel" : "Livre d’exercice";
  const boutons = peutChoisirLivre()
    ? `<div class="choix-livre-boutons">
        <button type="button" class="secondary choix-livre-btn ${livre === "exercice" ? "actif" : ""}" data-livre="exercice" ${livre === "exercice" ? "disabled" : ""}>S’exercer en démo</button>
        <button type="button" class="secondary choix-livre-btn ${livre === "reel" ? "actif" : ""}" data-livre="reel" ${livre === "reel" ? "disabled" : ""}>Écritures réelles</button>
      </div>`
    : `<span class="choix-livre-note">Compte démo · exercice seulement</span>`;
  return `<div class="choix-livre">
    <span class="livre-chip ${livre === "reel" ? "livre-chip-reel" : "livre-chip-exercice"}">${libelle}</span>
    ${boutons}
  </div>`;
}

async function choisirLivre(suivant: "exercice" | "reel") {
  if (!peutChoisirLivre() || suivant === livreCourant()) return;
  if (!(await api.isOnline())) {
    error = "Internet requis pour changer de livre.";
    render();
    return;
  }
  const pushed = await api.pushOutbox();
  if (!pushed.ok) {
    error = pushed.erreur || "La file locale n’a pas pu être envoyée.";
    render();
    return;
  }
  const restants = await store.getOutbox();
  if (restants.length) {
    error = "La file locale doit être vide avant de changer de livre.";
    render();
    return;
  }
  const res = await api.changerLivre(suivant);
  if (!res.ok || !res.utilisateur) {
    error = res.erreur || "Le livre n’a pas pu être changé.";
    render();
    return;
  }
  user = res.utilisateur;
  await api.pullAll();
  await refreshSnap();
  message = suivant === "reel" ? "Livre réel" : "Livre d’exercice";
  error = "";
  render();
}

function connectivityBanner(): string {
  if (online) {
    return `<div class="conn-banner online" role="status">
      <strong>${esc(libelleConnexion())}</strong>
      <span>Session ouverte sur le serveur · sync automatique · file ${pending}</span>
    </div>`;
  }
  return `<div class="conn-banner offline" role="status">
      <strong>Hors ligne</strong>
      <span>Travail sur cache local · sync dès le retour Internet</span>
    </div>`;
}

function menuDrawer(): string {
  return `<aside class="drawer${menuOpen ? " open" : ""}" id="drawer" aria-hidden="${menuOpen ? "false" : "true"}">
    <div class="drawer-head">
      <strong>Menu</strong>
      <button type="button" class="secondary icon-btn" id="btn-close-menu" aria-label="Fermer">✕</button>
    </div>
    <p class="drawer-user">${esc(user?.nomComplet || "")}<br/><span class="muted">${esc(user?.role || "")}</span></p>
    ${NAV_GROUPS.map(
      (g) => `<div class="drawer-group">
        <div class="drawer-group-label">${esc(g.label)}</div>
        ${g.items
          .map(
            (m) =>
              `<button type="button" class="drawer-item${moduleId === m.id ? " active" : ""}" data-mod="${m.id}">${esc(m.label)}</button>`
          )
          .join("")}
      </div>`
    ).join("")}
    <div class="drawer-foot">
      <button type="button" class="secondary" id="btn-logout">Déconnexion</button>
      ${appVersion ? `<p class="hint">Android · v${esc(appVersion)}</p>` : ""}
    </div>
  </aside>
  <div class="drawer-backdrop${menuOpen ? " show" : ""}" id="drawer-backdrop"></div>`;
}

function htmlFiltresAxes(s: Snapshot, prefix: string) {
  const opts = (type: string, selected: string, tous: string) =>
    `<option value="">${tous}</option>` +
    (s.axes || [])
      .filter((a: any) => a.type_axe === type)
      .map(
        (a: any) =>
          `<option value="${esc(a.id)}"${a.id === selected ? " selected" : ""}>${esc(a.code)} — ${esc(a.libelle)}</option>`
      )
      .join("");
  return `<label>Projet <select id="${prefix}-projet">${opts("projet", filtreAxeProjet, "Tous les projets")}</select></label>
    <label>Fonds <select id="${prefix}-fonds">${opts("fonds", filtreAxeFonds, "Tous les fonds")}</select></label>
    <label>Bailleur <select id="${prefix}-bailleur">${opts("bailleur", filtreAxeBailleur, "Tous les bailleurs")}</select></label>
    <button type="button" class="secondary" id="${prefix}-axes">Afficher</button>`;
}

function lireFiltresAxes(prefix: string) {
  filtreAxeProjet = (document.getElementById(`${prefix}-projet`) as HTMLSelectElement | null)?.value || "";
  filtreAxeFonds = (document.getElementById(`${prefix}-fonds`) as HTMLSelectElement | null)?.value || "";
  filtreAxeBailleur = (document.getElementById(`${prefix}-bailleur`) as HTMLSelectElement | null)?.value || "";
}

function ecrituresFiltrees(s: Snapshot) {
  return filtrerEcrituresParAxes(s.ecritures, {
    projet: filtreAxeProjet,
    fonds: filtreAxeFonds,
    bailleur: filtreAxeBailleur,
  });
}

function moduleBody(): string {
  const s = snap;
  if (!s) {
    return `<p class="hint">Connectez-vous une fois en ligne pour charger les données (sync auto).</p>`;
  }

  if (moduleId === "accueil") {
    const tiles = ALL_FUNCS.map(
      (m) =>
        `<button type="button" class="func-card drawer-item-jump" data-mod="${m.id}"><strong>${esc(m.label)}</strong><span class="func-card-action">Ouvrir</span></button>`
    ).join("");
    const profil = s.profil;
    return `<h2>Accueil</h2>
      <p class="hint">Référentiel <strong>SYCEBNL</strong>${profil?.regime ? ` · ${esc(String(profil.regime).toUpperCase())}` : ""}. Login en ligne une fois → offline → sync.</p>
      <div class="func-grid">${tiles}</div>
      <table style="margin-top:1rem"><tbody>
        <tr><td>Comptes</td><td class="num">${s.comptes.length}</td></tr>
        <tr><td>Écritures</td><td class="num">${s.ecritures.length}</td></tr>
        <tr><td>Journaux</td><td class="num">${s.journaux.length}</td></tr>
        <tr><td>Tiers</td><td class="num">${s.tiers.length}</td></tr>
        <tr><td>File sync</td><td class="num">${pending}</td></tr>
      </tbody></table>`;
  }

  if (moduleId === "plan") {
    return `<h2>Plan SYCEBNL</h2>
      <p class="hint">Le plan officiel OHADA SYCEBNL liste chaque compte par son nom. Un compte nouveau prolonge un compte de cette liste. Chaque compte porte les francs et les dollars. Pour retrouver un compte, taper son nom ou son numéro. Le libellé officiel et le numéro restent affichés. Interroger ouvre le grand livre du compte.</p>
      <label>Liste
        <select id="filtre-liste-plan">
          <option value="tous"${filtreListePlan === "tous" ? " selected" : ""}>Tous les comptes</option>
          <option value="actifs"${filtreListePlan === "actifs" ? " selected" : ""}>Comptes actifs</option>
          <option value="sommeil"${filtreListePlan === "sommeil" ? " selected" : ""}>Comptes mis en sommeil</option>
        </select>
      </label>
      <label>Atteindre un compte</label>
      <input id="atteindre-compte" placeholder="Nom ou numéro, ex. Banques locales" autocomplete="off" />
      <button type="button" class="secondary" id="btn-atteindre-compte">Atteindre</button>
      ${(() => {
        const fiche = (s.comptes || []).find((c: any) => c.id === ficheCompteId);
        if (!fiche) return "";
        const soldesFiche = soldesCompteLocal(s.ecritures || [], s.comptes || [], fiche.id);
        return `<p><strong>Fiche du compte</strong></p>
          <p><strong>${esc(fiche.numero)} — ${esc(fiche.libelle)}</strong></p>
          <p>${esc(typeListeCompte(fiche.autorise_saisie))} · Nature ${esc(natureCompte(fiche.numero, Number(fiche.classe || 0), fiche.type_compte))} · ${fiche.actif === false ? "Compte mis en sommeil" : "Compte actif"}</p>
          <p>Solde ${moneyDev(soldesFiche.usd, "USD")} · ${moneyDev(soldesFiche.cdf, "CDF")}</p>
          <p><button type="button" class="secondary" id="btn-fiche-precedent">Compte précédent</button> <button type="button" class="secondary" id="btn-fiche-suivant">Compte suivant</button> ${boutonInterroger(fiche.id, fiche.numero)} <button type="button" class="secondary" id="btn-fermer-fiche">Fermer la fiche</button></p>`;
      })()}
      <table><thead><tr><th>Type</th><th>N°</th><th>Libellé</th><th>Nature</th><th>Report</th><th>Lettrable</th><th>Solde USD</th><th>Solde CDF</th><th></th></tr></thead>
      <tbody>${s.comptes
        .filter((c: any) => comptePasseListePlan(c.actif, filtreListePlan))
        .map((c: any) => {
          const soldes = soldesCompteLocal(s.ecritures || [], s.comptes || [], c.id);
          return `<tr><td>${esc(typeListeCompte(c.autorise_saisie))}</td><td class="num"><button type="button" class="secondary btn-ouvrir-fiche" data-id="${esc(c.id)}">${esc(c.numero)}</button></td><td>${esc(c.libelle)}</td><td>${esc(natureCompte(c.numero, Number(c.classe || 0), c.type_compte))}</td><td>${Number(c.classe) >= 1 && Number(c.classe) <= 5 ? "Oui" : "Non"}</td><td>${Number(c.classe) === 4 ? "Oui" : "Non"}</td><td class="num">${moneyDev(soldes.usd, "USD")}</td><td class="num">${moneyDev(soldes.cdf, "CDF")}</td><td>${boutonInterroger(c.id, c.numero)}</td></tr>`;
        })
        .join("")}</tbody></table>`;
  }

  if (moduleId === "parametres-projets") {
    const axes = ((s.axes || []) as AxeProjetApp[]).filter((a) => a.type_axe === "projet");
    const bailleurs = ((s.axes || []) as AxeProjetApp[]).filter(
      (a) => a.type_axe === "bailleur" && a.actif !== false
    );
    const liens = liensConnus(s.projet_bailleurs) || [];
    const edition = axes.find((a) => a.id === projetEditionId) || null;
    const bailleurIds = edition
      ? liens.filter((l) => l.axe_projet_id === edition.id).map((l) => l.axe_bailleur_id)
      : [];
    const soldes = store.soldesFondsProjets(s) as Record<string, { natif?: { recusUsd?: number; recusCdf?: number; disponibleUsd?: number; disponibleCdf?: number } }>;
    const dateCloture =
      clotureProjetDate ||
      axes.find((a) => a.id === clotureProjetId)?.date_fin ||
      axes[0]?.date_fin ||
      "";
    return `<h2>Projets</h2>
      <p class="hint">Cycle du projet : quatre dates, préparation, fonds reçus, utilisés et disponibles, engagement avant fonds et clôture de projet. USD puis CDF, montants 0,00 avec la devise. Disponible ≥ 0 à la saisie.</p>
      ${htmlNouveauProjet({
        canWrite: canWriteAxes(user?.role),
        online,
        edit: edition,
        bailleurs,
        bailleurIds,
      })}
      <table><thead><tr><th>Code</th><th>Libellé</th><th>Ouverture</th><th>Préparation</th><th>Exécution</th><th>Fin</th><th class="num">Reçus USD</th><th class="num">Reçus CDF</th><th class="num">Disponibles USD</th><th class="num">Disponibles CDF</th></tr></thead>
      <tbody>${axes
        .map((a) => {
          const n = soldesNatifOf(soldes[a.id]);
          return `<tr><td>${esc(a.code)}</td><td>${esc(a.libelle)}</td><td>${esc(dateAffichee(a.date_ouverture))}</td><td>${esc(dateAffichee(a.date_debut_preparation))}</td><td>${esc(dateAffichee(a.date_debut_execution))}</td><td>${esc(dateAffichee(a.date_fin))}</td><td class="num">${moneyDevApp(n.recusUsd, "USD")}</td><td class="num">${moneyDevApp(n.recusCdf, "CDF")}</td><td class="num">${moneyDevApp(n.disponibleUsd, "USD")}</td><td class="num">${moneyDevApp(n.disponibleCdf, "CDF")}</td></tr>`;
        })
        .join("") || `<tr><td colspan="10">Aucun projet — sync en ligne.</td></tr>`}</tbody></table>
      ${
        canWriteAxes(user?.role)
          ? `<div class="actions">${axes
              .map((a) => `<button type="button" class="secondary btn-projet-edit" data-id="${esc(a.id)}">Modifier ${esc(a.code)}</button>`)
              .join("")}</div>`
          : ""
      }
      <table><thead><tr><th>Projet</th><th>Bailleurs</th></tr></thead>
      <tbody>${axes
        .map(
          (a) =>
            `<tr><td>${esc(a.code)}</td><td>${esc(codesBailleursProjet(s.axes || [], liens, a.id))}</td></tr>`
        )
        .join("")}</tbody></table>
      ${htmlEngagementAvantFonds({
        canWrite: canWriteAxes(user?.role),
        online,
        projets: axes,
        autorisations: engagementsCache,
      })}
      ${htmlClotureProjet({
        canClose: canWriteAxes(user?.role),
        canChooseFonds: user?.role === "administrateur",
        online,
        projets: axes,
        projetId: clotureProjetId || axes.find((a) => !a.clos)?.id || axes[0]?.id || "",
        dateCloture,
        etat: clotureProjetEtat,
      })}`;
  }

  if (moduleId === "parametres-bailleurs") {
    const bailleurs = (s.axes || []).filter((a: any) => a.type_axe === "bailleur");
    const liens = liensConnus(s.projet_bailleurs);
    const canWrite = canWriteAxes(user?.role);
    return `<h2>Bailleurs</h2>
      <p class="hint">DINAC est un bailleur parmi les autres. Les fonds propres passent par BAIL-DINAC. Un bailleur peut être rattaché à un ou plusieurs projets.</p>
      <table><thead><tr><th>Code</th><th>Libellé</th><th>Projets</th><th>Actif</th></tr></thead>
      <tbody>${bailleurs
        .map((b: any) => {
          const projets = !liens
            ? "—"
            : (s.axes || [])
                .filter((p: any) => p.type_axe === "projet" && liens.some((l) => l.axe_bailleur_id === b.id && l.axe_projet_id === p.id))
                .map((p: any) => p.code)
                .join(", ") || "aucun";
          return `<tr><td>${esc(b.code)}</td><td>${esc(b.libelle)}</td><td>${esc(projets)}</td><td>${b.actif === false ? "non" : "oui"}</td></tr>
            ${canWrite ? `<tr><td colspan="4"><button type="button" class="secondary btn-edit-bailleur" data-id="${esc(b.id)}" data-code="${esc(b.code)}" data-libelle="${esc(b.libelle)}" data-actif="${b.actif === false ? "0" : "1"}">Modifier ${esc(b.code)}</button></td></tr>` : ""}`;
        })
        .join("") || `<tr><td colspan="4">Aucun bailleur — sync en ligne.</td></tr>`}</tbody></table>
      ${
        canWrite
          ? `<form id="f-bailleur">
        <input type="hidden" name="id" id="bailleur-id" value=""/>
        <label>Code</label><input name="code" id="bailleur-code" required maxlength="40" placeholder="BAIL-EXEMPLE"/>
        <label>Libellé</label><input name="libelle" id="bailleur-libelle" required maxlength="200"/>
        <label><input type="checkbox" name="actif" id="bailleur-actif" checked/> Actif</label>
        <button type="submit" ${online ? "" : "disabled"}>Enregistrer le bailleur</button>
      </form>
      <p class="hint">BAIL-UNESCO et BAIL-DINAC gardent leur code. L’enregistrement demande la connexion.</p>`
          : `<p class="hint">La création des bailleurs est réservée à l’ordonnateur et au validateur.</p>`
      }`;
  }

  if (moduleId === "a-propos") {
    const profil = s.profil;
    return `<h2>À propos</h2>
      <table><tbody>
        <tr><td>Application</td><td>DINAC Comptable Android</td></tr>
        <tr><td>Version installée</td><td><strong>v${esc(appVersion || "—")}</strong></td></tr>
        <tr><td>Dernière sur GitHub</td><td><strong>${latestRemoteVersion ? `v${esc(latestRemoteVersion)}` : "— (vérifier)"}</strong></td></tr>
        <tr><td>Référentiel</td><td><strong>SYCEBNL</strong>${profil?.regime ? ` · ${esc(String(profil.regime).toUpperCase())}` : ""}</td></tr>
        <tr><td>Profil</td><td>${esc(String(profil?.type_entite || "projet_developpement").replace(/_/g, " "))}</td></tr>
        <tr><td>Éditeur</td><td>STICK RDC SARLU</td></tr>
        <tr><td>Connexion</td><td>${online ? "Connecté · sync auto" : "Hors ligne · cache local"}</td></tr>
        <tr><td>File sync</td><td class="num">${pending}</td></tr>
      </tbody></table>
      <p class="hint">Les APK de mise à jour sont stockés en cache app puis supprimés après installation (quand possible).</p>
      <div class="actions">
        <button type="button" id="btn-check-upd">Vérifier les mises à jour</button>
        <button type="button" class="secondary" id="btn-clean-upd">Nettoyer fichiers MAJ</button>
      </div>`;
  }

  if (moduleId === "ecritures" || moduleId === "saisie-assistee") {
    const droitsPrets = droitsJournauxCharges(journauxDroitsCache, user?.role);
    const journauxOuverts = droitsPrets
      ? journauxAutorisesSaisie(s.journaux || [], journauxDroitsCache, user?.role)
      : [];
    const portesOuvertes = portesSaisieVisibles(
      journauxOuverts.map((j) => j.code),
      user?.role
    );
    if (journalPorteSaisie === "ACHAT") {
      if (!journalPorteOuvert("ACHAT", journauxDroitsCache, user?.role)) journalPorteSaisie = "";
    } else if (journalPorteSaisie === "CHANGE") {
      if (!journalPorteOuvert("CHANGE", journauxDroitsCache, user?.role)) journalPorteSaisie = "";
    } else if (journalPorteSaisie && !portesOuvertes.includes(porteSaisieDepuisCode(journalPorteSaisie) as (typeof portesOuvertes)[number])) {
      journalPorteSaisie = "";
    }
    const achatOuvert = droitsPrets && journalPorteOuvert("ACHAT", journauxDroitsCache, user?.role);
    const changeOuvert = droitsPrets && journalPorteOuvert("CHANGE", journauxDroitsCache, user?.role);
    const porteJournaux = !droitsPrets
      ? `<p class="hint">Droits de journal non chargés.</p>`
      : portesOuvertes.length || achatOuvert || changeOuvert
        ? `${portesOuvertes
            .map((porte) => {
              const info = PORTES_SAISIE.find((p) => p.id === porte);
              return `<button type="button" class="${porte === journalPorteSaisie ? "" : "secondary"} btn-journal-porte" data-journal="${esc(porte)}">${esc(info?.label || porte)}</button>`;
            })
            .join("")}${
            achatOuvert
              ? `<button type="button" class="${journalPorteSaisie === "ACHAT" ? "" : "secondary"} btn-journal-porte" data-journal="ACHAT">Achats à crédit</button>`
              : ""
          }${
            changeOuvert
              ? `<button type="button" class="${journalPorteSaisie === "CHANGE" ? "" : "secondary"} btn-journal-porte" data-journal="CHANGE">Convertir des dollars et des francs</button>`
              : ""
          }`
        : `<p class="hint">Aucune porte ouverte.</p>`;
    const axeOpts = (type: string) => {
      const liste = (s.axes || []).filter((a: any) => a.type_axe === type);
      return liste
        .map(
          (a: any) =>
            `<option value="${esc(a.id)}">${esc(a.code)} — ${esc(a.libelle)}</option>`
        )
        .join("");
    };
    const peutSaisir = canSaisirEcritures(user?.role);
    const peutEcrireDirect = canEcrireDirectement(user?.role);
    return `<h2>Saisie des écritures · SYCEBNL</h2>
      <p class="hint">${
        peutEcrireDirect
          ? "Choisir la porte, saisir la pièce, puis écrire dans les livres ou placer au brouillard. CDF et USD restent séparés."
          : peutSaisir
            ? "Choisir la porte, saisir la pièce, placer au brouillard. CDF et USD restent séparés."
            : "Consultation seule. Le Lecteur ne saisit pas."
      }</p>
      <div class="actions">${porteJournaux}</div>
      ${
        peutSaisir
          ? ""
          : `<p class="hint">Consultation seule. La saisie des écritures est réservée à l’Ordonnateur, au Validateur et au Préparateur.</p>`
      }
      ${
        journalPorteSaisie === "CHANGE" && peutSaisir
          ? `<form id="f-change">
        <input name="journalCode" type="hidden" value="CHANGE"/>
        <label>Date</label>
        <input name="dateEcriture" type="date" required value="${new Date().toISOString().slice(0, 10)}" />
        <label>Libellé</label>
        <input name="libelle" required value="Conversion de trésorerie" />
        <label>Axe projet</label>
        <select name="axeProjetId" id="saisie-projet"><option value="">—</option>${projetsPourSaisie(s.axes || [], liensConnus(s.projet_bailleurs))
          .map((a) => `<option value="${esc(a.id)}">${esc(a.code)} — ${esc(a.libelle)}</option>`)
          .join("")}</select>
        <label>Ligne budgétaire</label>
        <select name="budgetLigneId" id="saisie-budget" required>
          <option value="">— choisir une ligne du projet —</option>
          ${(((budgetCache as { lignes?: { id?: string; code?: string; libelle?: string; axe_projet_id?: string | null; axeProjetId?: string | null; compte_prefixe?: string | null; comptePrefixe?: string | null; type_ligne?: string | null; typeLigne?: string | null; actif?: boolean }[] } | null)?.lignes || [])
            .filter((l) => l.actif !== false && axeProjetLigneBudget(l) && l.id)
            .map((l) => `<option value="${esc(l.id || "")}" data-projet="${esc(axeProjetLigneBudget(l))}" data-code="${esc(l.code || "")}" data-prefixe="${esc(l.compte_prefixe || l.comptePrefixe || "")}" data-type="${esc(typeLigneEnregistre(l) || "")}">${esc(l.code || "")} — ${esc(l.libelle || "")} · ${esc(libelleTypeLigne(typeLigneEnregistre(l)))}</option>`)
            .join(""))}
        </select>
        <label>Axe bailleur</label>
        <select name="axeBailleurId" id="saisie-bailleur" required><option value="">— choisir d’abord un projet —</option></select>
        ${htmlConversionTreso({
          comptes: (s.comptes || []) as { id: string; numero: string; libelle: string; classe?: number; actif?: boolean }[],
          tauxDirectionUsd: Number(
            (tauxCache as { tauxDirectionUsd?: number | null; tauxAchatUsd?: number | null } | null)?.tauxDirectionUsd ||
              (tauxCache as { tauxAchatUsd?: number | null } | null)?.tauxAchatUsd ||
              0
          ) || null,
          esc,
        })}
        <div style="margin-top:.75rem">
          ${
            peutEcrireDirect
              ? `<button type="submit" id="btn-livres-change">Écrire dans les livres</button> `
              : ""
          }
          <button type="submit" id="btn-save-change">Placer au brouillard</button>
        </div>
      </form>`
          : journalPorteSaisie && peutSaisir
          ? `<form id="f-ecriture">
        <label>Porte</label>
        <input name="journalCode" type="hidden" value="${esc(journalPorteSaisie)}" />
        <p><strong>${esc(journalPorteSaisie === "ACHAT" ? "Achats à crédit" : PORTES_SAISIE.find((p) => p.id === journalPorteSaisie)?.label || journalPorteSaisie)}</strong></p>
        <p class="hint">${esc(journalPorteSaisie === "ACHAT" ? "Achat à crédit : charge ou immobilisation contre fournisseur. Ce n’est pas une sortie de trésorerie. Fournisseur, projet, ligne budgétaire de dépense et date d’échéance obligatoires. CDF et USD restent séparés." : PORTES_SAISIE.find((p) => p.id === journalPorteSaisie)?.aide || "")}</p>
        <label>Date</label>
        <input name="dateEcriture" type="date" required value="${new Date().toISOString().slice(0, 10)}" />
        <label>Réf. pièce</label>
        <input name="piece" placeholder="n° facture / reçu" />
        <label>Libellé</label>
        <input name="libelle" required />
        <details>
          <summary>Justificatif</summary>
          <label>Photo / fichier pièce (optionnel)</label>
          <input name="pieceFichier" type="file" accept="image/*,.pdf" />
          <label>Motif si pas de pièce</label>
          <input name="motifAbsencePiece" placeholder="ex. reçu oral en attente" />
        </details>
        <label>Axe projet</label>
        <select name="axeProjetId" id="saisie-projet"><option value="">—</option>${projetsPourSaisie(s.axes || [], liensConnus(s.projet_bailleurs))
          .map((a) => `<option value="${esc(a.id)}">${esc(a.code)} — ${esc(a.libelle)}</option>`)
          .join("")}</select>
        <label>Ligne budgétaire</label>
        <select name="budgetLigneId" id="saisie-budget" required>
          <option value="">— choisir une ligne du projet —</option>
          ${(((budgetCache as { lignes?: { id?: string; code?: string; libelle?: string; axe_projet_id?: string | null; axeProjetId?: string | null; compte_prefixe?: string | null; comptePrefixe?: string | null; type_ligne?: string | null; typeLigne?: string | null; actif?: boolean }[] } | null)?.lignes || [])
            .filter((l) => l.actif !== false && axeProjetLigneBudget(l) && l.id)
            .map((l) => `<option value="${esc(l.id || "")}" data-projet="${esc(axeProjetLigneBudget(l))}" data-code="${esc(l.code || "")}" data-prefixe="${esc(l.compte_prefixe || l.comptePrefixe || "")}" data-type="${esc(typeLigneEnregistre(l) || "")}">${esc(l.code || "")} — ${esc(l.libelle || "")} · ${esc(libelleTypeLigne(typeLigneEnregistre(l)))}</option>`)
            .join(""))}
        </select>
        <p class="hint" id="saisie-budget-hint"></p>
        <label>Axe fonds</label>
        <select name="axeFondsId"><option value="">—</option>${axeOpts("fonds")}</select>
        <label>Axe bailleur</label>
        <select name="axeBailleurId" id="saisie-bailleur" required><option value="">— choisir d’abord un projet —</option></select>
        <p class="hint" id="saisie-bailleur-hint"></p>
        <p class="hint">${
          peutEcrireDirect
            ? "Choisir le compte par son nom, indiquer la somme, puis Écrire dans les livres ou Placer au brouillard. Le libellé officiel et le numéro restent affichés. CDF et USD restent séparés."
            : "Choisir le compte par son nom, indiquer la somme, puis Placer au brouillard. Le libellé officiel et le numéro restent affichés. CDF et USD restent séparés."
        }</p>
        <label>${journalPorteSaisie === "ACHAT" ? "Charge ou immobilisation" : journalPorteSaisie === "ENTREE" ? "Où arrivent les fonds" : journalPorteSaisie === "SORTIE" ? "Banque, caisse ou mobile money" : "Compte à débiter"}</label>
        <input id="c1" list="${journalPorteSaisie === "ACHAT" ? "dl-comptes-achat-debit" : "dl-comptes-saisie"}" placeholder="Nom ou numéro du compte" autocomplete="off" />
        ${
          journalPorteSaisie === "ACHAT"
            ? `${datalistNumerosComptes("dl-comptes-achat-debit", "ACHAT", "debit")}${datalistNumerosComptes("dl-comptes-achat-credit", "ACHAT", "credit")}`
            : datalistNumerosComptes("dl-comptes-saisie", journalPorteSaisie)
        }
        <label>Débit</label>
        <input id="d1" type="number" step="0.01" value="0" />
        <label>${journalPorteSaisie === "ACHAT" ? "Compte fournisseur" : journalPorteSaisie === "ENTREE" ? "D’où viennent les fonds" : journalPorteSaisie === "SORTIE" ? "Ce qui est payé" : "Compte à créditer"}</label>
        <input id="c2" list="${journalPorteSaisie === "ACHAT" ? "dl-comptes-achat-credit" : "dl-comptes-saisie"}" placeholder="Nom ou numéro du compte" autocomplete="off" />
        <label>Crédit</label>
        <input id="c2amt" type="number" step="0.01" value="0" />
        <label>Devise</label>
        <select id="devise-saisie"><option value="USD">USD</option><option value="CDF">CDF</option></select>
        ${htmlChoixTiersSaisie(journalPorteSaisie)}
        ${
          journalPorteSaisie === "ACHAT"
            ? `<label>Date d’échéance</label>
        <input name="dateEcheance" type="date" required />
        <p class="hint">L’échéance sert au suivi des paiements dans Échéances et retards.</p>`
            : ""
        }
        <div style="margin-top:.75rem">
          ${
            peutEcrireDirect
              ? `<button type="submit" id="btn-livres-ecriture">Écrire dans les livres</button> `
              : ""
          }
          <button type="submit" id="btn-save-ecriture">Placer au brouillard</button>
        </div>
      </form>`
          : `<p class="hint">Choisir une porte pour ouvrir la pièce.</p>`
      }
      <table style="margin-top:1rem"><thead><tr><th>Date</th><th>Libellé</th><th>Journal</th></tr></thead>
      <tbody>${
        s.ecritures
          .slice()
          .reverse()
          .slice(0, 40)
          .map(
            (e: any) =>
              `<tr><td>${esc(e.date_ecriture || e.date || "")}</td><td>${esc(e.libelle || "")}</td><td>${esc(journalLibelleAvecCode(e.journal_code || e.journal || ""))}</td></tr>`
          )
          .join("") || "<tr><td colspan=3>Aucune écriture en cache.</td></tr>"
      }</tbody></table>
      <h3>Brouillard</h3>
      <button type="button" class="secondary" id="btn-load-assistee">Actualiser le brouillard</button>
      <table><thead><tr><th>Date</th><th>Journal</th><th>Libellé</th></tr></thead>
      <tbody>${((assisteeCache?.brouillard || []) as { date_ecriture?: string; journal_code?: string; libelle?: string }[])
        .map((b) => `<tr><td>${esc(b.date_ecriture || "")}</td><td>${esc(journalLibelleAvecCode(b.journal_code || ""))}</td><td>${esc(b.libelle || "")}</td></tr>`)
        .join("") || `<tr><td colspan="3">Aucune pièce au brouillard.</td></tr>`}</tbody></table>
      <h3>Modèles</h3>
      <p class="hint">${((assisteeCache?.modeles || []) as unknown[]).length} modèle(s). Abonnements : ${((assisteeCache?.abonnements || []) as unknown[]).length}. Lot, relevé et extourne restent sur cette porte ; la validation se fait ensuite.</p>`;
  }

  if (moduleId === "echeances") {
    const data = (echeancesCache || {}) as {
      jour?: string;
      echeances?: { type_echeance?: string; libelle?: string; devise?: string; montant_principal?: string | number; date_echeance?: string; suiviLibelle?: string }[];
      achatsSansEcheance?: { libelle?: string; devise?: string; montant?: number; dateEcriture?: string; suiviLibelle?: string }[];
      salaires?: { libelle?: string; montant?: number; devise?: string; dateEcheance?: string | null; suiviLibelle?: string }[];
      budgetSuivi?: { code?: string; libelle?: string; montant?: number; devise?: string; dateEcheance?: string | null; suiviLibelle?: string }[];
    };
    const lignes = (data.echeances || []).filter((e) => e.suiviLibelle !== "Réglé");
    const sansDate = data.achatsSansEcheance || [];
    return `<h2>Échéances et retards</h2>
      <p class="hint">Jour de référence : <strong>${esc(data.jour || "—")}</strong>. Montants en devise native. L’USD s’affiche avant le CDF, avec la devise à côté du montant. Zéro : 0,00. Une échéance payée ou soldée sort des retards.</p>
      <div class="actions"><button type="button" id="btn-load-echeances" ${online ? "" : "disabled"}>Actualiser le suivi</button></div>
      ${htmlSoldesEtRetards({
        snap: s,
        cache: data,
        form: formRelance,
        canWrite: canSaisirEcritures(user?.role),
        esc,
      })}
      <table><thead><tr><th>Type</th><th>Libellé</th><th>Échéance</th><th>Suivi</th><th class="num">Montant</th></tr></thead>
      <tbody>${lignes
        .map((e) => `<tr><td>${esc(e.type_echeance || "")}</td><td>${esc(e.libelle || "")}</td><td>${esc(e.date_echeance || "Échéance à préciser")}</td><td>${esc(e.suiviLibelle || "Échéance à préciser")}</td><td class="num">${moneyDev(Number(e.montant_principal || 0), e.devise || "CDF")}</td></tr>`)
        .join("") || `<tr><td colspan="5">${online ? "Aucune échéance — actualisez le suivi." : "Hors ligne — reconnectez-vous pour charger le suivi."}</td></tr>`}</tbody></table>
      <h3>Achats à crédit — échéance à préciser</h3>
      <p class="hint">Ces achats étaient déjà présents sans date. Aucune date n’est inventée. Le montant reste inchangé.</p>
      <table><thead><tr><th>Libellé</th><th>Date de la pièce</th><th>Suivi</th><th class="num">Montant</th></tr></thead>
      <tbody>${sansDate
        .map((e) => `<tr><td>${esc(e.libelle || "")}</td><td>${esc(e.dateEcriture || "")}</td><td>${esc(e.suiviLibelle || "Échéance à préciser")}</td><td class="num">${moneyDev(Number(e.montant || 0), e.devise || "CDF")}</td></tr>`)
        .join("") || `<tr><td colspan="4">Aucun achat sans date d’échéance.</td></tr>`}</tbody></table>
      <h3>Salaires suivis</h3>
      <table><thead><tr><th>Libellé</th><th>Échéance</th><th>Suivi</th><th class="num">Montant</th></tr></thead>
      <tbody>${(data.salaires || [])
        .map((e) => `<tr><td>${esc(e.libelle || "")}</td><td>${esc(e.dateEcheance || "—")}</td><td>${esc(e.suiviLibelle || "—")}</td><td class="num">${moneyDev(Number(e.montant || 0), e.devise || "CDF")}</td></tr>`)
        .join("") || `<tr><td colspan="4">Aucun salaire suivi.</td></tr>`}</tbody></table>
      <h3>Budget suivi</h3>
      <table><thead><tr><th>Code</th><th>Libellé</th><th>Échéance</th><th>Suivi</th><th class="num">Montant</th></tr></thead>
      <tbody>${(data.budgetSuivi || [])
        .map((e) => `<tr><td>${esc(e.code || "")}</td><td>${esc(e.libelle || "")}</td><td>${esc(e.dateEcheance || "—")}</td><td>${esc(e.suiviLibelle || "—")}</td><td class="num">${moneyDev(Number(e.montant || 0), e.devise || "CDF")}</td></tr>`)
        .join("") || `<tr><td colspan="5">Aucune ligne de budget suivie.</td></tr>`}</tbody></table>`;
  }

  if (moduleId === "journaux") {
    const portes = journauxVisiblesConsultation(s.journaux || []);
    const selectedPorte = journalFilterPorte || portes[0]?.code || "OD";
    const pieces = piecesDuPorte(s.ecritures || [], s.journaux || [], selectedPorte).slice(0, 80);
    const peutCreerJournal = user?.role === "administrateur" || user?.role === "validateur";
    return `<h2>Journaux</h2>
      <p class="page-sub">Un journal créé apparaît ensuite dans la Saisie des écritures.</p>
      ${
        peutCreerJournal
          ? `<form id="f-journal">
        <h3>Créer un journal</h3>
        <label>Code <input name="code" maxlength="8" required placeholder="ex. SA"/></label>
        <label>Libellé <input name="libelle" required placeholder="ex. Salaires"/></label>
        <label>Type <select name="type_journal">
          <option value="OD">Opérations diverses</option>
          <option value="BANQUE">Banque</option>
          <option value="CAISSE">Caisse</option>
          <option value="MOBILE_MONEY">Mobile Money</option>
          <option value="ACHAT">Achats</option>
          <option value="VENTE">Ventes</option>
        </select></label>
        <button type="submit">Créer le journal</button>
      </form>`
          : ""
      }
      <label>Journal <select id="jnl-filter">${portes
        .map((j) => `<option value="${esc(j.code)}"${j.code === selectedPorte ? " selected" : ""}>${esc(j.libelle)}</option>`)
        .join("")}</select></label>
      <table><thead><tr><th>Journal</th><th class="num">Nb</th></tr></thead>
      <tbody>${portes
        .map((j) => `<tr><td>${esc(j.libelle)}</td><td class="num">${piecesDuPorte(s.ecritures || [], s.journaux || [], j.code).length}</td></tr>`)
        .join("")}</tbody></table>
      <h3>Pièces du journal</h3>
      <table><thead><tr><th>Date</th><th>Journal</th><th>N°</th><th>Pièce</th><th>Libellé</th><th class="num">Montant</th></tr></thead>
      <tbody>${pieces
        .map((e: any) => {
          return `<tr><td>${esc(e.date_ecriture || "")}</td><td>${esc(journalLibelleAvecCode(e.journal_code || selectedPorte))}</td><td class="num">${esc(String(e.numero || ""))}</td><td>${esc(referencePieceJournal({ ...e, journal_code: e.journal_code || selectedPorte }) || "—")}</td><td>${esc(e.libelle || "")}</td><td class="num">${montantPieceLignes(e.lignes, s.comptes)}</td></tr>`;
        })
        .join("") || `<tr><td colspan="6">Aucune pièce</td></tr>`}</tbody></table>`;
  }

  if (moduleId === "grand-livre") {
    const rows: string[] = [];
    const moisMap = new Map<string, { debitCdf: number; creditCdf: number; debitUsd: number; creditUsd: number }>();
    for (const e of ecrituresFiltrees(s)) {
      for (const l of e.lignes || []) {
        const id = l.compte_id || l.compteId || "";
        if (glCompteId && id !== glCompteId) continue;
        const compte = s.comptes.find((c: any) => c.id === id);
        const devise = String(l.devise || compte?.devise || "CDF").toUpperCase() === "USD" ? "USD" : "CDF";
        const autres = [
          ...new Set(
            (e.lignes || [])
              .filter((autre: any) => {
                const autreId = autre.compte_id || autre.compteId || "";
                return autreId && autreId !== id;
              })
              .map((autre: any) => {
                const autreCompte = s.comptes.find((c: any) => c.id === (autre.compte_id || autre.compteId));
                return autreCompte?.numero || "";
              })
              .filter(Boolean)
          ),
        ];
        const contrepartie = String(autres.length === 1 ? autres[0] : autres.length > 1 ? "Multiples" : "—");
        rows.push(
          `<tr><td>${esc(e.date_ecriture || "")}</td><td>${esc(compte?.numero || id)}</td><td>${esc(e.piece || "—")}</td><td>${esc(contrepartie)}</td><td>${esc(l.lettrage || "—")}</td><td class="num">${moneyDev(l.debit || 0, devise)}</td><td class="num">${moneyDev(l.credit || 0, devise)}</td></tr>`
        );
        const mois = String(e.date_ecriture || "").slice(0, 7);
        const prev = moisMap.get(mois) || { debitCdf: 0, creditCdf: 0, debitUsd: 0, creditUsd: 0 };
        if (devise === "USD") {
          prev.debitUsd += Number(l.debit || 0);
          prev.creditUsd += Number(l.credit || 0);
        } else {
          prev.debitCdf += Number(l.debit || 0);
          prev.creditCdf += Number(l.credit || 0);
        }
        moisMap.set(mois, prev);
        if (rows.length >= 80) break;
      }
      if (rows.length >= 80) break;
    }
    const totauxMensuels = [...moisMap.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(
        ([mois, t]) =>
          `<tr><td>${esc(mois)}</td><td class="num">${moneyDev(t.debitUsd, "USD")}</td><td class="num">${moneyDev(t.creditUsd, "USD")}</td><td class="num">${moneyDev(t.debitCdf, "CDF")}</td><td class="num">${moneyDev(t.creditCdf, "CDF")}</td></tr>`
      )
      .join("");
    const compteGl = (s.comptes || []).find((c: any) => c.id === glCompteId);
    return `<h2>Grand livre</h2>
      <p class="hint">Filtres projet, fonds et bailleur. Chaque montant porte CDF ou USD.${
        compteGl ? ` Compte ${esc(compteGl.numero)} ${esc(compteGl.libelle)}.` : ""
      }</p>
      <label>Compte <input id="gl-compte" list="dl-gl-compte" value="${esc(((s.comptes || []).find((c: any) => c.id === glCompteId) || {}).numero || "")}" placeholder="Numéro, vide = tous les comptes" autocomplete="off" />${datalistNumerosComptes("dl-gl-compte")}</label>
      <button type="button" class="secondary" id="btn-gl">Afficher</button>
      ${htmlFiltresAxes(s, "gl")}
      <table><thead><tr><th>Date</th><th>Compte</th><th>Pièce</th><th>Contrepartie</th><th>Lettrage</th><th>D</th><th>C</th></tr></thead>
      <tbody>${rows.join("") || "<tr><td colspan=7>Pas de mouvements.</td></tr>"}</tbody></table>
      <h3>Totaux mensuels</h3>
      <table><thead><tr><th>Mois</th><th>Débit USD</th><th>Crédit USD</th><th>Débit CDF</th><th>Crédit CDF</th></tr></thead>
      <tbody>${totauxMensuels || "<tr><td colspan=5>Aucun total mensuel</td></tr>"}</tbody></table>`;
  }

  if (moduleId === "balance") {
    type Row = { libelle: string; d: number; c: number; devise: string };
    const map = new Map<string, Row>();
    for (const e of ecrituresFiltrees(s)) {
      for (const l of e.lignes || []) {
        const id = l.compte_id || l.compteId || "";
        const compte = s.comptes.find((c: any) => c.id === id);
        const devise = String(l.devise || compte?.devise || "CDF").toUpperCase();
        const key = `${compte?.numero || id || "?"}::${devise}`;
        const row = map.get(key) || {
          libelle: compte?.libelle || "",
          d: 0,
          c: 0,
          devise,
        };
        row.d += Number(l.debit || 0);
        row.c += Number(l.credit || 0);
        map.set(key, row);
      }
    }
    const rows = [...map.entries()].slice(0, 120);
    const byDev = new Map<string, [string, Row][]>();
    for (const entry of rows) {
      const [, r] = entry;
      if (!byDev.has(r.devise)) byDev.set(r.devise, []);
      byDev.get(r.devise)!.push(entry);
    }
    const blocks = [...byDev.keys()]
      .sort((a, b) => (a === "USD" ? -1 : b === "USD" ? 1 : a.localeCompare(b)))
      .map((dev) => {
        const list = byDev.get(dev) || [];
        return `<h3>Situation ${esc(dev)}</h3>
      <table><thead><tr><th>Compte</th><th class="num">D ${esc(dev)}</th><th class="num">C ${esc(dev)}</th></tr></thead>
      <tbody>${
        list
          .map(
            ([key, r]) =>
              `<tr><td>${esc(key.split("::")[0])} ${esc(r.libelle)}</td><td class="num">${moneyDev(r.d, dev)}</td><td class="num">${moneyDev(r.c, dev)}</td></tr>`
          )
          .join("") || `<tr><td colspan=3>Pas de mouvements ${esc(dev)}.</td></tr>`
      }</tbody></table>`;
      })
      .join("");
    return `<h2>Balance</h2>
      <p class="hint">Soldes natifs par devise (CDF / USD). Filtres projet, fonds et bailleur.</p>
      ${htmlFiltresAxes(s, "bal")}
      ${blocks || "<p>Pas de mouvements.</p>"}`;
  }

  if (moduleId === "tiers") {
    const selected = auxiliaireTiersId || s.tiers[0]?.id || "";
    const mouvements = selected ? mouvementsTiers(s, selected) : [];
    const canWrite = ["administrateur", "validateur", "saisie"].includes(user?.role || "");
    const codeSuivant = prochainCodeTiers(tiersTypeNouveau, s.tiers || []);
    return `<h2>Auxiliaire (tiers)</h2>
      <p class="hint">Fournisseurs, clients, prestataires et autres tiers. Le personnel s’ajoute dans Paramètres RH ou RH — paiements des salaires. Lettrage manuel, rapprochements et pré-lettrage.</p>
      ${
        canWrite
          ? `<form id="f-tiers">
        <label>Code</label>
        <input name="code" id="code-tiers-suivant" readonly value="${esc(codeSuivant)}" />
        <label>Nom</label>
        <input name="nom" required />
        <label>Type</label>
        <select name="type_tiers" id="type-tiers-nouveau">${typesTiersSansAgent()
          .map((t) => `<option value="${t}"${t === tiersTypeNouveau ? " selected" : ""}>${t}</option>`)
          .join("")}</select>
        <p class="hint">Le code est automatique et suit le dernier code de ce type.</p>
        <button type="submit">Ajouter</button>
      </form>`
          : ""
      }
      <label>Tiers <select id="aux-tiers">${s.tiers
        .map((t: any) => `<option value="${esc(t.id || "")}"${t.id === selected ? " selected" : ""}>${esc(t.code)} — ${esc(t.nom)}</option>`)
        .join("")}</select></label>
      <table><thead><tr><th>Code</th><th>Nom</th><th>Type</th></tr></thead>
      <tbody>${
        s.tiers
          .map((t: any) => `<tr><td>${esc(t.code)}</td><td>${esc(t.nom)}</td><td>${esc(t.type_tiers || "")}</td></tr>`)
          .join("") || "<tr><td colspan=3>Aucun tiers.</td></tr>"
      }</tbody></table>
      ${htmlAuxiliaireLettrage({
        mouvements,
        groupes: auxiliaireGroupes,
        mode: auxiliaireMode,
        ecartes: auxiliaireEcartes,
        canWrite,
        money: (n, devise) => moneyDev(n, devise || "CDF"),
        esc,
      })}`;
  }

  if (moduleId === "parametres-rh") {
    const projets = ((s.axes || []) as AxeProjetApp[]).filter((a) => a.type_axe === "projet");
    const canWriteRh = ["administrateur", "validateur", "saisie"].includes(user?.role || "");
    return `${htmlPersonnel({
      canWrite: canWriteRh,
      online,
      fiches: personnelCache,
      projets,
      titre: "Paramètres RH",
    })}
      <p class="hint">${online ? "SMIG et barème se chargent depuis le serveur." : "Hors ligne — le SMIG se synchronise à la reconnexion."}</p>
      <div id="rh-smig-box" class="hint">SMIG : —</div>
      <div class="actions">
        <button type="button" id="btn-rh-smig" ${online ? "" : "disabled"}>Charger SMIG / barème</button>
        <button type="button" class="secondary drawer-item-jump" data-mod="rh">RH — paiements des salaires</button>
      </div>`;
  }

  if (moduleId === "parametres-change") {
    const t = (tauxCache || {}) as { date?: string; tauxAchatUsd?: number | null; tauxVenteUsd?: number | null };
    return `<h2>Taux de change</h2>
      <p class="hint">Deux taux en FC pour 1 USD : achat et vente. Les montants restent en devise native.</p>
      <table><tbody>
        <tr><td>Date d’effet</td><td>${esc(t.date || "—")}</td></tr>
        <tr><td>Achat USD</td><td>${t.tauxAchatUsd != null ? money(Number(t.tauxAchatUsd)) : "—"} FC / 1 USD</td></tr>
        <tr><td>Vente USD</td><td>${t.tauxVenteUsd != null ? money(Number(t.tauxVenteUsd)) : "—"} FC / 1 USD</td></tr>
      </tbody></table>
      <div class="actions"><button type="button" id="btn-load-taux" ${online ? "" : "disabled"}>Actualiser depuis le serveur</button></div>`;
  }

  if (moduleId === "parametres-budget") {
    const lignes = ((budgetCache as { lignes?: { id?: string; code?: string; libelle?: string; compte_prefixe?: string; comptePrefixe?: string; montant_previsionnel?: number; montantPrevisionnel?: number; montant_previsionnel_usd?: number; montantPrevisionnelUsd?: number; type_ligne?: string | null; typeLigne?: string | null; phase_projet?: string | null; phaseProjet?: string | null; axe_projet_id?: string | null; axe_code?: string | null; actif?: boolean }[] } | null)?.lignes || []);
    const canWrite = canWriteBudget(user?.role);
    const axesBudget = (s.axes || []).filter(
      (a: { type_axe?: string }) =>
        a.type_axe === "projet" || a.type_axe === "fonds" || a.type_axe === "bailleur"
    );
    const realisePrefixe = (prefixe: string) => {
      const p = String(prefixe || "").trim();
      let cdf = 0;
      let usd = 0;
      if (!p) return { cdf, usd };
      for (const e of s.ecritures || []) {
        for (const l of e.lignes || []) {
          const compte = (s.comptes || []).find(
            (c: { id?: string }) => c.id === (l.compte_id || l.compteId)
          );
          const numero = String(compte?.numero || "");
          if (!numero.startsWith(p)) continue;
          const devise =
            String(l.devise || compte?.devise || "CDF").toUpperCase() === "USD"
              ? "USD"
              : "CDF";
          const debit = Number(l.debit || 0);
          const credit = Number(l.credit || 0);
          const classe = Number(compte?.classe || numero[0] || 0);
          const delta = classe === 7 ? credit - debit : debit - credit;
          if (devise === "USD") usd += delta;
          else cdf += delta;
        }
      }
      return {
        cdf: Math.round(cdf * 100) / 100,
        usd: Math.round(usd * 100) / 100,
      };
    };
    return `<h2>Budget prévisionnel</h2>
      <p class="hint">Le libellé, le projet, le type Ressource ou Dépense et les montants suffisent. Aucun code de compte n’est demandé. Saisir l’USD en premier, le CDF ensuite. Les deux montants restent séparés, sans conversion.</p>
      ${(() => {
        const n = lignes.filter((l) => !typeLigneEnregistre(l)).length;
        return n > 0
          ? `<p class="hint" style="color:#8b2e2e">${n} ligne${n > 1 ? "s" : ""} sans type. Le libellé reste lisible, avec « Type à préciser ». Aucun code de compte n’est demandé.</p>`
          : "";
      })()}
      <div class="actions"><button type="button" id="btn-load-budget" ${online ? "" : "disabled"}>Charger le budget</button></div>
      <table><thead><tr><th>Code</th><th>Libellé</th><th>Type</th><th>Phase</th><th>Projet</th><th>Préfixe</th><th class="num">Prévisionnel USD</th><th class="num">Prévisionnel CDF</th><th class="num">Engagement USD</th><th class="num">Engagement CDF</th>${canWrite && online ? "<th></th>" : ""}</tr></thead>
      <tbody>${lignes
        .map((l) => {
          const type = typeLigneEnregistre(l);
          const prevUsd = Number(l.montant_previsionnel_usd ?? l.montantPrevisionnelUsd ?? 0);
          const prev = Number(l.montant_previsionnel ?? l.montantPrevisionnel ?? 0);
          const engUsd = Number((l as { montant_engagement_usd?: number; montantEngagementUsd?: number }).montant_engagement_usd ?? (l as { montantEngagementUsd?: number }).montantEngagementUsd ?? 0);
          const engCdf = Number((l as { montant_engagement?: number; montantEngagement?: number }).montant_engagement ?? (l as { montantEngagement?: number }).montantEngagement ?? 0);
          const pref = l.compte_prefixe || l.comptePrefixe || "";
          const phase = l.phase_projet || l.phaseProjet || "";
          return `<tr><td>${esc(l.code || "")}</td><td>${esc(l.libelle || "")}</td><td${type ? "" : ` style="color:#8b2e2e"`}>${esc(libelleTypeLigne(type))}</td><td>${esc(type === "depense" ? libellePhaseApp(phase) || "à préciser" : "")}</td><td>${esc(l.axe_code || "—")}</td><td>${esc(pref)}</td><td class="num">${moneyDev(prevUsd, "USD")}</td><td class="num">${moneyDev(prev, "CDF")}</td><td class="num">${moneyDev(engUsd, "USD")}</td><td class="num">${moneyDev(engCdf, "CDF")}</td>${
            canWrite && online
              ? `<td><button type="button" class="secondary btn-budget-edit" data-id="${esc(l.id || "")}" data-code="${esc(l.code || "")}" data-libelle="${esc(l.libelle || "")}" data-prefixe="${esc(pref)}" data-type="${esc(type || "")}" data-phase="${esc(phase)}" data-montant-usd="${prevUsd}" data-montant="${prev}" data-axe="${esc(l.axe_projet_id || "")}">Modifier</button></td>`
              : ""
          }</tr>`;
        })
        .join("") || `<tr><td colspan="11">${online ? "Aucune ligne — chargez le budget." : "Hors ligne — budget non chargé."}</td></tr>`}</tbody></table>
      <div class="actions"><button type="button" class="secondary" id="btn-export-execution" ${online ? "" : "disabled"}>Export exécution CSV</button></div>
      <h3>Exécution</h3>
      <p class="hint">L’USD se compare au budget USD. Le CDF se compare au budget CDF. L’engagement se lit en USD et en CDF, sans conversion.</p>
      <table><thead><tr><th>Code</th><th>Type</th><th class="num">Budget USD</th><th class="num">Budget CDF</th><th class="num">Eng. USD</th><th class="num">Eng. CDF</th><th class="num">Réalisé USD</th><th class="num">Réalisé CDF</th><th class="num">Disponible USD</th><th class="num">Disponible CDF</th></tr></thead>
      <tbody>${lignes
        .map((l) => {
          const type = typeLigneEnregistre(l);
          const prevUsd = Number(l.montant_previsionnel_usd ?? l.montantPrevisionnelUsd ?? 0);
          const prev = Number(l.montant_previsionnel ?? l.montantPrevisionnel ?? 0);
          const engUsd = Number((l as { montant_engagement_usd?: number; montantEngagementUsd?: number }).montant_engagement_usd ?? (l as { montantEngagementUsd?: number }).montantEngagementUsd ?? 0);
          const engCdf = Number((l as { montant_engagement?: number; montantEngagement?: number }).montant_engagement ?? (l as { montantEngagement?: number }).montantEngagement ?? 0);
          const realise = realisePrefixe(l.compte_prefixe || l.comptePrefixe || "");
          const realUsd = realise.usd + Math.max(0, engUsd);
          const realCdf = realise.cdf + Math.max(0, engCdf);
          return `<tr><td>${esc(l.code || "")}</td><td>${esc(libelleTypeLigne(type))}</td><td class="num">${moneyDev(prevUsd, "USD")}</td><td class="num">${moneyDev(prev, "CDF")}</td><td class="num">${moneyDev(engUsd, "USD")}</td><td class="num">${moneyDev(engCdf, "CDF")}</td><td class="num">${moneyDev(realUsd, "USD")}</td><td class="num">${moneyDev(realCdf, "CDF")}</td><td class="num">${moneyDev(prevUsd - realUsd, "USD")}</td><td class="num">${moneyDev(prev - realCdf, "CDF")}</td></tr>`;
        })
        .join("") || `<tr><td colspan="10">Aucune ligne.</td></tr>`}</tbody></table>
      ${
        canWrite && online
          ? `<form id="f-budget" style="margin-top:.75rem">
        <input type="hidden" name="id" id="budget-id" value=""/>
        <label>Libellé</label><input name="libelle" id="budget-libelle" required placeholder="Achats"/>
        <label>Projet ou financement</label><select name="axeFinancementId" id="budget-axe" required><option value="">—</option>${axesBudget
          .map(
            (a: { id: string; code: string; libelle: string; type_axe: string }) =>
              `<option value="${esc(a.id)}" data-type="${esc(a.type_axe)}">${esc(a.code)} — ${esc(a.libelle)}</option>`
          )
          .join("")}</select>
        <label>Type</label><select name="typeLigne" id="budget-type" required><option value="">— Choisir —</option><option value="ressource">Ressource</option><option value="depense">Dépense</option></select>
        <label>Phase</label><select name="phaseProjet" id="budget-phase"><option value="">—</option><option value="preparation">Préparation</option><option value="execution">Exécution</option></select>
        <label>Montant prévisionnel (USD)</label><input name="montantPrevisionnelUsd" id="budget-montant-usd" type="number" step="0.01" min="0" required value="0"/>
        <label>Montant prévisionnel (CDF)</label><input name="montantPrevisionnel" id="budget-montant" type="number" step="0.01" min="0" required value="0"/>
        <label>Engagement (USD)</label><input name="montantEngagementUsd" id="budget-engagement-usd" type="number" step="0.01" min="0" value="0"/>
        <label>Engagement (CDF)</label><input name="montantEngagement" id="budget-engagement" type="number" step="0.01" min="0" value="0"/>
        <button type="submit">Enregistrer la ligne</button>
      </form>`
          : `<p class="hint">${online ? "Consultation seule pour ce rôle." : "Hors ligne — budget en cache local."}</p>`
      }
      ${htmlPartDesBailleurs({
        canWrite,
        online,
        projets: axesBudget.filter((a: { type_axe?: string }) => a.type_axe === "projet"),
        bailleurs: (s.axes || []).filter((a: { type_axe?: string }) => a.type_axe === "bailleur"),
        liens: liensConnus(s.projet_bailleurs) || [],
        lignes,
        parts: Array.isArray((budgetCache as { parts?: PartBailleurApp[] } | null)?.parts)
          ? ((budgetCache as { parts?: PartBailleurApp[] }).parts as PartBailleurApp[])
          : [],
        projetId: complementProjetId,
        saisie: complementSaisie,
        message: complementMsg,
        erreur: complementErr,
      })}`;
  }

  if (moduleId === "aide") {
    return `<h2>Guide / FAQ</h2>
      <p>Saisie : ouvrir Saisie des écritures, puis choisir le journal réel. Banque, Caisse, Mobile Money, Opérations diverses et Reports à-nouveaux sont le départ. Un journal créé ensuite apparaît seul.</p>
      <p>Les journaux s’affichent avec leur code réel. Les montants CDF et USD restent séparés.</p>
      <p>Hors ligne, le travail continue sur le cache. Dès le retour Internet, la synchronisation reprend toute seule.</p>
      <p>À propos affiche la version installée et permet de vérifier les mises à jour. L’APK de mise à jour est retiré après installation.</p>`;
  }

  if (moduleId === "rh") {
    const projets = ((s.axes || []) as AxeProjetApp[]).filter((a) => a.type_axe === "projet");
    const canWriteRh = ["administrateur", "validateur", "saisie"].includes(user?.role || "");
    return `${htmlPersonnel({
      canWrite: canWriteRh,
      online,
      fiches: personnelCache,
      projets,
      titre: "RH — paiements des salaires",
    })}
      <p class="hint">La paie reste le bulletin, l’ordre, puis la saisie 641 / 421. Ajouter le personnel se fait ici.</p>
      <div class="actions">
        <button type="button" class="secondary drawer-item-jump" data-mod="saisie-assistee">Saisie des écritures</button>
        <button type="button" class="secondary drawer-item-jump" data-mod="parametres-rh">Paramètres RH</button>
      </div>`;
  }

  if (moduleId === "utilisateurs") {
    return `<h2>Droits / utilisateurs</h2>
      <p>Session : <strong>${esc(user?.nomComplet || "")}</strong> · rôle <strong>${esc(user?.role || "")}</strong></p>
      <p class="hint">Gestion des 5 comptes nominatifs : web (admin). L’app respecte le rôle de la session locale.</p>
      <h3>Droits par journal</h3>
      <p>Journaux ouverts à votre compte. Sans restriction, les journaux réels restent ouverts, y compris un journal créé ensuite. L’ordonnateur pose les droits sur le web.</p>
      <p>${
        journauxDroitsCache
          ? journauxDroitsCache.restreint
            ? (journauxDroitsCache.journaux || []).map((j) => esc(journalLibelleAvecCode(j))).join(" · ") || "Aucun journal de saisie ouvert."
            : "Aucune restriction de journal n’est posée."
          : online
            ? "Lecture des droits en cours."
            : "Hors ligne — droits de journal non chargés."
      }</p>`;
  }

  if (moduleId === "tracabilite") {
    return `<h2>Traçabilité</h2>
      <table><thead><tr><th>Quand</th><th>Action</th><th>Entité</th></tr></thead>
      <tbody>${
        (s.audit || [])
          .slice(0, 60)
          .map(
            (a: any) =>
              `<tr><td>${esc(String(a.cree_le || "").slice(0, 19))}</td><td>${esc(a.action || "")}</td><td>${esc(a.entite || "")}</td></tr>`
          )
          .join("") || "<tr><td colspan=3>Aucun audit en cache — sync auto au retour Internet.</td></tr>"
      }</tbody></table>`;
  }

  if (moduleId === "banque") {
    const comptes = s.banque?.comptes_bancaires || [];
    const releves = s.banque?.releves || [];
    const canWriteBanque =
      user?.role === "administrateur" || user?.role === "validateur" || user?.role === "tresorerie";
    const propositions = rapprochementCache?.propositions || [];
    return `<h2>Rapprochement bancaire</h2>
      <p>Une proposition automatique n’est pointée qu’après validation. Un relevé CDF ne se rapproche pas d’une écriture USD.</p>
      <label>Compte banque
        <select id="banque-compte">${comptes
          .map((c: { id?: string; code?: string; libelle?: string }) => {
            const id = String(c.id || "");
            return `<option value="${esc(id)}"${id === compteBanqueActif() ? " selected" : ""}>${esc(c.code || c.libelle || "")}</option>`;
          })
          .join("")}</select>
      </label>
      <div class="actions">
        <button type="button" class="secondary" id="btn-rapprochement-auto">Proposer le rapprochement automatique</button>
        ${
          canWriteBanque && propositions.length > 0
            ? `<button type="button" id="btn-pointer-rapprochement">Pointer les rapprochements proposés</button>`
            : ""
        }
      </div>
      ${rapprochementCache?.message ? `<p class="okmsg">${esc(rapprochementCache.message)}</p>` : ""}
      ${
        propositions.length
          ? `<table><thead><tr><th>Montant</th><th>Devise</th></tr></thead><tbody>${propositions
              .map(
                (p) =>
                  `<tr><td class="num">${money(Number(p.montant || 0))}</td><td>${esc(p.devise || "—")}</td></tr>`
              )
              .join("")}</tbody></table>`
          : ""
      }
      <h3 class="subh">Comptes</h3>
      <table><thead><tr><th>Libellé</th><th>N°</th></tr></thead>
      <tbody>${
        comptes
          .map(
            (c: any) =>
              `<tr><td>${esc(c.libelle || c.nom || "")}</td><td>${esc(c.numero || "")}</td></tr>`
          )
          .join("") || "<tr><td colspan=2>Aucun compte bancaire.</td></tr>"
      }</tbody></table>
      <h3 class="subh">Relevés (cache)</h3>
      <table><thead><tr><th>Date</th><th>Libellé</th><th>Devise</th></tr></thead>
      <tbody>${
        releves
          .filter((r: { compte_bancaire_id?: string }) => {
            return !compteBanqueActif() || !r.compte_bancaire_id || r.compte_bancaire_id === compteBanqueActif();
          })
          .slice(0, 40)
          .map(
            (r: any) =>
              `<tr><td>${esc(r.date || r.date_operation || "")}</td><td>${esc(r.libelle || "")}</td><td>${esc(r.devise || "—")}</td></tr>`
          )
          .join("") || "<tr><td colspan=3>Aucun relevé.</td></tr>"
      }</tbody></table>`;
  }

  if (moduleId === "etats") {
    const axesEcritures = ecrituresFiltrees(s);
    const exercices = [...(s.exercices || [])].sort((a: any, b: any) =>
      String(b.date_debut || b.dateDebut || "").localeCompare(
        String(a.date_debut || a.dateDebut || "")
      )
    );
    const courant = exerciceCourantDepuisListe(s.exercices || []);
    const n1 = courant
      ? exercices.find(
          (e: any) =>
            e.id !== courant.id &&
            String(e.date_debut || e.dateDebut || "") <
              String(courant.date_debut || courant.dateDebut || "")
        ) || null
      : null;
    const filtrerExercice = (exercice: any) => {
      if (!exercice) return axesEcritures;
      const id = exercice.id;
      const debut = exercice.date_debut || exercice.dateDebut;
      const fin = exercice.date_fin || exercice.dateFin;
      return axesEcritures.filter((e: any) => {
        if (id && e.exercice_id === id) return true;
        const date = e.date_ecriture || e.date || "";
        if (debut && fin && date) return date >= debut && date <= fin;
        return !id;
      });
    };
    const ecritures = filtrerExercice(courant);
    const er = computeEmploisRessources(ecritures, s.comptes);
    const reco = computeRecoTresorerie(
      ecritures,
      s.comptes,
      (courant && (courant.date_debut || courant.dateDebut)) || null
    );
    const profil = s.profil;
    const bilanN = computeBilanSycebnl(ecritures, s.comptes, {
      date: (courant && (courant.date_fin || courant.dateFin)) || new Date().toISOString().slice(0, 10),
      libelleEntite: profil?.libelle || "DINAC",
      exercice: (courant && (courant.libelle || courant.code)) || "",
      exerciceN1: (n1 && (n1.libelle || n1.code)) || "",
    });
    const bilanN1 = n1
      ? computeBilanSycebnl(filtrerExercice(n1), s.comptes, {
          date: n1.date_fin || n1.dateFin || "",
          libelleEntite: profil?.libelle || "DINAC",
          exercice: n1.libelle || n1.code || "",
        })
      : null;
    const bilan = appliquerComparatifN1(bilanN, bilanN1);
    const cmp = !!bilan.comparatif;
    const annexes = buildAnnexesSycebnl({
      comparatif: cmp,
      exerciceN1: bilan.exerciceN1,
      axesResume: `Axes : ${(s.axes || []).map((a: any) => a.code).join(", ") || "—"}`,
    });
    const posteHtml = (cote: any) =>
      (cote.postes || [])
        .map(
          (p: any) =>
            `<tr><td colspan="2"><strong>${esc(p.libelle)}</strong></td><td class="num"><strong>${moneyDev(p.montantUsd || 0, "USD")}</strong></td><td class="num"><strong>${moneyDev(p.montantCdf || 0, "CDF")}</strong></td>${
              cmp
                ? `<td class="num"><strong>${moneyDev(p.montantUsdN1 || 0, "USD")}</strong></td><td class="num"><strong>${moneyDev(p.montantCdfN1 || 0, "CDF")}</strong></td>`
                : ""
            }</tr>` +
            (p.lignes || [])
              .map(
                (l: any) =>
                  `<tr><td class="num">${esc(l.numero)} ${boutonInterroger("", l.numero)}</td><td>${esc(l.libelle)}</td><td class="num">${moneyDev(l.montantUsd || 0, "USD")}</td><td class="num">${moneyDev(l.montantCdf || 0, "CDF")}</td>${
                    cmp
                      ? `<td class="num">${moneyDev(l.montantUsdN1 || 0, "USD")}</td><td class="num">${moneyDev(l.montantCdfN1 || 0, "CDF")}</td>`
                      : ""
                  }</tr>`
              )
              .join("")
        )
        .join("");
    const headBilan = cmp
      ? `<th>N°</th><th>Poste</th><th>USD</th><th>CDF</th><th>USD N−1</th><th>CDF N−1</th>`
      : `<th>N°</th><th>Poste</th><th>USD</th><th>CDF</th>`;
    const spanBilan = cmp ? 6 : 4;
    return `<h2>États · OHADA SYCEBNL</h2>
      <p class="hint">Bilan professionnel + CDR / Emplois–ressources. USD puis CDF natifs, y compris le comparatif. Filtres projet, fonds et bailleur.</p>
      ${htmlFiltresAxes(s, "eta")}
      <div class="actions"><button type="button" id="btn-export-execution" ${online ? "" : "disabled"}>Export exécution CSV</button></div>
      <h3 class="subh">Bilan</h3>
      <p class="${bilan.equilibre ? "okmsg" : "err"}">${bilan.equilibre ? "Bilan équilibré en unité monétaire légale" : `Écart ${moneyDev(bilan.ecart, "CDF")}`}</p>
      <p class="hint">Bilans observables USD puis CDF. Le bilan légal reste en francs : devise d’origine, puis contrevaleur. Réconciliation : caisse 571 et mobile money 552. Les paiements USD restent visibles.</p>
      <h4>ACTIF observable · ${moneyCdfUsd(bilan.actif.totalCdf || 0, bilan.actif.totalUsd || 0)}</h4>
      <table><thead><tr>${headBilan}</tr></thead>
      <tbody>${posteHtml(bilan.actif) || `<tr><td colspan=${spanBilan}>—</td></tr>`}</tbody></table>
      <h4>PASSIF observable · ${moneyCdfUsd(bilan.passif.totalCdf || 0, bilan.passif.totalUsd || 0)}</h4>
      <table><thead><tr>${headBilan}</tr></thead>
      <tbody>${posteHtml(bilan.passif) || `<tr><td colspan=${spanBilan}>—</td></tr>`}</tbody></table>
      <h4>Bilan légal en francs</h4>
      <p class="hint">Devise d’origine USD puis CDF, puis contrevaleur en francs. La contrevaleur ne cache pas la devise d’origine.</p>
      ${(["actif", "passif"] as const)
        .map((cote) => {
          const bloc = bilan[cote];
          const rows = (bloc.postes || [])
            .map(
              (p: any) =>
                `<tr><td colspan="2"><strong>${esc(p.libelle)}</strong></td><td class="num"><strong>${moneyDev(p.montantUsd || 0, "USD")}</strong></td><td class="num"><strong>${moneyDev(p.montantCdf || 0, "CDF")}</strong></td><td class="num"><strong>${moneyDev(p.montant || 0, "CDF")}</strong></td></tr>` +
                (p.lignes || [])
                  .map(
                    (l: any) =>
                      `<tr><td class="num">${esc(l.numero)}</td><td>${esc(l.libelle)}</td><td class="num">${moneyDev(l.montantUsd || 0, "USD")}</td><td class="num">${moneyDev(l.montantCdf || 0, "CDF")}</td><td class="num">${moneyDev(l.montant || 0, "CDF")}</td></tr>`
                  )
                  .join("")
            )
            .join("");
          return `<h4>${cote === "actif" ? "ACTIF" : "PASSIF"} légal</h4>
      <table><thead><tr><th>N°</th><th>Poste</th><th>USD d’origine</th><th>CDF d’origine</th><th>Contrevaleur francs</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="5">—</td></tr>`}
      <tr><td colspan="2"><strong>Total</strong></td><td class="num"><strong>${moneyDev(bloc.totalUsd || 0, "USD")}</strong></td><td class="num"><strong>${moneyDev(bloc.totalCdf || 0, "CDF")}</strong></td><td class="num"><strong>${moneyDev(bloc.total || 0, "CDF")}</strong></td></tr>
      </tbody></table>`;
        })
        .join("")}
      <h3 class="subh">Réconciliation de trésorerie</h3>
      <p class="${reco.equilibreMouvements ? "okmsg" : "err"}">${reco.equilibreMouvements ? "Contrôle mouvements OK (ouverture + débits − crédits = clôture)" : "Écart sur le contrôle des mouvements"}</p>
      <p class="hint">Banques, caisse 571 et mobile money 552. USD puis CDF, quantités natives.</p>
      <p>Clôture banques ${moneyCdfUsd(reco.banques?.clotureCdf || 0, reco.banques?.clotureUsd || 0)} · caisse ${moneyCdfUsd(reco.caisse?.clotureCdf || 0, reco.caisse?.clotureUsd || 0)} · mobile ${moneyCdfUsd(reco.mobile?.clotureCdf || 0, reco.mobile?.clotureUsd || 0)}</p>
      <table><thead><tr><th>N°</th><th>Compte</th><th>Famille</th><th class="num">Ouverture</th><th class="num">Débits</th><th class="num">Crédits</th><th class="num">Clôture</th></tr></thead>
      <tbody>${(reco.lignes || [])
        .map(
          (l) =>
            `<tr><td class="num">${esc(l.numero)}</td><td>${esc(l.libelle)}</td><td>${esc(l.famille)}</td><td class="num">${moneyCdfUsd(l.ouvertureCdf, l.ouvertureUsd)}</td><td class="num">${moneyCdfUsd(l.debitsCdf, l.debitsUsd)}</td><td class="num">${moneyCdfUsd(l.creditsCdf, l.creditsUsd)}</td><td class="num">${moneyCdfUsd(l.clotureCdf, l.clotureUsd)}</td></tr>`
        )
        .join("") || `<tr><td colspan="7">Aucun mouvement classe 5</td></tr>`}
      <tr><td colspan="3"><strong>Totaux</strong></td><td class="num"><strong>${moneyCdfUsd(reco.totalOuvertureCdf, reco.totalOuvertureUsd)}</strong></td><td class="num"><strong>${moneyCdfUsd(reco.totalDebitsCdf, reco.totalDebitsUsd)}</strong></td><td class="num"><strong>${moneyCdfUsd(reco.totalCreditsCdf, reco.totalCreditsUsd)}</strong></td><td class="num"><strong>${moneyCdfUsd(reco.totalClotureCdf, reco.totalClotureUsd)}</strong></td></tr>
      </tbody></table>
      <h3 class="subh">CDR / Emplois–ressources</h3>
      <table><tbody>
        <tr><td>Emplois / charges</td><td class="num">${moneyCdfUsd(er.emploisCdf ?? er.emplois, er.emploisUsd || 0)}</td></tr>
        <tr><td>Ressources / produits</td><td class="num">${moneyCdfUsd(er.ressourcesCdf ?? er.ressources, er.ressourcesUsd || 0)}</td></tr>
        <tr><td><strong>Solde / résultat</strong></td><td class="num"><strong>${moneyCdfUsd(er.soldeCdf ?? er.solde, er.soldeUsd || 0)}</strong></td></tr>
      </tbody></table>
      <h3 class="subh">Annexes</h3>
      <table><thead><tr><th>Réf.</th><th>Note</th></tr></thead>
      <tbody>${(annexes.items || [])
        .map(
          (a: any) =>
            `<tr><td>${esc(a.code)}</td><td><strong>${esc(a.libelle)}</strong><br/>${esc(a.texte)}</td></tr>`
        )
        .join("")}</tbody></table>`;
  }

  if (moduleId === "export") {
    return `<h2>Export</h2>
    <p>Pack peer <code>dinac-day-pack</code> v2 (SYCEBNL : profil, axes, écritures/pièces) — même famille que Windows.</p>
    <div class="actions">
      <button type="button" id="btn-day">Exporter le jour</button>
    </div>
    <p class="hint">Fichier JSON dans Documents, partageable (WhatsApp, Drive…).</p>`;
  }

  if (moduleId === "relances") {
    moduleId = "echeances";
    return moduleBody();
  }

  if (moduleId === "etats-suivi") {
    const echeances = ((echeancesCache || {}) as { echeances?: unknown[] }).echeances || [];
    return htmlEtatsSuivi(s, suiviVue, suiviTiersId, esc, moneyDev, journalLibelleAvecCode, echeances as never);
  }

  if (moduleId === "lettrage-comptes") {
    const canWrite = ["administrateur", "validateur", "saisie"].includes(user?.role || "");
    return htmlLettrageComptes(
      s,
      lettrageCompteId,
      lettrageCompteProposition,
      canWrite,
      esc,
      moneyDev,
      journalLibelleAvecCode
    );
  }

  if (moduleId === "cloture-exercice") {
    const etat = clotureCache || {};
    const exercice = (etat.exercice || {}) as { libelle?: string; code?: string; journauxClotures?: boolean };
    const canClose = ["administrateur", "validateur"].includes(user?.role || "");
    const reevaluation = (etat.reevaluation || {}) as {
      dateTaux?: string;
      tauxAchatUsd?: number | null;
      totalEcartCdf?: number;
      alertes?: string[];
      lignes?: {
        numero?: string;
        libelle?: string;
        projetCode?: string | null;
        soldeUsd?: number;
        contrevaleurEnregistree?: number;
        contrevaleurCloture?: number;
        ecartCdf?: number;
      }[];
    };
    const assistant = (etat.assistant || {}) as {
      resultatCdf?: number;
      resultatUsd?: number;
      pret?: boolean;
      lignesBilan?: {
        numero?: string;
        libelle?: string;
        devise?: string;
        projetCode?: string | null;
        debit?: number;
        credit?: number;
      }[];
    };
    const soldeUsd = (n: number) => {
      const montant = moneyDev(Math.abs(n), "USD");
      if (Math.abs(n) < 0.005) return montant;
      return `${montant} ${n > 0 ? "débiteur" : "créditeur"}`;
    };
    return `<h2>Clôture d’exercice</h2>
      <p class="hint">Réévaluer les devises, clôturer les journaux, préparer les reports à-nouveaux, puis ouvrir l’exercice suivant. Chaque report garde le projet d’origine. CDF et USD restent séparés.</p>
      ${online ? "" : `<p class="hint">Internet requis pour lire l’état de clôture.</p>`}
      <p>Exercice : <strong>${esc(String(exercice.libelle || exercice.code || "—"))}</strong></p>
      <p>Journaux : <strong>${exercice.journauxClotures ? "clos" : "ouverts"}</strong></p>
      <button type="button" class="secondary" id="btn-load-cloture">Actualiser</button>
      <h3>Contrôles avant clôture</h3>
      ${(() => {
        const controles = (etat.controles || {}) as {
          brouillard?: number;
          piecesNonEquilibrees?: { piece?: string; journal?: string; date?: string; ecartCdf?: number; ecartUsd?: number }[];
          lettrageTiers?: { numero?: string; libelle?: string; mouvements?: number }[];
        };
        const pieces = controles.piecesNonEquilibrees || [];
        const lettrageTiers = controles.lettrageTiers || [];
        return `<p>Brouillard : <strong>${
          Number(controles.brouillard || 0) === 0
            ? "aucune pièce en attente"
            : `${Number(controles.brouillard || 0)} pièce(s) en attente`
        }</strong></p>${
          pieces.length === 0
            ? `<p>Pièces : toutes équilibrées dans chaque devise.</p>`
            : `<p>Pièces non équilibrées : <strong>${pieces.length}</strong></p>`
        }<p>Lettrage des tiers : <strong>${
          lettrageTiers.length === 0
            ? "aucun mouvement de tiers non lettré"
            : `${lettrageTiers.length} compte(s) avec des mouvements non lettrés`
        }</strong></p>`;
      })()}
      <h3>Réévaluation des devises</h3>
      <p class="hint">Les quantités USD restent en USD. Au cours de clôture, les disponibilités sont ajustées contre 676 ou 776. Les créances et les dettes passent par les écarts de conversion.</p>
      <p>Taux d’achat au ${esc(String(reevaluation.dateTaux || "—"))} : <strong>${
        reevaluation.tauxAchatUsd
          ? `${esc(String(reevaluation.tauxAchatUsd))} CDF pour 1 USD`
          : "absent"
      }</strong> · Écart total : <strong>${moneyDev(Number(reevaluation.totalEcartCdf || 0), "CDF")}</strong></p>
      ${
        (reevaluation.alertes || []).length
          ? `<ul>${(reevaluation.alertes || []).map((a) => `<li>${esc(a)}</li>`).join("")}</ul>`
          : ""
      }
      <table><thead><tr><th>Compte</th><th>Projet</th><th>Solde USD</th><th>Écart CDF</th></tr></thead>
      <tbody>${
        (reevaluation.lignes || [])
          .map(
            (l) =>
              `<tr><td>${esc(l.numero || "")}</td><td>${esc(l.projetCode || "—")}</td><td>${esc(soldeUsd(Number(l.soldeUsd || 0)))}</td><td>${moneyDev(Number(l.ecartCdf || 0), "CDF")}</td></tr>`
          )
          .join("") || `<tr><td colspan="4">Aucun solde USD de bilan.</td></tr>`
      }</tbody></table>
      <h3>Reports à-nouveaux</h3>
      <p>Résultat : <strong>${moneyDev(Number(assistant.resultatUsd || 0), "USD")}</strong> · <strong>${moneyDev(Number(assistant.resultatCdf || 0), "CDF")}</strong></p>
      <p>${assistant.pret ? "Reports prêts. Rien n’est encore écrit dans les livres." : "Reports à relire."}</p>
      <table><thead><tr><th>Compte</th><th>Devise</th><th>Projet</th><th>Débit</th><th>Crédit</th></tr></thead>
      <tbody>${
        (assistant.lignesBilan || [])
          .map(
            (l) =>
              `<tr><td>${esc(l.numero || "")}</td><td>${esc(l.devise || "")}</td><td>${esc(l.projetCode || "—")}</td><td>${moneyDev(Number(l.debit || 0), l.devise || "CDF")}</td><td>${moneyDev(Number(l.credit || 0), l.devise || "CDF")}</td></tr>`
          )
          .join("") || `<tr><td colspan="5">Aucun report à préparer.</td></tr>`
      }</tbody></table>
      ${
        canClose
          ? `<form id="f-cloture-journaux">
              <label>Phrase de confirmation</label>
              <input name="confirmation" autocomplete="off"/>
              <button type="submit">Clôturer les journaux</button>
            </form>`
          : `<p class="hint">Consultation seule.</p>`
      }`;
  }

  if (moduleId === "saisie-assistee-ancien") {
    const brouillard = (assisteeCache?.brouillard || []) as { libelle?: string; date_ecriture?: string; journal_code?: string; motif_absence?: string | null; piece_jointe_nom?: string | null }[];
    const modeles = (assisteeCache?.modeles || []) as { code?: string; libelle?: string; journal_code?: string }[];
    const abonnements = (assisteeCache?.abonnements || []) as { libelle?: string; periodicite?: string }[];
    return `<h2>Saisie des écritures</h2>
      <p class="hint">Brouillard, modèles et abonnements. Une pièce n’entre dans les livres qu’après validation. CDF et USD restent séparés. Au brouillard, une pièce jointe ou un motif d’absence accompagne la pièce. Une extourne se prépare sur le web et n’entre dans les livres qu’après validation.</p>
      ${online ? "" : `<p class="hint">Internet requis pour charger le brouillard.</p>`}
      <button type="button" class="secondary" id="btn-load-assistee">Actualiser</button>
      <h3>Brouillard</h3>
      <table><thead><tr><th>Date</th><th>Journal</th><th>Libellé</th><th>Justificatif</th></tr></thead>
      <tbody>${
        brouillard
          .map((b) => `<tr><td>${esc(b.date_ecriture || "")}</td><td>${esc(journalLibelleAvecCode(b.journal_code || ""))}</td><td>${esc(b.libelle || "")}</td><td>${esc(b.piece_jointe_nom || b.motif_absence || "—")}</td></tr>`)
          .join("") || `<tr><td colspan="4">Aucune pièce au brouillard.</td></tr>`
      }</tbody></table>
      <h3>Modèles</h3>
      <table><thead><tr><th>Code</th><th>Libellé</th><th>Journal</th></tr></thead>
      <tbody>${
        modeles
          .map((m) => `<tr><td>${esc(m.code || "")}</td><td>${esc(m.libelle || "")}</td><td>${esc(journalLibelleAvecCode(m.journal_code || ""))}</td></tr>`)
          .join("") || `<tr><td colspan="3">Aucun modèle.</td></tr>`
      }</tbody></table>
      <h3>Abonnements</h3>
      <table><thead><tr><th>Libellé</th><th>Périodicité</th></tr></thead>
      <tbody>${
        abonnements
          .map((a) => `<tr><td>${esc(a.libelle || "")}</td><td>${esc(a.periodicite || "")}</td></tr>`)
          .join("") || `<tr><td colspan="2">Aucun abonnement.</td></tr>`
      }</tbody></table>
      <p class="hint">La validation d’une pièce se fait sur le web. Cet écran ne l’enregistre pas tout seul.</p>`;
  }

  return `<p class="hint">Module indisponible.</p>`;
}

const DEMO_ACCOUNTS = [
  { login: "admin", password: "DinacAdmin2026!", label: "Ordonnateur" },
  { login: "validateur", password: "DinacValid2026!", label: "Validateur" },
  { login: "saisie1", password: "DinacSaisie2026!", label: "Préparateur" },
  { login: "tresorerie", password: "DinacTreso2026!", label: "Vérificateur" },
  { login: "lecture", password: "DinacLecture2026!", label: "Lecteur" },
] as const;

function renderLogin() {
  appEl.innerHTML = `<div class="login-wrap"><form class="login-card" id="login-form">
    <h1>DINAC Comptable · SYCEBNL</h1>
    <p>Android · validation <strong>en ligne</strong> puis session offline (comme Windows).</p>
    ${error ? `<div class="err">${esc(error)}</div>` : ""}
    ${message && !user ? `<div class="okmsg">${esc(message)}</div>` : ""}
    <button type="button" class="btn-google" id="btn-gmail">Continuer avec Google</button>
    <p class="hint">Nouveau Gmail : en attente jusqu’à validation Ordonnateur (qui attribue le rôle). Max 2 sessions (catégories différentes).</p>
    <p class="hint" style="text-align:center;margin:.5rem 0">— ou identifiant —</p>
    <label>Identifiant</label><input id="login" required autocomplete="username" />
    <label>Mot de passe</label><input id="password" type="password" required autocomplete="current-password" />
    <button type="submit">Connexion (Internet requis)</button>
    <div class="demo-accounts">
      <p class="demo-accounts-title">Comptes démo</p>
      <p class="hint">Cliquez pour préremplir (version d’exposition).</p>
      <div class="demo-accounts-list">
        ${DEMO_ACCOUNTS.map(
          (a) =>
            `<button type="button" class="demo-account-btn" data-login="${esc(a.login)}" data-pass="${esc(a.password)}">
              <strong>${esc(a.login)}</strong>
              <span>${esc(a.password)}</span>
              <em>${esc(a.label)}</em>
            </button>`
        ).join("")}
      </div>
    </div>
    <div style="margin-top:1rem;padding-top:.85rem;border-top:1px solid var(--line)">
      <label>URL API</label><input id="apiUrl" />
    </div>
  </form></div>`;
  void store.getConfig().then((c) => {
    (document.getElementById("apiUrl") as HTMLInputElement).value = c.apiUrl;
  });
  document.getElementById("btn-gmail")?.addEventListener("click", async () => {
    error = "";
    message = "Ouverture de Google…";
    renderLogin();
    if (!(await api.isOnline())) {
      error = "Internet requis pour Gmail.";
      message = "";
      renderLogin();
      return;
    }
    await store.setConfig({
      apiUrl: (document.getElementById("apiUrl") as HTMLInputElement).value,
    });
    const cfg = await store.getConfig();
    const base = String(cfg.apiUrl || "").replace(/\/$/, "");
    const url = `${base}/api/auth/google/start?client=android&livres=1`;
    window.open(url, "_blank");
  });
  document.querySelectorAll(".demo-account-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const el = btn as HTMLElement;
      (document.getElementById("login") as HTMLInputElement).value =
        el.getAttribute("data-login") || "";
      (document.getElementById("password") as HTMLInputElement).value =
        el.getAttribute("data-pass") || "";
    });
  });
  document.getElementById("login-form")!.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    error = "";
    message = "";
    await store.setConfig({
      apiUrl: (document.getElementById("apiUrl") as HTMLInputElement).value,
    });
    if (!(await api.isOnline())) {
      error = "Internet requis pour valider le compte.";
      renderLogin();
      return;
    }
    const res = await api.login(
      (document.getElementById("login") as HTMLInputElement).value,
      (document.getElementById("password") as HTMLInputElement).value
    );
    if (!res.ok || !res.utilisateur || !res.token) {
      error = res.erreur || "Connexion refusée";
      renderLogin();
      return;
    }
    await store.saveSession({
      token: res.token,
      utilisateur: res.utilisateur,
      expire_le: res.expire_le,
    });
    user = res.utilisateur;
    expireLe = res.expire_le || null;
    menuOpen = false;
    await api.fetchMe(res.token);
    chargerDroitsLocaux();
    await loadJournauxDroits(true);
    await doSync();
    startSyncLoop((await store.getConfig()).syncIntervalSec);
  });
}

function bindMenu() {
  document.getElementById("btn-menu")?.addEventListener("click", () => {
    menuOpen = true;
    render();
  });
  document.getElementById("btn-close-menu")?.addEventListener("click", () => {
    menuOpen = false;
    render();
  });
  document.getElementById("drawer-backdrop")?.addEventListener("click", () => {
    menuOpen = false;
    render();
  });
  const goMod = (el: Element) => {
    const id = (el as HTMLElement).getAttribute("data-mod") as ModuleId | null;
    if (!id) return;
    moduleId = id === "relances" ? "echeances" : id;
    if (moduleId !== "saisie-assistee") prefillReglementApp = null;
    menuOpen = false;
    error = "";
    message = "";
    render();
    if (moduleId === "saisie-assistee" && online) void doSync();
  };
  document.querySelectorAll(".drawer-item").forEach((b) => {
    b.addEventListener("click", () => goMod(b));
  });
  document.querySelectorAll(".drawer-item-jump").forEach((b) => {
    b.addEventListener("click", () => goMod(b));
  });
  document.querySelectorAll(".choix-livre-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const suivant = (btn as HTMLElement).getAttribute("data-livre");
      if (suivant === "exercice" || suivant === "reel") void choisirLivre(suivant);
    });
  });
  document.getElementById("btn-logout")?.addEventListener("click", async () => {
    await store.clearSession();
    user = null;
    snap = null;
    echeancesCache = null;
    echeancesEchec = false;
    echeancesEnCours = false;
    assisteeCache = null;
    journauxDroitsCache = null;
    compteBanqueChoisi = "";
    rapprochementCache = null;
    menuOpen = false;
    if (syncTimer) window.clearInterval(syncTimer);
    renderLogin();
  });
}

function renderApp() {
  appEl.innerHTML = `<div class="shell">
    ${menuDrawer()}
    <header class="topbar">
      <div class="topbar-row">
        <button type="button" class="icon-btn menu-btn" id="btn-menu" aria-label="Menu">☰</button>
        <div class="topbar-titles">
          <strong>DINAC · SYCEBNL</strong>
          <small>${esc(user?.nomComplet || "")}</small>
        </div>
      </div>
    </header>
    ${connectivityBanner()}
    <main class="main">
      <div class="page-head">
        <div class="exercice-chip">${exerciceLabel()}</div>
        ${choixLivreHtml()}
        <h1 class="page-title">${esc(MODULE_LABEL[moduleId])}</h1>
      </div>
      ${error ? `<div class="err">${esc(error)}</div>` : ""}
      ${message ? `<div class="okmsg">${esc(message)}</div>` : ""}
      ${expireLe ? `<p class="hint">Session locale jusqu’au ${esc(new Date(expireLe).toLocaleString("fr-FR"))}</p>` : ""}
      <div class="panel">${moduleBody()}</div>
    </main>
  </div>`;

  bindMenu();
  const fEcr = document.getElementById("f-ecriture");
  if (fEcr) {
    fEcr.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const submitter = (ev as SubmitEvent).submitter as HTMLButtonElement | null;
      const versLivres =
        canEcrireDirectement(user?.role) && submitter?.id === "btn-livres-ecriture";
      const fd = new FormData(fEcr as HTMLFormElement);
      const projetSaisi = String(fd.get("axeProjetId") || "");
      const bailleurSaisi = String(fd.get("axeBailleurId") || "");
      const liensSaisie = liensConnus(snap?.projet_bailleurs);
      if (
        liensSaisie &&
        projetSaisi &&
        bailleursPourProjet(snap?.axes || [], liensSaisie, projetSaisi).length === 0
      ) {
        error = messageProjetSansBailleur();
        render();
        return;
      }
      if (!projetSaisi) {
        error = "Axe projet obligatoire sur chaque écriture.";
        render();
        return;
      }
      if (!bailleurSaisi) {
        error = "Le bailleur du projet est obligatoire sur chaque écriture.";
        render();
        return;
      }
      const d1 = Number((document.getElementById("d1") as HTMLInputElement).value || 0);
      const c2 = Number((document.getElementById("c2amt") as HTMLInputElement).value || 0);
      const piece = String(fd.get("piece") || "").trim();
      const motif = String(fd.get("motifAbsencePiece") || "").trim();
      const file = (fEcr as HTMLFormElement).querySelector(
        'input[name="pieceFichier"]'
      ) as HTMLInputElement | null;
      const pieceJointeNom = file?.files?.[0]?.name || undefined;
      const compteDebitId = idCompteDepuisSaisie((document.getElementById("c1") as HTMLInputElement).value);
      const compteCreditId = idCompteDepuisSaisie((document.getElementById("c2") as HTMLInputElement).value);
      const deviseSaisie =
        String((document.getElementById("devise-saisie") as HTMLSelectElement | null)?.value || "USD").toUpperCase() === "USD"
          ? "USD"
          : "CDF";
      const numeroDebit = snap?.comptes.find((c: any) => c.id === compteDebitId)?.numero || "";
      const numeroCredit = snap?.comptes.find((c: any) => c.id === compteCreditId)?.numero || "";
      const choixTiers = nomTiersDepuisForm(fd);
      const compteTiers =
        numeroDebit.startsWith("40") || numeroDebit.startsWith("41")
          ? compteDebitId
          : numeroCredit.startsWith("40") || numeroCredit.startsWith("41")
            ? compteCreditId
            : "";
      const compteDebitInfo = snap?.comptes.find((c: any) => c.id === compteDebitId);
      const compteCreditInfo = snap?.comptes.find((c: any) => c.id === compteCreditId);
      if (String(fd.get("journalCode") || "") === "ACHAT") {
        if (!compteDebitInfo || !compteChargeOuImmoAchat(compteDebitInfo)) {
          error = "Le débit d’un achat à crédit est une charge ou une immobilisation.";
          render();
          return;
        }
        if (!compteCreditInfo || !compteFournisseurAchat(compteCreditInfo)) {
          error = "Le crédit d’un achat à crédit est un compte fournisseur.";
          render();
          return;
        }
        if (!choixTiers.nom) {
          error = "Choisir un fournisseur dans la liste, ou saisir le nom occasionnel.";
          render();
          return;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fd.get("dateEcheance") || ""))) {
          error = "La date d’échéance est obligatoire pour un achat à crédit.";
          render();
          return;
        }
      }
      if (compteTiers && !choixTiers.nom) {
        error = "Choisir un fournisseur dans la liste, ou saisir le nom occasionnel.";
        render();
        return;
      }
      const libellePiece =
        choixTiers.nom && !String(fd.get("libelle") || "").includes(choixTiers.nom)
          ? `${String(fd.get("libelle"))} — ${choixTiers.nom}`
          : String(fd.get("libelle"));
      const porte = String(fd.get("journalCode") || "OD");
      if (!droitsJournauxCharges(journauxDroitsCache, user?.role)) {
        error = "Les droits de journal ne sont pas encore chargés.";
        render();
        return;
      }
      if (!journalPorteOuvert(porte, journauxDroitsCache, user?.role)) {
        error = "Ce journal n’est pas ouvert à votre compte.";
        render();
        return;
      }
      const journalCode = journalPourEnregistrement(
        porte,
        numeroDebit,
        numeroCredit,
        snap?.journaux || []
      );
      if (!online) {
        error = versLivres
          ? "L’écriture dans les livres demande la connexion."
          : "Le brouillard demande la connexion. La pièce n’entre pas dans les livres.";
        render();
        return;
      }
      const res = await api.request(versLivres ? "/api/ecritures" : "/api/saisie-assistee/brouillard", {
        method: "POST",
        body: JSON.stringify({
          journalCode,
          dateEcriture: String(fd.get("dateEcriture")),
          piece,
          libelle: libellePiece,
          axeProjetId: String(fd.get("axeProjetId") || "") || undefined,
          budgetLigneId: String(fd.get("budgetLigneId") || "") || undefined,
          porteSaisie: journalPorteSaisie || undefined,
          axeFondsId: String(fd.get("axeFondsId") || "") || undefined,
          axeBailleurId: String(fd.get("axeBailleurId") || "") || undefined,
          motifAbsence: motif || undefined,
          pieceJointeNom,
          achatCredit: String(fd.get("journalCode") || "") === "ACHAT" || undefined,
          dateEcheance:
            String(fd.get("journalCode") || "") === "ACHAT"
              ? String(fd.get("dateEcheance") || "")
              : undefined,
          lignes: [
            {
              compteId: compteDebitId,
              debit: d1,
              credit: 0,
              devise: deviseSaisie,
              libelle: compteDebitId === compteTiers && choixTiers.nom ? libellePiece : undefined,
              tiersId: compteDebitId === compteTiers && choixTiers.tiersId ? choixTiers.tiersId : undefined,
            },
            {
              compteId: compteCreditId,
              debit: 0,
              credit: c2 || d1,
              devise: deviseSaisie,
              libelle: compteCreditId === compteTiers && choixTiers.nom ? libellePiece : undefined,
              tiersId: compteCreditId === compteTiers && choixTiers.tiersId ? choixTiers.tiersId : undefined,
            },
          ],
        }),
      });
      if (!res.ok) {
        error = (res.data && res.data.erreur) || (versLivres ? "Écriture refusée." : "Pièce refusée au brouillard.");
        render();
        return;
      }
      const alerte = String((res.data && res.data.alerteDepassement) || "");
      message = `${
        versLivres
          ? "Écriture enregistrée dans les livres."
          : "Pièce placée au brouillard. Les livres ne sont pas modifiés."
      }${alerte ? ` ${alerte}` : ""}`;
      assisteeCache = null;
      await loadAssistee(false);
    });
  }
  const fChange = document.getElementById("f-change") as HTMLFormElement | null;
  if (fChange) {
    fChange.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const submitter = (ev as SubmitEvent).submitter as HTMLButtonElement | null;
      const versLivres =
        canEcrireDirectement(user?.role) && submitter?.id === "btn-livres-change";
      const fd = new FormData(fChange);
      const projetSaisi = String(fd.get("axeProjetId") || "");
      const bailleurSaisi = String(fd.get("axeBailleurId") || "");
      if (!projetSaisi) {
        error = "Axe projet obligatoire sur chaque écriture.";
        render();
        return;
      }
      if (!bailleurSaisi) {
        error = "Le bailleur du projet est obligatoire sur chaque écriture.";
        render();
        return;
      }
      const compteId = String(fd.get("compteChangeId") || "");
      const compte = (snap?.comptes || []).find((c: { id: string }) => c.id === compteId) as
        | { id: string; numero: string }
        | undefined;
      const taux = Number(
        (tauxCache as { tauxDirectionUsd?: number | null; tauxAchatUsd?: number | null } | null)
          ?.tauxDirectionUsd ||
          (tauxCache as { tauxAchatUsd?: number | null } | null)?.tauxAchatUsd ||
          0
      );
      let lignes;
      try {
        lignes = lignesConversionTreso({
          compteTresoId: compteId,
          sens: (String(fd.get("sensChange") || "USD_VERS_CDF") === "CDF_VERS_USD"
            ? "CDF_VERS_USD"
            : "USD_VERS_CDF") as SensChangeApp,
          montantSource: Number(fd.get("montantChange") || 0),
          tauxDirectionUsd: taux,
          libelle: String(fd.get("libelle") || "Conversion de trésorerie"),
        }).lignes;
      } catch (e) {
        const code = e instanceof Error ? e.message : "";
        error =
          code === "TAUX_MANQUANT"
            ? "Taux direction USD manquant : l’ordonnateur doit le valider dans Paramètres → Taux de change."
            : "Conversion refusée. Choisir le compte de trésorerie et une somme supérieure à zéro.";
        render();
        return;
      }
      if (!online) {
        error = versLivres
          ? "L’écriture dans les livres demande la connexion."
          : "Le brouillard demande la connexion.";
        render();
        return;
      }
      const journalCode = journalEnregistrementTreso(compte?.numero || "") || "BQ";
      const res = await api.request(versLivres ? "/api/ecritures" : "/api/saisie-assistee/brouillard", {
        method: "POST",
        body: JSON.stringify({
          journalCode,
          dateEcriture: String(fd.get("dateEcriture")),
          libelle: String(fd.get("libelle") || "Conversion de trésorerie"),
          axeProjetId: projetSaisi,
          budgetLigneId: String(fd.get("budgetLigneId") || "") || undefined,
          porteSaisie: "SORTIE",
          axeBailleurId: bailleurSaisi,
          lignes,
          ecritureChange: true,
        }),
      });
      if (!res.ok) {
        error = (res.data && res.data.erreur) || "Conversion refusée.";
        render();
        return;
      }
      message = versLivres
        ? "Conversion enregistrée dans les livres."
        : "Conversion placée au brouillard. Les livres ne sont pas modifiés.";
      assisteeCache = null;
      await loadAssistee(false);
      await refreshSnap();
      render();
    });
  }
  const day = document.getElementById("btn-day");
  if (day) {
    day.addEventListener("click", async () => {
      const res = await store.exportDayPack();
      if (!res.ok) {
        error = res.erreur || "Export KO";
        render();
        return;
      }
      message = `Export ${res.jour} — ${res.ops} ops`;
      try {
        await Share.share({
          title: `DINAC pack ${res.jour}`,
          text: `Pack jour DINAC ${res.jour}`,
          url: res.path,
          dialogTitle: "Partager le pack jour",
        });
      } catch {
        /* partage optionnel */
      }
      render();
    });
  }
  document.getElementById("btn-check-upd")?.addEventListener("click", () => {
    void manualCheckUpdates();
  });
  document.getElementById("btn-clean-upd")?.addEventListener("click", async () => {
    const r = await update.cleanupUpdateArtifacts();
    message =
      r.removed > 0
        ? `${r.removed} fichier(s) de mise à jour supprimé(s).`
        : "Aucun fichier MAJ à supprimer.";
    render();
  });
  bindAlignementEvents();
  bindTableSort(document.querySelector(".panel"), moduleId);
  document.getElementById("filtre-liste-plan")?.addEventListener("change", (ev) => {
    const v = (ev.target as HTMLSelectElement).value;
    if (v === "actifs" || v === "sommeil" || v === "tous") filtreListePlan = v;
    render();
  });
  const atteindrePlan = () => {
    const saisie = (document.getElementById("atteindre-compte") as HTMLInputElement | null)?.value.trim() || "";
    const comptes = (snap?.comptes || []) as { id: string; numero: string; libelle?: string }[];
    const forme = saisie.match(/^(.*) — (\S+)$/);
    const qn = saisie.toLowerCase();
    const parLibelle = comptes.filter((c) => String(c.libelle || "").trim().toLowerCase() === qn);
    const inclus = comptes.filter((c) => String(c.libelle || "").toLowerCase().includes(qn));
    const trouve =
      comptes.find((c) => c.numero === saisie) ||
      (forme ? comptes.find((c) => c.numero === forme[2] || c.numero === forme[1]) : undefined) ||
      (parLibelle.length === 1 ? parLibelle[0] : undefined) ||
      comptes.find((c) => saisie && c.numero.startsWith(saisie)) ||
      inclus[0];
    ficheCompteId = trouve?.id || "";
    render();
  };
  document.getElementById("btn-atteindre-compte")?.addEventListener("click", atteindrePlan);
  document.querySelectorAll(".btn-ouvrir-fiche").forEach((btn) => {
    btn.addEventListener("click", () => {
      ficheCompteId = (btn as HTMLElement).getAttribute("data-id") || "";
      render();
    });
  });
  document.getElementById("btn-fermer-fiche")?.addEventListener("click", () => {
    ficheCompteId = "";
    render();
  });
  const listeFiche = ((snap?.comptes || []) as { id: string; numero: string; actif?: boolean }[])
    .filter((c) => comptePasseListePlan(c.actif, filtreListePlan))
    .slice()
    .sort((a, b) => a.numero.localeCompare(b.numero, "fr"));
  const ouvrirVoisinFiche = (sens: "precedent" | "suivant") => {
    const i = listeFiche.findIndex((c) => c.id === ficheCompteId);
    if (i < 0) return;
    let voisin: { id: string; numero: string; actif?: boolean } | undefined;
    switch (sens) {
      case "precedent":
        voisin = listeFiche[i - 1];
        break;
      case "suivant":
        voisin = listeFiche[i + 1];
        break;
      default: {
        const _never: never = sens;
        return _never;
      }
    }
    if (!voisin) return;
    ficheCompteId = voisin.id;
    render();
  };
  document.getElementById("btn-fiche-precedent")?.addEventListener("click", () => ouvrirVoisinFiche("precedent"));
  document.getElementById("btn-fiche-suivant")?.addEventListener("click", () => ouvrirVoisinFiche("suivant"));
  document.querySelectorAll(".btn-interroger-compte").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idAttr = (btn as HTMLElement).getAttribute("data-id") || "";
      const numero = (btn as HTMLElement).getAttribute("data-numero") || "";
      const compte =
        (snap?.comptes || []).find((c: any) => c.id === idAttr) ||
        (snap?.comptes || []).find((c: any) => c.numero === numero);
      if (!compte) return;
      glCompteId = compte.id;
      moduleId = "grand-livre";
      menuOpen = false;
      render();
    });
  });
  document.getElementById("btn-gl")?.addEventListener("click", () => {
    const saisieGl = (document.getElementById("gl-compte") as HTMLInputElement | null)?.value || "";
    glCompteId = saisieGl.trim() ? idCompteDepuisSaisie(saisieGl) : "";
    render();
  });
}

async function loadCloture(force: boolean) {
  if (!online) return;
  if (!force && (clotureCache || clotureEchec)) return;
  if (clotureEnCours) return;
  if (force) clotureEchec = false;
  clotureEnCours = true;
  try {
    const res = await api.request("/api/cloture-exercice");
    if (!res.ok) {
      clotureEchec = true;
      error = (res.data && res.data.erreur) || "Impossible de lire la clôture.";
      render();
      return;
    }
    clotureEchec = false;
    clotureCache = (res.data || res || {}) as Record<string, unknown>;
    render();
  } finally {
    clotureEnCours = false;
  }
}

async function loadJournauxDroits(force: boolean) {
  if (!online) return;
  if (journauxDroitsCache && !force) return;
  const res = await api.request("/api/utilisateurs/journaux");
  if (!res.ok) {
    error = (res.data && res.data.erreur) || "Impossible de lire les droits par journal.";
    render();
    return;
  }
  journauxDroitsCache = {
    restreint: Boolean(res.data && res.data.restreint),
    journaux: Array.isArray(res.data && res.data.journaux) ? res.data.journaux : [],
  };
  sauverDroitsLocaux();
  render();
}

function cleDroitsLocaux(): string {
  return `dinac-journaux-droits:${user?.id || ""}`;
}

function sauverDroitsLocaux() {
  if (!user?.id || !journauxDroitsCache) return;
  localStorage.setItem(cleDroitsLocaux(), JSON.stringify(journauxDroitsCache));
}

function chargerDroitsLocaux() {
  if (journauxDroitsCache || !user?.id) return;
  try {
    const brut = localStorage.getItem(cleDroitsLocaux());
    if (!brut) return;
    const lu = JSON.parse(brut) as { restreint?: boolean; journaux?: string[] };
    journauxDroitsCache = {
      restreint: Boolean(lu.restreint),
      journaux: Array.isArray(lu.journaux) ? lu.journaux : [],
    };
  } catch {
    /* droits locaux illisibles */
  }
}

function comptesBanque(): { id?: string; code?: string; libelle?: string }[] {
  return (snap?.banque?.comptes_bancaires || []) as { id?: string; code?: string; libelle?: string }[];
}

function compteBanqueActif(): string {
  const comptes = comptesBanque();
  if (compteBanqueChoisi && comptes.some((c) => String(c.id || "") === compteBanqueChoisi)) {
    return compteBanqueChoisi;
  }
  return String(comptes[0]?.id || "");
}

function premierCompteBanque(): string {
  return compteBanqueActif();
}

async function proposerRapprochementAuto() {
  if (!online) {
    error = "Internet requis pour proposer le rapprochement automatique.";
    render();
    return;
  }
  const compteId = premierCompteBanque();
  if (!compteId) {
    error = "Aucun compte bancaire.";
    render();
    return;
  }
  const res = await api.request(`/api/banque/rapprochement-auto?compte=${encodeURIComponent(compteId)}`);
  if (!res.ok) {
    error = (res.data && res.data.erreur) || "Proposition impossible.";
    render();
    return;
  }
  const propositions = Array.isArray(res.data && res.data.propositions) ? res.data.propositions : [];
  rapprochementCache = {
    compteId,
    propositions,
    message:
      propositions.length === 0
        ? "Aucun rapprochement automatique proposé. Rien n’est pointé."
        : `${propositions.length} rapprochement(s) proposé(s). Rien n’est pointé tant que vous ne validez pas.`,
  };
  render();
}

async function pointerRapprochementAuto() {
  const role = user?.role;
  if (!(role === "administrateur" || role === "validateur" || role === "tresorerie")) return;
  const compteId = rapprochementCache?.compteId || premierCompteBanque();
  const propositions = rapprochementCache?.propositions || [];
  if (!compteId || propositions.length === 0) return;
  const res = await api.request("/api/banque/rapprochement-auto", {
    method: "POST",
    body: JSON.stringify({ compte: compteId, propositions }),
  });
  if (!res.ok) {
    error = (res.data && res.data.erreur) || "Pointage automatique impossible.";
    render();
    return;
  }
  rapprochementCache = { compteId, propositions: [], message: "Rapprochements pointés." };
  render();
}

async function loadAssistee(force: boolean) {
  if (!online) return;
  if (assisteeCache && !force) return;
  const [brouillard, modeles, abonnements] = await Promise.all([
    api.request("/api/saisie-assistee/brouillard"),
    api.request("/api/saisie-assistee/modeles"),
    api.request("/api/saisie-assistee/abonnements"),
  ]);
  assisteeCache = {
    brouillard: (brouillard.data || brouillard).brouillard || [],
    modeles: (modeles.data || modeles).modeles || [],
    abonnements: (abonnements.data || abonnements).abonnements || [],
  };
  render();
}

function contexteComplementAndroid() {
  const axes = (snap?.axes || []) as { id: string; code: string; libelle: string; type_axe?: string }[];
  const budget = (budgetCache || {}) as {
    exercice?: { code?: string };
    lignes?: {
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
    }[];
    parts?: PartBailleurApp[];
  };
  return {
    lignes: budget.lignes || [],
    parts: Array.isArray(budget.parts) ? budget.parts : [],
    bailleurs: axes
      .filter((a) => a.type_axe === "bailleur")
      .map((a) => ({ id: a.id, code: a.code, libelle: a.libelle })),
    liens: liensConnus(snap?.projet_bailleurs) || [],
    exercice: String(budget.exercice?.code || exerciceCourantDepuisListe(snap?.exercices || [])?.code || ""),
  };
}

function saisieComplementDepuisDom(): Record<string, string> {
  const next = { ...complementSaisie };
  document.querySelectorAll<HTMLInputElement>("[data-part-bailleur]").forEach((input) => {
    if (input.readOnly) return;
    const id = input.getAttribute("data-part-bailleur") || "";
    const devise = input.getAttribute("data-part-devise") || "";
    if (!id || (devise !== "USD" && devise !== "CDF")) return;
    next[`${id}:${devise}`] = input.value;
  });
  return next;
}

function majResteComplement(devise: DevisePart) {
  const ctx = contexteComplementAndroid();
  const bailleursProjet = bailleursDuProjetTries(ctx.bailleurs, ctx.liens, complementProjetId);
  if (bailleursProjet.length < 2) return;
  const dernier = bailleursProjet[bailleursProjet.length - 1];
  const saufDernier = bailleursProjet.slice(0, -1);
  const saisie = saisieComplementDepuisDom();
  complementSaisie = saisie;
  const deja = ctx.parts.some((p) => p.axe_projet_id === complementProjetId);
  const pret = saufDernier.every((b) => saisie[`${b.id}:${devise}`] != null || deja);
  const total = totalRessourceProjet(ctx.lignes, complementProjetId, devise);
  const valeur = (bailleurId: string) => {
    const key = `${bailleurId}:${devise}`;
    if (saisie[key] != null) return nombreMontantSaisi(saisie[key]);
    const actuel = ctx.parts.find(
      (p) => p.axe_projet_id === complementProjetId && p.axe_bailleur_id === bailleurId
    );
    return devise === "USD" ? Number(actuel?.montant_usd || 0) : Number(actuel?.montant_cdf || 0);
  };
  const complement = complementDernierBailleur({
    nombreBailleurs: bailleursProjet.length,
    totalRessource: total,
    montantsSaufDernier: saufDernier.map((b) => valeur(b.id)),
  });
  const ecart = document.getElementById(`part-ecart-${devise}`);
  if (ecart) {
    if (pret && complement.statut === "depasse") {
      ecart.style.display = "";
      ecart.textContent = `La somme des bailleurs déjà saisis dépasse le total Ressource de ${moneyDevApp(complement.ecart, devise)}. Le dernier bailleur n’est pas mis à un montant négatif.`;
    } else {
      ecart.style.display = "none";
      ecart.textContent = "";
    }
  }
  for (const b of bailleursProjet) {
    const estDernier = b.id === dernier.id;
    let montant = valeur(b.id);
    const input = document.querySelector<HTMLInputElement>(
      `[data-part-bailleur="${b.id}"][data-part-devise="${devise}"]`
    );
    if (estDernier && pret && complement.statut === "complete" && input) {
      montant = complement.montantDernier;
      input.value = montant.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    const span = document.querySelector<HTMLElement>(
      `[data-part-affiche="${b.id}"][data-part-devise="${devise}"]`
    );
    if (!span) continue;
    const pct = total === 0 ? null : pourcentageDuTotal(montant, total);
    const montrePct = pct != null && (!estDernier || (pret && complement.statut === "complete"));
    span.textContent = `${moneyDevApp(montant, devise)}${montrePct && pct != null ? ` · ${formatPourcentage(pct)}` : ""}`;
  }
}

async function enregistrerPartsComplement(devise: DevisePart) {
  if (!canWriteBudget(user?.role) || !online) return;
  complementSaisie = saisieComplementDepuisDom();
  const ctx = contexteComplementAndroid();
  const prep = preparerEnvoiParts({
    bailleurs: ctx.bailleurs,
    liens: ctx.liens,
    lignes: ctx.lignes,
    parts: ctx.parts,
    projetId: complementProjetId,
    saisie: complementSaisie,
    devise,
  });
  if (!prep.pret) return;
  if (!prep.complet) {
    render();
    return;
  }
  complementErr = "";
  const res = await api.request("/api/budget", {
    method: "POST",
    body: JSON.stringify({
      action: "parts_bailleurs",
      exercice: ctx.exercice,
      projetId: complementProjetId,
      parts: prep.parts,
    }),
  });
  if (!res.ok) {
    complementErr = (res.data && res.data.erreur) || "Les parts n’ont pas été enregistrées.";
    render();
    return;
  }
  complementMsg =
    "Montants enregistrés. Seul le dernier bailleur reçoit le reste. Les pourcentages restent un affichage.";
  complementSaisie = {};
  await loadBudget(false);
}

function bindPartDesBailleurs() {
  const sel = document.getElementById("complement-projet") as HTMLSelectElement | null;
  sel?.addEventListener("change", () => {
    complementProjetId = sel.value;
    complementSaisie = {};
    complementMsg = "";
    complementErr = "";
    render();
  });
  document.querySelectorAll<HTMLInputElement>("[data-part-bailleur]").forEach((input) => {
    if (input.disabled || input.readOnly) return;
    input.addEventListener("input", () => {
      const devise = input.getAttribute("data-part-devise") === "USD" ? "USD" : "CDF";
      complementMsg = "";
      majResteComplement(devise);
    });
    input.addEventListener("blur", () => {
      const devise = input.getAttribute("data-part-devise") === "USD" ? "USD" : "CDF";
      void enregistrerPartsComplement(devise);
    });
  });
}

function bindAlignementEvents() {
  document.querySelectorAll(".btn-suivi-vue").forEach((btn) => {
    btn.addEventListener("click", () => {
      suiviVue = ((btn as HTMLElement).getAttribute("data-vue") || "balance-tiers") as VueSuivi;
      render();
    });
  });
  const suiviTiers = document.getElementById("suivi-tiers") as HTMLSelectElement | null;
  suiviTiers?.addEventListener("change", () => {
    suiviTiersId = suiviTiers.value || "";
    render();
  });
  const lettrageCompte = document.getElementById("lettrage-compte") as HTMLInputElement | null;
  const appliquerLettrageCompte = () => {
    if (!lettrageCompte) return;
    lettrageCompteId = idCompteDepuisSaisie(lettrageCompte.value);
    lettrageCompteProposition = "";
    lettrageCompteGroupes = [];
    lettrageComptePreGroupes = [];
    render();
  };
  lettrageCompte?.addEventListener("change", appliquerLettrageCompte);
  lettrageCompte?.addEventListener("keydown", (ev) => {
    if ((ev as KeyboardEvent).key === "Enter" || (ev as KeyboardEvent).key === "Tab") appliquerLettrageCompte();
  });
  const mouvementsCompteLettrage = () =>
    mouvementsDuCompte(snap!, lettrageCompteId).map((m) => ({
      ligneId: m.ligneId,
      date: m.date,
      debit: m.debit,
      credit: m.credit,
      devise: m.devise,
      lettrage: m.lettrage || null,
      libelle: m.libelle,
      libellePiece: m.libelle,
      piece: m.piece || null,
      numero: m.numero,
      tiersId: m.tiersId,
      journal: m.journal,
    }));
  document.getElementById("btn-pre-lettrage-compte")?.addEventListener("click", () => {
    if (!snap || !lettrageCompteId) {
      error = "Choisissez un compte.";
      render();
      return;
    }
    const propose = proposerPreLettrage(mouvementsCompteLettrage(), { compteGeneral: true });
    lettrageComptePreGroupes = (propose.groupes || [])
      .filter((g) => g.equilibre)
      .map((g) => ({ ligneIds: g.ligneIds, code: g.code }));
    const details = (propose.groupes || [])
      .map(
        (g) =>
          `${g.code} · ${g.devise} · écart ${Math.abs(g.ecart).toFixed(2)} ${g.devise}`
      )
      .join(" ; ");
    lettrageCompteProposition =
      (propose.groupes || []).length > 0
        ? `${propose.groupes.length} pré-lettrage(s) proposé(s). Ce n’est pas un lettrage définitif. Rien n’a été écrit. ${details}`
        : "Aucun pré-lettrage proposé. Rien n’a été écrit.";
    error = "";
    render();
  });
  document.getElementById("btn-proposer-compte")?.addEventListener("click", () => {
    if (!snap || !lettrageCompteId) {
      error = "Choisissez un compte.";
      render();
      return;
    }
    const propose = proposerLettrageAuto(mouvementsCompteLettrage(), { compteGeneral: true });
    lettrageCompteGroupes = (propose.groupes || [])
      .filter((g) => g.equilibre)
      .map((g) => ({
        ligneIds: g.ligneIds,
        code: g.code,
      }));
    const ecarts = (propose.groupes || []).filter((g) => !g.equilibre);
    const details = (propose.groupes || [])
      .map(
        (g) =>
          `${g.code} · ${g.devise} · écart ${Math.abs(g.ecart).toFixed(2)} ${g.devise}`
      )
      .join(" ; ");
    lettrageCompteProposition =
      (propose.groupes || []).length > 0
        ? `${propose.groupes.length} rapprochement(s) proposé(s). Rien n’a été écrit. ${details}${
            ecarts.length
              ? " Un écart dans la même devise n’est enregistré que s’il est validé."
              : ""
          }`
        : "Aucun rapprochement proposé. Rien n’a été écrit.";
    error = "";
    render();
  });
  document.getElementById("btn-retenir-pre-compte")?.addEventListener("click", async () => {
    if (!["administrateur", "validateur", "saisie"].includes(user?.role || "")) {
      error = "Droit insuffisant pour pré-lettrer.";
      render();
      return;
    }
    if (!online) {
      error = "Internet requis pour retenir un pré-lettrage.";
      render();
      return;
    }
    if (!lettrageCompteId || lettrageComptePreGroupes.length === 0) {
      error = "Proposez d’abord le pré-lettrage.";
      render();
      return;
    }
    const res = await api.request("/api/lettrage-comptes/prelettrage/retenir", {
      method: "POST",
      body: JSON.stringify({ compteId: lettrageCompteId, groupes: lettrageComptePreGroupes }),
    });
    if (!res.ok) {
      error = (res.data && res.data.erreur) || "Pré-lettrage refusé.";
      render();
      return;
    }
    message = `Pré-lettrage retenu : ${((res.data && res.data.codes) || []).join(", ")}. Ce n’est pas encore un lettrage définitif.`;
    lettrageCompteProposition = "";
    lettrageComptePreGroupes = [];
    await doSync();
    render();
  });
  document.getElementById("btn-confirmer-pre-compte")?.addEventListener("click", async () => {
    if (!["administrateur", "validateur", "saisie"].includes(user?.role || "")) {
      error = "Droit insuffisant pour lettrer.";
      render();
      return;
    }
    if (!online) {
      error = "Internet requis pour confirmer un pré-lettrage.";
      render();
      return;
    }
    if (!snap || !lettrageCompteId) {
      error = "Choisissez un compte.";
      render();
      return;
    }
    const codes = [
      ...new Set(
        mouvementsDuCompte(snap, lettrageCompteId)
          .map((m) => String(m.lettrage || "").trim())
          .filter((c) => c && c === c.toLowerCase() && c !== c.toUpperCase())
      ),
    ];
    if (codes.length === 0) {
      error = "Aucun pré-lettrage à passer en lettrage définitif.";
      render();
      return;
    }
    const res = await api.request("/api/lettrage-comptes/prelettrage/confirmer", {
      method: "POST",
      body: JSON.stringify({ compteId: lettrageCompteId, codes }),
    });
    if (!res.ok) {
      error = (res.data && res.data.erreur) || "Confirmation refusée.";
      render();
      return;
    }
    message = `Lettrage définitif : ${((res.data && res.data.codes) || []).join(", ")}`;
    await doSync();
    render();
  });
  document.getElementById("btn-lettrer-compte")?.addEventListener("click", async () => {
    if (!online) {
      error = "Internet requis pour lettrer.";
      render();
      return;
    }
    if (!lettrageCompteId || lettrageCompteGroupes.length === 0) {
      error = "Proposez d’abord les rapprochements.";
      render();
      return;
    }
    for (const g of lettrageCompteGroupes) {
      const res = await api.request("/api/lettrage-comptes", {
        method: "POST",
        body: JSON.stringify({ compteId: lettrageCompteId, ligneIds: g.ligneIds, code: g.code }),
      });
      if (!res.ok) {
        error = (res.data && res.data.erreur) || "Lettrage refusé.";
        render();
        return;
      }
    }
    message = "Rapprochements lettrés.";
    lettrageCompteProposition = "";
    lettrageCompteGroupes = [];
    await doSync();
    render();
  });
  document.getElementById("btn-load-cloture")?.addEventListener("click", () => {
    void loadCloture(true);
  });
  if (moduleId === "cloture-exercice" && online && !clotureCache && !clotureEchec) void loadCloture(false);
  document.getElementById("f-cloture-journaux")?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!online) {
      error = "Internet requis pour clôturer les journaux.";
      render();
      return;
    }
    const confirmation = String(new FormData(ev.target as HTMLFormElement).get("confirmation") || "");
    const res = await api.request("/api/cloture-exercice/journaux", {
      method: "POST",
      body: JSON.stringify({ confirmation }),
    });
    if (!res.ok) {
      error = (res.data && res.data.erreur) || "Clôture refusée.";
      render();
      return;
    }
    message = "Journaux clos.";
    clotureCache = null;
    await loadCloture(true);
  });
  document.getElementById("btn-load-assistee")?.addEventListener("click", () => {
    void loadAssistee(true);
  });
  document.querySelectorAll(".btn-journal-porte").forEach((b) => {
    b.addEventListener("click", () => {
      journalPorteSaisie = String((b as HTMLElement).getAttribute("data-journal") || "");
      error = "";
      render();
    });
  });
  if (moduleId === "saisie-assistee" && online && !assisteeCache) void loadAssistee(false);
  if ((moduleId === "utilisateurs" || moduleId === "ecritures" || moduleId === "saisie-assistee") && online && !journauxDroitsCache) {
    void loadJournauxDroits(false);
  }
  document.getElementById("banque-compte")?.addEventListener("change", (ev) => {
    compteBanqueChoisi = String((ev.currentTarget as HTMLSelectElement).value || "");
    rapprochementCache = null;
    render();
  });
  document.getElementById("btn-rapprochement-auto")?.addEventListener("click", () => {
    void proposerRapprochementAuto();
  });
  document.getElementById("btn-pointer-rapprochement")?.addEventListener("click", () => {
    void pointerRapprochementAuto();
  });
  if (moduleId === "etats-suivi" && online && !echeancesCache && !echeancesEchec) void loadEcheances(false);
  const jnlFilter = document.getElementById("jnl-filter") as HTMLSelectElement | null;
  jnlFilter?.addEventListener("change", () => {
    journalFilterPorte = jnlFilter.value || null;
    render();
  });
  const fJournal = document.getElementById("f-journal") as HTMLFormElement | null;
  fJournal?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const fd = new FormData(fJournal);
    const res = await api.request("/api/journaux", {
      method: "POST",
      body: JSON.stringify({
        code: String(fd.get("code") || ""),
        libelle: String(fd.get("libelle") || ""),
        type_journal: String(fd.get("type_journal") || "OD"),
      }),
    });
    if (!res.ok) {
      error = res.data?.erreur || "Création du journal refusée.";
      render();
      return;
    }
    message = "Journal créé. Il apparaît dans la Saisie des écritures.";
    await refreshSnap();
    render();
  });
  for (const prefix of ["gl", "bal", "eta"]) {
    document.getElementById(`${prefix}-axes`)?.addEventListener("click", () => {
      lireFiltresAxes(prefix);
      render();
    });
  }
  document.getElementById("btn-load-echeances")?.addEventListener("click", () => {
    void loadEcheances(true);
  });
  if (moduleId === "echeances" && online && !echeancesCache && !echeancesEchec) void loadEcheances(false);
  if (moduleId === "parametres-projets" && online && !cycleCharge) void chargerCycleProjet();
  if ((moduleId === "rh" || moduleId === "parametres-rh") && online && !personnelCharge) {
    void chargerPersonnel(false);
  }
  document.querySelectorAll(".btn-relancer-solde").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!snap) return;
      const tiersId = (btn as HTMLElement).getAttribute("data-tiers") || "";
      const devise = (btn as HTMLElement).getAttribute("data-devise") || "CDF";
      const ligne = soldesTiersApp(snap).find((s) => s.tiersId === tiersId && s.devise === devise);
      if (!ligne) return;
      formRelance = formulaireDepuisSolde(ligne);
      render();
    });
  });
  document.querySelectorAll(".btn-relancer-retard").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!snap) return;
      const origine = (btn as HTMLElement).getAttribute("data-origine") || "";
      const id = (btn as HTMLElement).getAttribute("data-id") || "";
      const devise = (btn as HTMLElement).getAttribute("data-devise") || "CDF";
      const ligne = retardsApp(echeancesCache as never, snap).find(
        (r) => r.origine === origine && r.origineId === id && r.devise === devise
      );
      if (!ligne) return;
      formRelance = formulaireDepuisRetard(ligne);
      render();
    });
  });
  document.getElementById("btn-finaliser-relance")?.addEventListener("click", async () => {
    if (!formRelance) return;
    if (!online) {
      error = "Internet requis pour finaliser la relance.";
      render();
      return;
    }
    const montant = nombreMontantAffiche(
      (document.getElementById("relance-montant") as HTMLInputElement | null)?.value || formRelance.montant
    );
    const texte = (document.getElementById("relance-texte") as HTMLTextAreaElement | null)?.value || formRelance.texte;
    const date = (document.getElementById("relance-date") as HTMLInputElement | null)?.value || formRelance.date;
    const res = await api.request("/api/relances/finaliser", {
      method: "POST",
      body: JSON.stringify({
        origine: formRelance.origine,
        origineId: formRelance.origineId,
        tiersId: formRelance.tiersId || null,
        devise: formRelance.devise,
        montant,
        dateRelance: date,
        joursRetard: formRelance.jours,
        texte,
        projetId: formRelance.projetId || null,
        budgetLigneId: formRelance.budgetLigneId || null,
      }),
    });
    if (!res.ok) {
      error = res.data?.erreur || "Finalisation refusée.";
      render();
      return;
    }
    message = "Relance finalisée. Rien n’a été envoyé. Aucune pièce n’a été écrite.";
    render();
  });
  document.getElementById("btn-regler-relance")?.addEventListener("click", () => {
    void ouvrirReglementRelance();
  });
  document.getElementById("btn-load-taux")?.addEventListener("click", () => {
    void loadTaux(true);
  });
  if (moduleId === "parametres-change" && online && !tauxCache) void loadTaux(false);
  if (moduleId === "saisie-assistee" && journalPorteSaisie === "CHANGE" && online && !tauxCache) {
    void loadTaux(false);
  }
  document.getElementById("btn-load-budget")?.addEventListener("click", () => {
    void loadBudget(true);
  });
  document.querySelectorAll(".btn-edit-bailleur").forEach((btn) => {
    btn.addEventListener("click", () => {
      const el = btn as HTMLElement;
      const id = document.getElementById("bailleur-id") as HTMLInputElement | null;
      const code = document.getElementById("bailleur-code") as HTMLInputElement | null;
      const libelle = document.getElementById("bailleur-libelle") as HTMLInputElement | null;
      const actif = document.getElementById("bailleur-actif") as HTMLInputElement | null;
      if (id) id.value = el.getAttribute("data-id") || "";
      if (code) {
        code.value = el.getAttribute("data-code") || "";
        code.readOnly = code.value === "BAIL-UNESCO" || code.value === "BAIL-DINAC";
      }
      if (libelle) libelle.value = el.getAttribute("data-libelle") || "";
      if (actif) actif.checked = el.getAttribute("data-actif") !== "0";
    });
  });
  const projetBailleursSelect = document.getElementById("projet-bailleurs-projet") as HTMLSelectElement | null;
  const cocherBailleursProjet = () => {
    const liens = liensConnus(snap?.projet_bailleurs) || [];
    const projetId = projetBailleursSelect?.value || "";
    document.querySelectorAll('input[name="bailleurIds"]').forEach((input) => {
      const box = input as HTMLInputElement;
      box.checked = liens.some((l) => l.axe_projet_id === projetId && l.axe_bailleur_id === box.value);
    });
  };
  projetBailleursSelect?.addEventListener("change", cocherBailleursProjet);
  const fBailleur = document.getElementById("f-bailleur") as HTMLFormElement | null;
  fBailleur?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!online) {
      error = "L’enregistrement d’un bailleur demande la connexion.";
      render();
      return;
    }
    const fd = new FormData(fBailleur);
    const res = await api.request("/api/axes", {
      method: "POST",
      body: JSON.stringify({
        action: "upsert",
        typeAxe: "bailleur",
        id: String(fd.get("id") || "") || undefined,
        code: String(fd.get("code") || ""),
        libelle: String(fd.get("libelle") || ""),
        actif: (document.getElementById("bailleur-actif") as HTMLInputElement | null)?.checked !== false,
      }),
    });
    if (!res.ok) {
      error = res.data?.erreur || "Enregistrement du bailleur refusé.";
      render();
      return;
    }
    message = "Bailleur enregistré.";
    await api.pullAll();
    await refreshSnap();
    render();
  });
  document.querySelectorAll(".btn-projet-edit").forEach((btn) => {
    btn.addEventListener("click", () => {
      projetEditionId = (btn as HTMLElement).getAttribute("data-id") || "";
      render();
    });
  });
  document.getElementById("btn-projet-annuler")?.addEventListener("click", () => {
    projetEditionId = "";
    render();
  });
  const fProjet = document.getElementById("f-projet") as HTMLFormElement | null;
  fProjet?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!online) {
      error = "L’enregistrement d’un projet demande la connexion.";
      render();
      return;
    }
    const fd = new FormData(fProjet);
    const bailleurIds = fd.getAll("bailleurIds").map((v) => String(v));
    const actif = (document.getElementById("projet-actif") as HTMLInputElement | null)?.checked !== false;
    if (actif && bailleurIds.length === 0) {
      error = "Un projet sans bailleur n’est pas opérationnel. Rattachez au moins un bailleur.";
      render();
      return;
    }
    const edition = ((snap?.axes || []) as AxeProjetApp[]).find((a) => a.id === projetEditionId);
    const res = await api.request("/api/axes", {
      method: "POST",
      body: JSON.stringify({
        action: "upsert",
        typeAxe: "projet",
        id: projetEditionId || undefined,
        code: String(fd.get("code") || edition?.code || ""),
        libelle: String(fd.get("libelle") || ""),
        actif,
        dateOuverture: String(fd.get("dateOuverture") || ""),
        dateDebutPreparation: String(fd.get("dateDebutPreparation") || ""),
        dateDebutExecution: String(fd.get("dateDebutExecution") || ""),
        dateFin: String(fd.get("dateFin") || edition?.date_fin || ""),
        bailleurIds,
      }),
    });
    if (!res.ok) {
      error = res.data?.erreur || "Enregistrement du projet refusé.";
      render();
      return;
    }
    message = projetEditionId ? "Projet mis à jour." : "Projet enregistré.";
    projetEditionId = "";
    await api.pullAll();
    await refreshSnap();
    render();
  });
  const fEngagement = document.getElementById("f-engagement") as HTMLFormElement | null;
  fEngagement?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!online) {
      error = "L’engagement avant fonds demande la connexion.";
      render();
      return;
    }
    const fd = new FormData(fEngagement);
    const res = await api.request("/api/projets/engagements", {
      method: "POST",
      body: JSON.stringify({
        axeProjetId: String(fd.get("axeProjetId") || ""),
        devise: String(fd.get("devise") || "USD"),
        montant: Number(String(fd.get("montant") || "0").replace(",", ".")),
        source: String(fd.get("source") || "somme_decidee"),
        motif: String(fd.get("motif") || ""),
      }),
    });
    if (!res.ok) {
      error = res.data?.erreur || "Engagement refusé.";
      render();
      return;
    }
    engagementsCache = Array.isArray(res.data?.autorisations) ? res.data.autorisations : engagementsCache;
    message = "Plafond d’engagement autorisé.";
    render();
  });
  document.getElementById("btn-lire-cloture-projet")?.addEventListener("click", async () => {
    if (!online) {
      error = "La lecture des soldes de clôture demande la connexion.";
      render();
      return;
    }
    clotureProjetId = (document.getElementById("cloture-projet-id") as HTMLSelectElement | null)?.value || "";
    clotureProjetDate = (document.getElementById("cloture-projet-date") as HTMLInputElement | null)?.value || "";
    const q = new URLSearchParams();
    if (clotureProjetId) q.set("projet", clotureProjetId);
    if (clotureProjetDate) q.set("date", clotureProjetDate);
    const res = await api.request(`/api/cloture-projet?${q.toString()}`);
    if (!res.ok) {
      error = res.data?.erreur || "Soldes de clôture indisponibles.";
      render();
      return;
    }
    clotureProjetEtat = res.data?.etat || null;
    message = "Soldes lus. La clôture n’est pas confirmée.";
    render();
  });
  const fClotureProjet = document.getElementById("f-cloture-projet") as HTMLFormElement | null;
  fClotureProjet?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!online) {
      error = "La clôture de projet demande la connexion.";
      render();
      return;
    }
    const confirmation = String(new FormData(fClotureProjet).get("confirmation") || "");
    const projet = clotureProjetEtat?.projet;
    if (!projet || confirmation !== phraseClotureProjet(projet.code)) {
      error = "Pour confirmer, recopier la phrase demandée.";
      render();
      return;
    }
    const res = await api.request("/api/cloture-projet", {
      method: "POST",
      body: JSON.stringify({
        axeProjetId: projet.id,
        dateCloture: clotureProjetDate || projet.dateFin || "",
        confirmation,
        choixFonds: String(
          (document.querySelector('input[name="choixFonds"]:checked') as HTMLInputElement | null)
            ?.value || ""
        ),
        accordBailleur: String(
          (document.getElementById("cloture-accord-bailleur") as HTMLInputElement | null)?.value || ""
        ),
        projetCibleId: String(
          (document.getElementById("cloture-projet-cible") as HTMLSelectElement | null)?.value || ""
        ),
      }),
    });
    if (!res.ok) {
      error = res.data?.erreur || "Clôture de projet refusée.";
      render();
      return;
    }
    clotureProjetEtat = res.data?.etat || clotureProjetEtat;
    message = "Projet clos.";
    await api.pullAll();
    await refreshSnap();
    render();
  });
  document.getElementById("btn-rh-personnel")?.addEventListener("click", () => {
    void chargerPersonnel(true);
  });
  const fPersonnel = document.getElementById("f-personnel") as HTMLFormElement | null;
  fPersonnel?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!online) {
      error = "L’ajout du personnel demande la connexion.";
      render();
      return;
    }
    const fd = new FormData(fPersonnel);
    const res = await api.request("/api/rh/agents", {
      method: "POST",
      body: JSON.stringify({
        code: String(fd.get("code") || ""),
        nom: String(fd.get("nom") || ""),
        typeAgent: "agent",
        fonction: String(fd.get("fonction") || "") || null,
        axeProjetId: String(fd.get("axeProjetId") || "") || null,
        salaireBaseJour: fd.get("salaireBaseJour") ? Number(fd.get("salaireBaseJour")) : null,
        salaireBaseMois: fd.get("salaireBaseMois") ? Number(fd.get("salaireBaseMois")) : null,
        devise: String(fd.get("devise") || "USD"),
        joursOuvrablesDefaut: Number(fd.get("joursOuvrables") || 26),
      }),
    });
    if (!res.ok) {
      error = res.data?.erreur || "Ajout du personnel refusé.";
      render();
      return;
    }
    message = "Personnel ajouté.";
    await chargerPersonnel(false);
  });
  document.getElementById("btn-export-execution")?.addEventListener("click", () => {
    void exporterExecution();
  });
  document.querySelectorAll(".btn-budget-edit").forEach((btn) => {
    btn.addEventListener("click", () => {
      const el = btn as HTMLElement;
      const id = document.getElementById("budget-id") as HTMLInputElement | null;
      const libelle = document.getElementById("budget-libelle") as HTMLInputElement | null;
      const typeBudget = document.getElementById("budget-type") as HTMLSelectElement | null;
      const montantUsd = document.getElementById("budget-montant-usd") as HTMLInputElement | null;
      const montant = document.getElementById("budget-montant") as HTMLInputElement | null;
      const axe = document.getElementById("budget-axe") as HTMLSelectElement | null;
      if (id) id.value = el.getAttribute("data-id") || "";
      if (libelle) libelle.value = el.getAttribute("data-libelle") || "";
      if (typeBudget) {
        const type = el.getAttribute("data-type") || "";
        typeBudget.value = type === "ressource" || type === "depense" ? type : "";
      }
      if (montantUsd) montantUsd.value = el.getAttribute("data-montant-usd") || "0";
      if (montant) montant.value = el.getAttribute("data-montant") || "0";
      if (axe) axe.value = el.getAttribute("data-axe") || "";
      const phaseBudget = document.getElementById("budget-phase") as HTMLSelectElement | null;
      if (phaseBudget) phaseBudget.value = el.getAttribute("data-phase") || "";
    });
  });
  const fBudget = document.getElementById("f-budget") as HTMLFormElement | null;
  fBudget?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!online) {
      error = "La saisie du budget demande la connexion.";
      render();
      return;
    }
    const fd = new FormData(fBudget);
    const typeLigne = String(fd.get("typeLigne") || "");
    if (typeLigne !== "ressource" && typeLigne !== "depense") {
      error = "Choisir Ressource ou Dépense.";
      render();
      return;
    }
    const phaseProjet = String(fd.get("phaseProjet") || "");
    if (typeLigne === "depense" && phaseProjet !== "preparation" && phaseProjet !== "execution") {
      error = "Une ligne de dépense doit indiquer Préparation ou Exécution.";
      render();
      return;
    }
    const res = await api.request("/api/budget", {
      method: "POST",
      body: JSON.stringify({
        action: "upsert",
        id: String(fd.get("id") || "").trim() || undefined,
        libelle: String(fd.get("libelle") || ""),
        typeLigne,
        phaseProjet: typeLigne === "depense" ? phaseProjet : null,
        montantPrevisionnelUsd: Number(fd.get("montantPrevisionnelUsd") || 0),
        montantPrevisionnel: Number(fd.get("montantPrevisionnel") || 0),
        montantEngagementUsd: Number(fd.get("montantEngagementUsd") || 0),
        montantEngagement: Number(fd.get("montantEngagement") || 0),
        axeFinancementId: String(fd.get("axeFinancementId") || "") || undefined,
        axeType:
          (document.getElementById("budget-axe") as HTMLSelectElement | null)
            ?.selectedOptions[0]?.getAttribute("data-type") || undefined,
      }),
    });
    if (!res.ok) {
      error = (res.data && res.data.erreur) || "Enregistrement budget refusé.";
      render();
      return;
    }
    message = "Ligne budgétaire enregistrée. USD et CDF restent séparés.";
    await loadBudget(false);
  });
  bindPartDesBailleurs();
  if (moduleId === "parametres-budget" && online && !budgetCache) void loadBudget(false);
  if (moduleId === "saisie-assistee" && online && !budgetSaisiePret) {
    budgetSaisiePret = true;
    void loadBudget(false);
  }
  const saisieProjet = document.getElementById("saisie-projet") as HTMLSelectElement | null;
  const saisieBudget = document.getElementById("saisie-budget") as HTMLSelectElement | null;
  const optionsBudgetSource = saisieBudget
    ? Array.from(saisieBudget.options)
        .filter((opt) => opt.value)
        .map((opt) => ({
          value: opt.value,
          text: opt.textContent || "",
          projet: opt.getAttribute("data-projet") || "",
          code: opt.getAttribute("data-code") || "",
          prefixe: opt.getAttribute("data-prefixe") || "",
          type: opt.getAttribute("data-type") || "",
        }))
    : [];
  const filtrerLignesBudget = () => {
    if (!saisieProjet || !saisieBudget) return;
    const projet = saisieProjet.value;
    const ressourcesSeulement = journalPorteSaisie === "ENTREE";
    const depensesSeulement =
      journalPorteSaisie === "SORTIE" || journalPorteSaisie === "ACHAT";
    const choisi = saisieBudget.value;
    const proposees = optionsBudgetSource.filter((opt) => {
      if (!projet || opt.projet !== projet) return false;
      const ligne = {
        code: opt.code,
        compte_prefixe: opt.prefixe,
        type_ligne: opt.type,
      };
      if (ressourcesSeulement && !estLigneRessourceBudget(ligne)) return false;
      if (depensesSeulement && !estLigneDepenseBudget(ligne)) return false;
      return true;
    });
    saisieBudget.innerHTML =
      `<option value="">— choisir une ligne du projet —</option>` +
      proposees
        .map(
          (opt) =>
            `<option value="${esc(opt.value)}" data-projet="${esc(opt.projet)}" data-code="${esc(opt.code)}" data-prefixe="${esc(opt.prefixe)}" data-type="${esc(opt.type)}">${esc(opt.text)}</option>`
        )
        .join("");
    if (proposees.some((opt) => opt.value === choisi)) saisieBudget.value = choisi;
    const hint = document.getElementById("saisie-budget-hint");
    if (hint) {
      hint.textContent = !projet
        ? ""
        : ressourcesSeulement
          ? `${proposees.length} ligne${proposees.length > 1 ? "s" : ""} Ressource de ce projet`
          : depensesSeulement
            ? `${proposees.length} ligne${proposees.length > 1 ? "s" : ""} Dépense de ce projet`
            : `${proposees.length} ligne${proposees.length > 1 ? "s" : ""} de ce projet`;
    }
  };
  const filtrerBailleursSaisie = () => {
    const select = document.getElementById("saisie-bailleur") as HTMLSelectElement | null;
    if (!saisieProjet || !select || !snap) return;
    const liens = liensConnus(snap.projet_bailleurs);
    const proposes = bailleursPourProjet(snap.axes || [], liens, saisieProjet.value);
    const choisi = select.value;
    const unique = liens ? idBailleurSiUnique(proposes) : "";
    select.innerHTML =
      `<option value="">${saisieProjet.value ? "— choisir un bailleur du projet —" : "— choisir d’abord un projet —"}</option>` +
      proposes
        .map((b) => `<option value="${esc(b.id)}">${esc(b.code)} — ${esc(b.libelle)}</option>`)
        .join("");
    if (proposes.some((b) => b.id === choisi)) select.value = choisi;
    else select.value = unique;
    const hint = document.getElementById("saisie-bailleur-hint");
    if (hint) {
      hint.textContent = !saisieProjet.value
        ? ""
        : proposes.length === 0
          ? messageProjetSansBailleur()
          : proposes.length === 1
            ? "Bailleur unique de ce projet, déjà proposé."
            : `${proposes.length} bailleurs de ce projet.`;
    }
  };
  saisieProjet?.addEventListener("change", () => {
    filtrerLignesBudget();
    filtrerBailleursSaisie();
  });
  filtrerLignesBudget();
  filtrerBailleursSaisie();
  if (moduleId === "saisie-assistee" && prefillReglementApp) {
    appliquerPrefillSaisie(prefillReglementApp);
  }
  document.getElementById("btn-rh-smig")?.addEventListener("click", () => {
    void loadSmig();
  });
  const auxTiers = document.getElementById("aux-tiers") as HTMLSelectElement | null;
  auxTiers?.addEventListener("change", () => {
    auxiliaireTiersId = auxTiers.value || null;
    auxiliaireMode = null;
    auxiliaireGroupes = null;
    auxiliaireEcartes = [];
    render();
  });
  const typeTiersNouveau = document.getElementById("type-tiers-nouveau") as HTMLSelectElement | null;
  typeTiersNouveau?.addEventListener("change", () => {
    tiersTypeNouveau = typeTiersNouveau.value || "fournisseur";
    render();
  });
  const fTiers = document.getElementById("f-tiers") as HTMLFormElement | null;
  fTiers?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const fd = new FormData(fTiers);
    const typeTiers = String(fd.get("type_tiers") || "fournisseur");
    if (typeTiers === "agent") {
      error = "Le personnel s’ajoute dans Paramètres RH ou RH — paiements des salaires.";
      render();
      return;
    }
    const res = await api.request("/api/tiers", {
      method: "POST",
      body: JSON.stringify({
        nom: String(fd.get("nom") || ""),
        typeTiers,
      }),
    });
    if (!res.ok) {
      error = (res.data && res.data.erreur) || "Tiers refusé.";
      render();
      return;
    }
    message = `Tiers ${res.data?.tiers?.code || ""} créé.`;
    if (online) await doSync();
    else render();
  });
  document.getElementById("btn-pre-lettrage")?.addEventListener("click", () => {
    const id = auxiliaireTiersId || auxTiers?.value || "";
    if (!snap || !id) return;
    const r = proposerPreLettrage(mouvementsTiers(snap, id));
    auxiliaireTiersId = id;
    auxiliaireMode = "pre";
    auxiliaireGroupes = r.groupes;
    auxiliaireEcartes = r.ecartes;
    message = r.groupes.length
      ? `${r.groupes.length} pré-lettrage(s) proposé(s). Rien n’a été écrit.`
      : "Aucun pré-lettrage proposé. Rien n’a été écrit.";
    render();
  });
  document.getElementById("btn-lettrage-auto")?.addEventListener("click", () => {
    const id = auxiliaireTiersId || auxTiers?.value || "";
    if (!snap || !id) return;
    const r = proposerLettrageAuto(mouvementsTiers(snap, id));
    auxiliaireTiersId = id;
    auxiliaireMode = "auto";
    auxiliaireGroupes = r.groupes;
    auxiliaireEcartes = r.ecartes;
    message = r.groupes.length
      ? `${r.groupes.length} rapprochement(s) proposé(s). Rien n’a été écrit.`
      : "Aucun rapprochement proposé. Rien n’a été écrit.";
    render();
  });
  document.getElementById("btn-retenir-pre")?.addEventListener("click", () => {
    void appliquerLettrage("pre");
  });
  document.getElementById("btn-appliquer-auto")?.addEventListener("click", () => {
    void appliquerLettrage("auto");
  });
  document.getElementById("btn-confirmer-pre")?.addEventListener("click", () => {
    void confirmerPreLettrage();
  });
  document.getElementById("btn-lettrer-manuel")?.addEventListener("click", () => {
    void lettrerSelection();
  });
}

async function ouvrirReglementRelance() {
  if (!formRelance) return;
  const montant = nombreMontantAffiche(
    (document.getElementById("relance-montant") as HTMLInputElement | null)?.value || formRelance.montant
  );
  if (online) {
    const res = await api.request("/api/relances/controle-reglement", {
      method: "POST",
      body: JSON.stringify({
        tiersId: formRelance.tiersId || undefined,
        devise: formRelance.devise,
        montant,
        soldeOuvert: formRelance.soldeOuvert,
        projetId: formRelance.projetId || undefined,
        porte: formRelance.porte,
      }),
    });
    if (!res.ok) {
      error = res.data?.erreur || "Règlement refusé.";
      render();
      return;
    }
  }
  prefillReglementApp = {
    porte: formRelance.porte,
    date: (document.getElementById("relance-date") as HTMLInputElement | null)?.value || formRelance.date,
    libelle: `Règlement — ${formRelance.tiersNom}`,
    montant,
    devise: formRelance.devise,
    projetId: formRelance.projetId,
    budgetLigneId: formRelance.budgetLigneId,
    tiersId: formRelance.tiersId,
    nomOccasionnel: formRelance.nomOccasionnel || formRelance.tiersNom,
    compteNumero: formRelance.compteNumero,
  };
  journalPorteSaisie = formRelance.porte;
  moduleId = "saisie-assistee";
  message = `Saisie préremplie : ${formRelance.montant} ${formRelance.devise}. Rien n’est écrit avant confirmation.`;
  render();
}

async function loadEcheances(manuel: boolean) {
  if (!online) {
    if (manuel) {
      error = "Internet requis pour actualiser les échéances.";
      render();
    }
    return;
  }
  if (!manuel && (echeancesCache || echeancesEchec)) return;
  if (echeancesEnCours) return;
  if (manuel) echeancesEchec = false;
  echeancesEnCours = true;
  try {
    const res = await api.request("/api/echeances");
    if (!res.ok) {
      echeancesEchec = true;
      error = res.data?.erreur || "Impossible de charger les échéances.";
      render();
      return;
    }
    echeancesEchec = false;
    echeancesCache = (res.data || {}) as Record<string, unknown>;
    if (manuel) message = "Suivi des échéances actualisé.";
    error = "";
    render();
  } finally {
    echeancesEnCours = false;
  }
}

async function loadTaux(manuel: boolean) {
  if (!online) return;
  const res = await api.request(`/api/taux-change?date=${new Date().toISOString().slice(0, 10)}`);
  if (!res.ok) {
    if (manuel) {
      error = res.data?.erreur || "Impossible de charger les taux.";
      render();
    }
    return;
  }
  tauxCache = (res.data || {}) as Record<string, unknown>;
  if (manuel) message = "Taux actualisés.";
  render();
}

async function loadBudget(manuel: boolean) {
  if (!online) return;
  const res = await api.request("/api/budget");
  if (!res.ok) {
    if (manuel) {
      error = res.data?.erreur || "Impossible de charger le budget.";
      render();
    }
    return;
  }
  budgetCache = (res.data || {}) as Record<string, unknown>;
  if (manuel) message = "Budget actualisé.";
  render();
}

async function loadSmig() {
  if (!online) {
    error = "Internet requis pour charger le SMIG.";
    render();
    return;
  }
  const smig = await api.request("/api/rh/smig");
  const box = document.getElementById("rh-smig-box");
  if (!smig.ok) {
    error = smig.data?.erreur || "SMIG indisponible.";
    render();
    return;
  }
  const montant = smig.data?.montant ?? smig.data?.smig ?? smig.data?.valeur;
  if (box) box.textContent = `SMIG : ${montant != null ? money(Number(montant)) : "chargé"}`;
  message = "SMIG / barème chargés.";
  error = "";
}

async function appliquerLettrage(mode: "pre" | "auto") {
  if (!["administrateur", "validateur", "saisie"].includes(user?.role || "")) {
    error = "Droit insuffisant pour lettrer.";
    render();
    return;
  }
  if (!online) {
    error = "Internet requis pour écrire un lettrage. La proposition locale reste visible.";
    render();
    return;
  }
  const tiersId = auxiliaireTiersId || (document.getElementById("aux-tiers") as HTMLSelectElement | null)?.value || "";
  const coches =
    mode === "pre"
      ? [...document.querySelectorAll(".aux-groupe:checked")].map((el) => (el as HTMLInputElement).value)
      : (auxiliaireGroupes || []).map((g) => g.code);
  const groupes = (auxiliaireGroupes || []).filter((g) => coches.includes(g.code));
  if (!tiersId || !groupes.length) {
    error = mode === "pre" ? "Cochez au moins un pré-lettrage à retenir." : "Aucun rapprochement à lettrer.";
    render();
    return;
  }
  const path = mode === "pre" ? "/api/tiers/lettrage/prelettrage/retenir" : "/api/tiers/lettrage/appliquer";
  const res = await api.request(path, {
    method: "POST",
    body: JSON.stringify({
      tiersId,
      groupes: groupes.map((g) => ({ ligneIds: g.ligneIds, code: g.code })),
    }),
  });
  if (!res.ok) {
    error = res.data?.erreur || "Lettrage refusé.";
    render();
    return;
  }
  message = mode === "pre" ? "Pré-lettrage retenu." : "Rapprochements lettrés.";
  error = "";
  auxiliaireGroupes = null;
  auxiliaireMode = null;
  await doSync();
}

async function confirmerPreLettrage() {
  if (!online) {
    error = "Internet requis pour passer un pré-lettrage en lettrage définitif.";
    render();
    return;
  }
  const tiersId = auxiliaireTiersId || (document.getElementById("aux-tiers") as HTMLSelectElement | null)?.value || "";
  if (!snap || !tiersId) return;
  const codes = [
    ...new Set(
      mouvementsTiers(snap, tiersId)
        .map((m) => String(m.lettrage || "").trim())
        .filter((c) => c && c === c.toLowerCase() && c !== c.toUpperCase())
    ),
  ];
  if (!codes.length) {
    error = "Aucun pré-lettrage à passer en lettrage définitif.";
    render();
    return;
  }
  const res = await api.request("/api/tiers/lettrage/prelettrage/confirmer", {
    method: "POST",
    body: JSON.stringify({ tiersId, codes }),
  });
  if (!res.ok) {
    error = res.data?.erreur || "Confirmation refusée.";
    render();
    return;
  }
  message = "Pré-lettrage passé en lettrage définitif.";
  error = "";
  await doSync();
}

async function lettrerSelection() {
  if (!online) {
    error = "Internet requis pour lettrer la sélection.";
    render();
    return;
  }
  const ligneIds = [...document.querySelectorAll(".aux-ligne:checked")].map(
    (el) => (el as HTMLInputElement).value
  );
  if (ligneIds.length < 2) {
    error = "Cochez au moins deux lignes à lettrer.";
    render();
    return;
  }
  const res = await api.request("/api/tiers/lettrage", {
    method: "POST",
    body: JSON.stringify({ ligneIds, code: "MAN" }),
  });
  if (!res.ok) {
    error = res.data?.erreur || "Lettrage manuel refusé.";
    render();
    return;
  }
  message = "Sélection lettrée.";
  error = "";
  await doSync();
}

async function chargerPersonnel(manuel: boolean) {
  if (!online) {
    if (manuel) {
      error = "Le chargement du personnel demande la connexion.";
      render();
    }
    return;
  }
  personnelCharge = true;
  const res = await api.request("/api/rh/agents");
  if (!res.ok) {
    personnelCharge = false;
    error = res.data?.erreur || "Personnel indisponible.";
    render();
    return;
  }
  personnelCache = Array.isArray(res.data?.agents) ? (res.data.agents as PersonnelApp[]) : [];
  if (manuel) message = `${personnelCache.length} fiche(s) de personnel chargée(s).`;
  render();
}

async function chargerCycleProjet() {
  if (!online || cycleCharge) return;
  cycleCharge = true;
  const res = await api.request("/api/projets/engagements");
  if (res.ok && Array.isArray(res.data?.autorisations)) {
    engagementsCache = res.data.autorisations;
  } else {
    cycleCharge = false;
  }
  render();
}

async function exporterExecution() {
  if (!online) {
    error = "L’export de l’exécution budgétaire demande la connexion.";
    render();
    return;
  }
  const res = await api.request("/api/export/execution-budgetaire");
  const csv = typeof res.data?.raw === "string" ? res.data.raw : "";
  if (!res.ok || !csv) {
    error = res.data?.erreur || "Export exécution CSV impossible.";
    render();
    return;
  }
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `dinac-execution-budgetaire-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
  message = "Export exécution CSV téléchargé.";
  render();
}

function render() {
  if (!user) renderLogin();
  else renderApp();
}

function parseHandoffUrl(raw: string | undefined | null): {
  token?: string;
  expire_le?: string;
  status?: string;
  email?: string;
  message?: string;
  host?: string;
} {
  if (!raw) return {};
  try {
    const u = new URL(raw);
    return {
      host: u.hostname,
      token: u.searchParams.get("token") || undefined,
      expire_le: u.searchParams.get("expire_le") || undefined,
      status: u.searchParams.get("status") || undefined,
      email: u.searchParams.get("email") || undefined,
      message: u.searchParams.get("message") || undefined,
    };
  } catch {
    const m = /[?&]token=([^&]+)/.exec(raw);
    const e = /[?&]expire_le=([^&]+)/.exec(raw);
    const s = /[?&]status=([^&]+)/.exec(raw);
    const em = /[?&]email=([^&]+)/.exec(raw);
    const msg = /[?&]message=([^&]+)/.exec(raw);
    return {
      host: /dinac:\/\/auth/i.test(raw)
        ? "auth"
        : /dinac:\/\/open/i.test(raw)
          ? "open"
          : undefined,
      token: m ? decodeURIComponent(m[1]) : undefined,
      expire_le: e ? decodeURIComponent(e[1]) : undefined,
      status: s ? decodeURIComponent(s[1]) : undefined,
      email: em ? decodeURIComponent(em[1]) : undefined,
      message: msg ? decodeURIComponent(msg[1]) : undefined,
    };
  }
}

function handleAuthDeepLink(raw: string | undefined | null) {
  const parsed = parseHandoffUrl(raw);
  if (parsed.token) {
    void applyHandoffToken(parsed.token, parsed.expire_le);
    return;
  }
  if (parsed.status === "pending") {
    error = "";
    message =
      `Demande Gmail enregistrée${parsed.email ? ` (${parsed.email})` : ""}. ` +
      `Un Ordonnateur doit valider le compte et attribuer un rôle.`;
    renderLogin();
    return;
  }
  if (parsed.status === "refuse") {
    message = "";
    error = `Inscription refusée${parsed.email ? ` (${parsed.email})` : ""}.`;
    renderLogin();
    return;
  }
  if (parsed.status === "error" || parsed.message) {
    message = "";
    error = parsed.message || "Échec connexion Gmail.";
    renderLogin();
  }
}

async function applyHandoffToken(token: string, expire?: string) {
  error = "";
  message = "Reprise de la session navigateur…";
  renderLogin();
  online = await api.isOnline();
  if (!online) {
    error = "Internet requis pour reprendre la session web.";
    renderLogin();
    return;
  }
  const me = await api.fetchMe(token);
  if (!me.ok || !me.utilisateur) {
    error = me.erreur || "Handoff refusé — reconnectez-vous dans l’app.";
    renderLogin();
    return;
  }
  await store.saveSession({
    token,
    utilisateur: me.utilisateur,
    expire_le: expire,
  });
  user = me.utilisateur;
  expireLe = expire || null;
  message = "Session reprise depuis le navigateur.";
  await doSync();
  startSyncLoop((await store.getConfig()).syncIntervalSec);
}

function watchDeepLinks() {
  void CapApp.addListener("appUrlOpen", ({ url }) => {
    handleAuthDeepLink(url);
  });
}

function showUpdateDialog(info: update.UpdateInfo) {
  const existing = document.getElementById("update-dialog");
  if (existing) existing.remove();
  const wrap = document.createElement("div");
  wrap.id = "update-dialog";
  wrap.className = "update-backdrop";
  wrap.innerHTML = `<div class="update-dialog" role="dialog" aria-modal="true">
    <h2>Mise à jour disponible</h2>
    <p>Version <strong>${esc(info.latest)}</strong> disponible
      (installée : ${esc(info.current)}).</p>
    <p class="hint">Téléchargement en cache app puis installation. Les APK orphelins sont nettoyés au prochain lancement.</p>
    <div class="actions">
      <button type="button" id="upd-install">Télécharger / Installer</button>
      <button type="button" class="secondary" id="upd-later">Plus tard</button>
    </div>
  </div>`;
  document.body.appendChild(wrap);
  document.getElementById("upd-install")!.addEventListener("click", () => {
    void update.openApkDownload(info.apkUrl);
    wrap.remove();
  });
  document.getElementById("upd-later")!.addEventListener("click", () => {
    void update.skipVersion(info.latest);
    wrap.remove();
  });
}

async function maybeCheckUpdate(force = false) {
  if (!(await api.isOnline())) return;
  const info = await update.checkForUpdate({ force });
  if (info) showUpdateDialog(info);
}

async function manualCheckUpdates() {
  error = "";
  message = "Vérification des mises à jour…";
  render();
  if (!(await api.isOnline())) {
    error = "Internet requis pour vérifier les mises à jour.";
    message = "";
    render();
    return;
  }
  const res = await update.manualCheck();
  if (res.status === "available" && res.info) {
    message = "";
    render();
    showUpdateDialog(res.info);
    return;
  }
  if (res.status === "up-to-date") {
    message = `Application à jour · v${esc(res.info?.current || appVersion)}`;
    error = "";
    render();
    return;
  }
  error = res.erreur || "Échec de la vérification.";
  message = "";
  render();
}

function startUpdateLoop() {
  void maybeCheckUpdate(true);
  window.setInterval(() => void maybeCheckUpdate(false), 6 * 60 * 60 * 1000);
}

async function boot() {
  watchDeepLinks();
  try {
    const info = await CapApp.getInfo();
    appVersion = info.version || "";
  } catch {
    appVersion = String((import.meta as any).env?.VITE_APP_VERSION || "");
  }
  await update.onAppLaunchCleanup();
  startUpdateLoop();

  try {
    const launch = await CapApp.getLaunchUrl();
    if (launch?.url) {
      const parsed = parseHandoffUrl(launch.url);
      if (parsed.token || parsed.status) {
        handleAuthDeepLink(launch.url);
        if (parsed.token) return;
      }
    }
  } catch {
    /* pas de launch URL */
  }

  try {
    apiUrlCourante = String((await store.getConfig()).apiUrl || "");
  } catch {
    /* URL lue plus tard */
  }
  const session = await store.getSession();
  online = session.ok && session.utilisateur ? await api.sessionLive() : await api.isOnline();
  if (session.ok && session.utilisateur) {
    user = session.utilisateur;
    expireLe = session.expire_le || null;
    chargerDroitsLocaux();
    if (online) await loadJournauxDroits(true);
    await refreshSnap();
    startSyncLoop((await store.getConfig()).syncIntervalSec);
    if (online) await doSync();
    else {
      message = "Hors ligne — modules locaux disponibles.";
      render();
    }
    return;
  }
  if (session.reason === "expired") {
    error = "Session expirée — Internet requis pour valider à nouveau.";
  }
  renderLogin();
}

void boot();
