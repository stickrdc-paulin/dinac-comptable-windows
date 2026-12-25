import { getSoldesFondsParProjetsLocal } from "./projet-fonds";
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
import { nouvelleSaisieAutoriseeSurCompte } from "./plan-saisie";
import {
  htmlEtatsSuivi,
  htmlLettrageComptes,
  mouvementsDuCompte,
  type VueSuivi,
} from "./suivi-local";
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

type User = {
  id: string;
  login: string;
  nomComplet: string;
  role: string;
  livre?: "exercice" | "reel";
  peutChoisirLivre?: boolean;
};

/** Parité menus web (AppShell / modules.ts) + À propos Windows (MAJ). */
const MODULES = [
  { id: "accueil", label: "Accueil", groupe: "accueil" },
  { id: "saisie-assistee", label: "Saisie des écritures", groupe: "saisie" },
  { id: "echeances", label: "Échéances et retards", groupe: "saisie" },
  { id: "cloture-exercice", label: "Clôture d’exercice", groupe: "saisie" },
  { id: "journaux", label: "Journaux", groupe: "consultation" },
  { id: "grand-livre", label: "Grand livre", groupe: "consultation" },
  { id: "balance", label: "Balance", groupe: "consultation" },
  { id: "auxiliaire", label: "Auxiliaire (tiers)", groupe: "consultation" },
  { id: "lettrage-comptes", label: "Lettrage des comptes", groupe: "consultation" },
  { id: "relances", label: "Relances", groupe: "consultation" },
  { id: "banque", label: "Rapprochement bancaire", groupe: "consultation" },
  { id: "etats", label: "États financiers", groupe: "consultation" },
  { id: "etats-suivi", label: "États de suivi", groupe: "consultation" },
  { id: "plan", label: "Plan SYCEBNL", groupe: "parametres" },
  { id: "parametres-rh", label: "Paramètres RH", groupe: "parametres" },
  { id: "parametres-change", label: "Taux de change", groupe: "parametres" },
  { id: "parametres-budget", label: "Budget prévisionnel", groupe: "parametres" },
  { id: "parametres-projets", label: "Projets", groupe: "parametres" },
  { id: "parametres-bailleurs", label: "Bailleurs", groupe: "parametres" },
  { id: "a-propos", label: "À propos", groupe: "parametres" },
  { id: "rh", label: "RH — paiements des salaires", groupe: "rh" },
  { id: "utilisateurs", label: "Droits / utilisateurs", groupe: "admin" },
  { id: "tracabilite", label: "Traçabilité", groupe: "admin" },
  { id: "export", label: "Export", groupe: "admin" },
  { id: "aide", label: "Guide / FAQ", groupe: "aide" },
] as const;

const NAV_GROUPES = [
  { id: "saisie", label: "Saisie" },
  { id: "consultation", label: "Consultation" },
  { id: "parametres", label: "Paramètres" },
  { id: "rh", label: "RH" },
  { id: "admin", label: "Administration" },
  { id: "aide", label: "Aide" },
] as const;

type ModuleId = (typeof MODULES)[number]["id"];

const appEl = document.getElementById("app")!;
let user: User | null = null;
let online = false;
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
let wasOnline = false;
let nasOk = false;
let pending = 0;
let message = "";
let error = "";
let syncTimer: number | undefined;
let expireLe: string | null = null;
let moduleId: ModuleId = "accueil";
let journalPorteSaisie = "";
let formRelance: FormulaireRelanceApp | null = null;
let prefillReglementApp: PrefillReglementApp | null = null;
let journalFilterPorte: string | null = null;
let auxiliaireTiersId: string | null = null;
let tiersTypeNouveau = "fournisseur";
let auxiliaireMode: "pre" | "auto" | null = null;
let auxiliaireGroupes: GroupeLettrage[] | null = null;
let auxiliaireEcartes: { ligneId: string; motif: string }[] = [];
let echeancesCache: Record<string, unknown> | null = null;
let echeancesEchec = false;
let echeancesEnCours = false;
let suiviVue: VueSuivi = "balance-tiers";
let suiviTiersId = "";
let lettrageCompteId = "";
let lettrageCompteProposition = "";
let lettrageCompteGroupes: { ligneIds: string[]; code: string }[] = [];
let lettrageComptePreGroupes: { ligneIds: string[]; code: string }[] = [];
let clotureCache: Record<string, unknown> | null = null;
let clotureEchec = false;
let clotureEnCours = false;
let assisteeCache: { brouillard?: unknown[]; modeles?: unknown[]; abonnements?: unknown[] } | null = null;
let journauxDroitsCache: { restreint?: boolean; journaux?: string[] } | null = null;
let compteBanqueChoisi = "";
let rapprochementCache: {
  compteId?: string;
  propositions?: { releveId?: string; ligneId?: string; montant?: number; devise?: string }[];
  message?: string;
} | null = null;
let snap: Awaited<ReturnType<typeof window.dinac.snapshot>> | null = null;
let filtreAxeProjet = "";
let filtreAxeFonds = "";
let filtreAxeBailleur = "";
let balanceFiltree: unknown[] | null = null;
let etatsFiltres: Awaited<ReturnType<typeof window.dinac.snapshot>>["etats"] | null = null;
let glSortieHtml = "";
let glCompteId = "";
let filtreListePlan: "tous" | "actifs" | "sommeil" = "tous";
let ficheCompteId = "";
/** Anti double-clic / double-submit (login, sync, Plan, écriture). */
let actionBusy = false;
let syncBusy = false;
let budgetSaisiePret = false;
let budgetModuleCharge = false;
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

const ROLE_LABELS: Record<string, string> = {
  administrateur: "Ordonnateur",
  validateur: "Validateur",
  saisie: "Préparateur",
  tresorerie: "Vérificateur",
  consultation: "Lecteur",
};

/** Aligné web `roles.ts` / electron `roles.cjs` — droits offline. */
type RoleGuide = { resume: string; peut: string[]; nePeutPas: string[] };
const ROLE_GUIDES: Record<string, RoleGuide> = {
  administrateur: {
    resume: "Ordonnateur — pilotage complet et 5 comptes nominatifs (plafond DAO).",
    peut: [
      "Tout ce que les autres rôles peuvent faire",
      "Gérer le plan comptable et les utilisateurs",
      "Module RH bonus (agents / paiements)",
      "Exporter et consulter toute la traçabilité",
    ],
    nePeutPas: [
      "Créer plus de 5 utilisateurs (plafond DAO)",
      "Modifier la marque ou les licences hors périmètre STICK",
    ],
  },
  validateur: {
    resume: "Validateur — contrôle métier et paramétrage, sans gestion des comptes nominatifs.",
    peut: [
      "Créer / modifier le plan comptable",
      "Saisir et consulter écritures, journaux, grand livre, balance",
      "Gérer tiers, banque, états et exports métier",
      "Module RH bonus (agents / paiements)",
    ],
    nePeutPas: [
      "Changer le rôle d’un autre utilisateur",
      "Administrer la liste des comptes nominatifs",
    ],
  },
  saisie: {
    resume: "Préparateur — prépare les écritures et les éléments RH agents (pas le plan ni la banque).",
    peut: [
      "Préparer des écritures équilibrées",
      "Créer / modifier des tiers",
      "Module RH bonus : agents et préparation des paiements",
      "Consulter journaux, grand livre, balance, états et banque (lecture)",
    ],
    nePeutPas: [
      "Modifier le plan comptable",
      "Pointer ou importer un relevé bancaire (rôle Vérificateur)",
      "Changer les rôles ou droits des utilisateurs",
    ],
  },
  tresorerie: {
    resume: "Vérificateur — rapprochement bancaire / pointage, distinct de la préparation d’écritures.",
    peut: [
      "Pointer / dépointer les mouvements bancaires",
      "Consulter journaux, grand livre, balance, états, tiers et RH (lecture)",
    ],
    nePeutPas: [
      "Saisir ou modifier une écriture comptable",
      "Créer / modifier des tiers ou le plan comptable",
      "Changer les rôles utilisateurs",
    ],
  },
  consultation: {
    resume: "Lecteur — consultation seule, sans écriture ni préparation RH.",
    peut: [
      "Consulter plan, écritures, journaux, grand livre, balance",
      "Consulter tiers, banque, RH, états et traçabilité",
      "Télécharger les exports CSV (lecture)",
    ],
    nePeutPas: [
      "Saisir ou modifier une écriture",
      "Créer un tiers, pointer la banque, changer un rôle",
      "Modifier le plan comptable",
    ],
  },
};

function canWriteComptes(role: string | undefined) {
  return role === "administrateur" || role === "validateur";
}
function canSaisirEcritures(role: string | undefined) {
  return role === "administrateur" || role === "validateur" || role === "saisie";
}
function canEcrireDirectement(role: string | undefined) {
  return role === "administrateur" || role === "validateur";
}
function canManageUsers(role: string | undefined) {
  return role === "administrateur";
}
function canWriteMetier(role: string | undefined) {
  return role === "administrateur" || role === "validateur" || role === "saisie";
}
function canWriteBanque(role: string | undefined) {
  return role === "administrateur" || role === "validateur" || role === "tresorerie";
}
function canWriteRh(role: string | undefined) {
  return role === "administrateur" || role === "validateur" || role === "saisie";
}
function canWriteTaux(role: string | undefined) {
  return role === "administrateur";
}
function canWriteBudget(role: string | undefined) {
  return role === "administrateur" || role === "validateur";
}
function canWriteAxes(role: string | undefined) {
  return role === "administrateur" || role === "validateur";
}

/** Menus masqués si le rôle n’a pas le droit d’écriture associé. */
function canOpenModule(role: string | undefined, id: ModuleId) {
  switch (id) {
    case "ecritures":
    case "saisie-assistee":
      return true;
    case "utilisateurs":
      return canManageUsers(role);
    default:
      return true;
  }
}

function ensureModuleAllowed() {
  if (!user) return;
  if (!canOpenModule(user.role, moduleId)) {
    moduleId = "accueil";
    message = "Menu non autorisé pour votre rôle — retour à l’accueil.";
  }
}
let appVersion = "";
let updateBanner: { version: string; state: "available" | "downloading" | "downloaded" } | null =
  null;
let latestRemoteVersion: string | null = null;
let updateFeedUrl =
  "https://github.com/stickrdc-paulin/dinac-comptable-windows/releases/latest";

function esc(s: string) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function exerciceCourant(): { id?: string; code?: string; libelle?: string; cloture?: boolean; date_debut?: string; dateDebut?: string } | null {
  const list = (snap?.exercices || []) as { id?: string; code?: string; libelle?: string; cloture?: boolean; date_debut?: string; dateDebut?: string }[];
  return exerciceCourantDepuisListe(list);
}

function navHtml() {
  const role = user?.role;
  const accueilBtn = `<button type="button" class="nav-mod${
    moduleId === "accueil" ? " active" : ""
  }" data-mod="accueil">Accueil</button>`;
  const groups = NAV_GROUPES.map((g) => {
    const items = MODULES.filter(
      (m) => m.groupe === g.id && canOpenModule(role, m.id)
    );
    if (!items.length) return "";
    return `<div class="nav-group">
      <div class="nav-group-label">${esc(g.label)}</div>
      ${items
        .map(
          (m) =>
            `<button type="button" class="nav-mod${moduleId === m.id ? " active" : ""}" data-mod="${m.id}">${esc(m.label)}</button>`
        )
        .join("")}
    </div>`;
  }).join("");
  return accueilBtn + groups;
}

function money(n: number) {
  return Number(n || 0).toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function moneyDev(n: number, devise: string = "CDF") {
  return `${money(n)} ${devise}`;
}

function moneyCdfUsd(cdf: number, usd: number) {
  return `${moneyDev(usd, "USD")} · ${moneyDev(cdf, "CDF")}`;
}

function libelleDevisesCompte(c: { autorise_saisie?: boolean | null }) {
  if (c.autorise_saisie === false) return "Regroupement";
  return "CDF + USD";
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
  return `<div class="grid-2">
    <div><label>${client ? "Clients enregistrés" : "Fournisseurs enregistrés"}</label>
    <select name="tiersId" id="liste-tiers"><option value="">Aucun — tiers occasionnel</option>${opts}</select></div>
    <div><label>Nom occasionnel</label><input name="nomOccasionnel" id="nom-occasionnel" placeholder="Taxi, main-d’œuvre occasionnelle…"/></div>
    <p class="hint">La liste vient de l’auxiliaire tiers. Le nom occasionnel figure sur la pièce, sans fiche permanente obligatoire.</p>
  </div>`;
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

function montantPieceLignes(
  lignes: { debit?: number; credit?: number; devise?: string; compte_id?: string; compteId?: string }[] | undefined,
  comptes?: { id: string; devise?: string }[]
) {
  let debitCdf = 0;
  let creditCdf = 0;
  let debitUsd = 0;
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

async function refreshConnectivity() {
  const prev = online;
  try {
    const cfg = await window.dinac.getConfig();
    apiUrlCourante = String(cfg.apiUrl || "");
  } catch {
    /* garde l’URL déjà connue */
  }
  const st = await window.dinac.online();
  online = Boolean(st.online);
  nasOk = Boolean(st.nas?.ok);
  if (user && !prev && online) {
    message = "Connexion rétablie — synchronisation automatique…";
    render();
    await loadJournauxDroits(true);
    await doSync(true, false);
  }
  wasOnline = online;
}

async function refreshSnap() {
  snap = await window.dinac.snapshot();
  pending = snap.pending || 0;
  if (filtreAxeProjet || filtreAxeFonds || filtreAxeBailleur) {
    const res = await window.dinac.consultationAxes({
      projet: filtreAxeProjet,
      fonds: filtreAxeFonds,
      bailleur: filtreAxeBailleur,
    });
    balanceFiltree = res.balance || [];
    etatsFiltres = res.etats;
  } else {
    balanceFiltree = null;
    etatsFiltres = null;
  }
}

async function doSync(full = true, rerender = true) {
  if (syncBusy) return;
  syncBusy = true;
  try {
    error = "";
    if (rerender) message = "";
    const st = await window.dinac.online();
    online = Boolean(st.online);
    nasOk = Boolean(st.nas?.ok);
    if (!online) {
      message = "Hors ligne — tous les modules locaux restent utilisables.";
      await refreshSnap();
      if (rerender) render();
      return;
    }
    if (full) {
      const pushed = await window.dinac.push();
      if (!pushed.ok) {
        error = pushed.erreur || "Échec push";
        if (rerender) render();
        return;
      }
      if (pushed.conflicts?.length) {
        message = `${pushed.conflicts.length} conflit(s).`;
      }
    }
    const pulled = await window.dinac.pull();
    if (!pulled.ok) {
      error = pulled.erreur || "Échec pull (API T2 entity=all requise sur le serveur)";
      if (rerender) render();
      return;
    }
    // Caches métier web (taux / budget) — best effort, silencieux (pas d’erreur UI).
    try {
      const prevErr = error;
      await refreshTauxFromApi();
      await refreshBudgetFromApi();
      error = prevErr;
    } catch {
      /* ignore */
    }
    await refreshSnap();
    if (!message) {
      message = `Sync OK — ${snap?.comptes?.length || 0} comptes · ${snap?.ecritures?.length || 0} écritures · file ${pending}`;
    }
    wasOnline = true;
    if (rerender) render();
  } finally {
    syncBusy = false;
  }
}

function startSyncLoop(sec: number) {
  if (syncTimer) window.clearInterval(syncTimer);
  syncTimer = window.setInterval(() => {
    if (!user) return;
    void (async () => {
      const prev = online;
      await refreshConnectivity();
      if (online && prev) await doSync(true);
    })();
  }, Math.max(8, sec || 20) * 1000);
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
    ? `<span class="choix-livre-boutons">
        <button type="button" class="secondary choix-livre-btn ${livre === "exercice" ? "actif" : ""}" data-livre="exercice" ${livre === "exercice" ? "disabled" : ""}>S’exercer en démo</button>
        <button type="button" class="secondary choix-livre-btn ${livre === "reel" ? "actif" : ""}" data-livre="reel" ${livre === "reel" ? "disabled" : ""}>Écritures réelles</button>
      </span>`
    : `<span class="muted choix-livre-note">Compte démo · exercice seulement</span>`;
  return `<span class="choix-livre">
    <span class="livre-chip ${livre === "reel" ? "livre-chip-reel" : "livre-chip-exercice"}">${libelle}</span>
    ${boutons}
  </span>`;
}

async function choisirLivre(suivant: "exercice" | "reel") {
  if (!peutChoisirLivre() || suivant === livreCourant() || !window.dinac.changerLivre) return;
  if (!online) {
    error = "Internet requis pour changer de livre.";
    render();
    return;
  }
  const pushed = await window.dinac.push();
  if (!pushed.ok) {
    error = pushed.erreur || "La file locale n’a pas pu être envoyée.";
    render();
    return;
  }
  await refreshSnap();
  if (pending) {
    error = "La file locale doit être vide avant de changer de livre.";
    render();
    return;
  }
  const res = await window.dinac.changerLivre(suivant);
  if (!res.ok || !res.utilisateur) {
    error = res.erreur || "Le livre n’a pas pu être changé.";
    render();
    return;
  }
  user = res.utilisateur;
  await window.dinac.pull();
  await refreshSnap();
  message = suivant === "reel" ? "Livre réel" : "Livre d’exercice";
  error = "";
  render();
}

function chips() {
  return `<div class="status-row">
    <span class="chip conn ${online ? "ok" : "warn"}"><span class="dot"></span>${esc(libelleConnexion())}</span>
    <span class="chip ${nasOk ? "ok" : "bad"}"><span class="dot"></span>NAS ${nasOk ? "OK" : "KO"}</span>
    <span class="chip"><span class="dot"></span>File ${pending}</span>
    ${user ? `<span class="chip">Session · ${esc(user.nomComplet)}</span>` : ""}
  </div>`;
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
    <p>Validation <strong>uniquement en ligne</strong>. Ensuite : tous les modules en session locale offline.</p>
    ${error ? `<div class="err">${esc(error)}</div>` : ""}
    ${message && !user ? `<div class="okmsg">${esc(message)}</div>` : ""}
    <button type="button" class="btn-google" id="btn-gmail">Continuer avec Google</button>
    <p class="hint">Nouveau Gmail : en attente jusqu’à validation Ordonnateur (qui attribue le rôle). Max 2 sessions (catégories différentes).</p>
    <p class="hint" style="text-align:center;margin:.5rem 0">— ou identifiant —</p>
    <label>Identifiant</label><input id="login" required />
    <label>Mot de passe</label><input id="password" type="password" required />
    <button type="submit" id="btn-login">Connexion (Internet requis)</button>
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
    <div class="config-box">
      <label>URL API</label><input id="apiUrl" />
      <label>NAS</label><input id="nasPath" placeholder="\\\\serveur\\DINAC" />
    </div>
  </form></div>`;
  void window.dinac.getConfig().then((c) => {
    (document.getElementById("apiUrl") as HTMLInputElement).value = c.apiUrl;
    (document.getElementById("nasPath") as HTMLInputElement).value = c.nasPath || "";
  });
  document.getElementById("btn-gmail")?.addEventListener("click", async () => {
    error = "";
    message = "Ouverture de Google dans le navigateur…";
    renderLogin();
    const st = await window.dinac.online();
    if (!st.online) {
      error = "Internet requis pour Gmail.";
      message = "";
      renderLogin();
      return;
    }
    await window.dinac.setConfig({
      apiUrl: (document.getElementById("apiUrl") as HTMLInputElement).value,
      nasPath: (document.getElementById("nasPath") as HTMLInputElement).value,
    });
    const res = await window.dinac.loginGoogle?.();
    if (res && !res.ok) {
      error = res.erreur || "Impossible d’ouvrir Google.";
      message = "";
      renderLogin();
    }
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
    if (actionBusy) return;
    actionBusy = true;
    const btn = document.getElementById("btn-login") as HTMLButtonElement | null;
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Connexion…";
    }
    error = "";
    try {
      await window.dinac.setConfig({
        apiUrl: (document.getElementById("apiUrl") as HTMLInputElement).value,
        nasPath: (document.getElementById("nasPath") as HTMLInputElement).value,
      });
      const st = await window.dinac.online();
      if (!st.online) {
        error = "Internet requis pour valider le compte.";
        renderLogin();
        return;
      }
      const res = await window.dinac.login(
        (document.getElementById("login") as HTMLInputElement).value,
        (document.getElementById("password") as HTMLInputElement).value
      );
      if (!res.ok || !res.utilisateur) {
        error = res.erreur || "Connexion refusée";
        renderLogin();
        return;
      }
      user = res.utilisateur;
      chargerDroitsLocaux();
      await refreshConnectivity();
      await loadJournauxDroits(true);
      await doSync(true);
      startSyncLoop((await window.dinac.getConfig()).syncIntervalSec);
      render();
    } finally {
      actionBusy = false;
    }
  });
}

function htmlFiltresAxes(s: NonNullable<typeof snap>, prefix: string) {
  const axes = ((s as { axes?: { id: string; code: string; libelle: string; type_axe: string }[] }).axes || []);
  const opts = (type: string, selected: string, tous: string) =>
    `<option value="">${tous}</option>` +
    axes
      .filter((a) => a.type_axe === type)
      .map(
        (a) =>
          `<option value="${esc(a.id)}"${a.id === selected ? " selected" : ""}>${esc(a.code)} — ${esc(a.libelle)}</option>`
      )
      .join("");
  return `<div class="actions no-print">
        <label>Projet <select id="${prefix}-projet">${opts("projet", filtreAxeProjet, "Tous les projets")}</select></label>
        <label>Fonds <select id="${prefix}-fonds">${opts("fonds", filtreAxeFonds, "Tous les fonds")}</select></label>
        <label>Bailleur <select id="${prefix}-bailleur">${opts("bailleur", filtreAxeBailleur, "Tous les bailleurs")}</select></label>
      </div>`;
}

function lireFiltresAxes(prefix: string) {
  filtreAxeProjet = (document.getElementById(`${prefix}-projet`) as HTMLSelectElement | null)?.value || "";
  filtreAxeFonds = (document.getElementById(`${prefix}-fonds`) as HTMLSelectElement | null)?.value || "";
  filtreAxeBailleur = (document.getElementById(`${prefix}-bailleur`) as HTMLSelectElement | null)?.value || "";
  return {
    projet: filtreAxeProjet,
    fonds: filtreAxeFonds,
    bailleur: filtreAxeBailleur,
  };
}

function moduleBody(): string {
  const s = snap;
  if (!s) return `<p class="hint">Chargez les données (sync online une fois).</p>`;

  if (moduleId === "accueil") {
    const tiles = MODULES.filter(
      (m) => m.id !== "accueil" && canOpenModule(user?.role, m.id)
    )
      .map(
        (m) =>
          `<button type="button" class="func-card nav-mod" data-mod="${m.id}"><strong>${esc(m.label)}</strong><span class="func-card-action">Ouvrir</span></button>`
      )
      .join("");
    const profil = (s as { profil?: { regime?: string; type_entite?: string; libelle?: string } }).profil;
    const et = (s.etats || {}) as {
      bilan?: {
        equilibre?: boolean;
        actif?: { total?: number; totalCdf?: number; totalUsd?: number };
        passif?: { total?: number; totalCdf?: number; totalUsd?: number };
        resultat?: number;
        resultatCdf?: number;
        resultatUsd?: number;
      };
      charges?: number;
      produits?: number;
      resultat?: number;
      resultatCdf?: number;
      resultatUsd?: number;
    };
    const b = et.bilan;
    const ex = exerciceCourant();
    const pjOk = (s.ecritures || []).filter(
      (e: {
        piece?: string;
        piece_jointe_nom?: string;
        motif_absence_piece?: string;
        piece_justifiee_absence?: boolean;
      }) =>
        e.piece ||
        e.piece_jointe_nom ||
        e.motif_absence_piece ||
        e.piece_justifiee_absence
    ).length;
    return `<h2>Accueil · tableau de bord SYCEBNL</h2>
      <p class="page-sub">Référentiel <strong>OHADA SYCEBNL</strong>${profil?.regime ? ` · régime ${esc(profil.regime.toUpperCase())}` : ""}${profil?.type_entite ? ` · ${esc(profil.type_entite.replace(/_/g, " "))}` : ""} · ${esc(profil?.libelle || "DINAC")}.</p>
      <div class="dash-kpis">
        <div class="dash-kpi"><span>Exercice</span><strong>${esc(ex?.libelle || ex?.code || "—")}</strong></div>
        <div class="dash-kpi"><span>Bilan</span><strong class="${b?.equilibre ? "ok-text" : "err"}">${b?.equilibre ? "Équilibré" : "Écart"}</strong><small>Actif ${moneyCdfUsd(b?.actif?.totalCdf || 0, b?.actif?.totalUsd || 0)} · Passif ${moneyCdfUsd(b?.passif?.totalCdf || 0, b?.passif?.totalUsd || 0)}</small></div>
        <div class="dash-kpi"><span>Résultat (CDR)</span><strong>${moneyCdfUsd(et.resultatCdf || b?.resultatCdf || 0, et.resultatUsd || b?.resultatUsd || 0)}</strong><small>CDF et USD séparés</small></div>
        <div class="dash-kpi"><span>Pièces</span><strong>${pjOk}/${s.ecritures?.length || 0}</strong><small>écritures avec pièce / motif</small></div>
        <div class="dash-kpi"><span>Sync</span><strong>${pending}</strong><small>${esc(libelleConnexion())} · NAS ${nasOk ? "OK" : "KO"}</small></div>
      </div>
      <p class="page-sub">Cycle pro : saisie → journaux → grand livre → balance → états (bilan / CDR / emplois–ressources).</p>
      <div class="func-grid">${tiles}</div>
      <table style="margin-top:1.1rem"><tbody>
        <tr><td>Comptes plan</td><td class="num">${s.comptes?.length || 0}</td></tr>
        <tr><td>Écritures</td><td class="num">${s.ecritures?.length || 0}</td></tr>
        <tr><td>Tiers</td><td class="num">${s.tiers?.length || 0}</td></tr>
        <tr><td>Journaux</td><td class="num">${(s.journaux || []).length}</td></tr>
      </tbody></table>`;
  }

  if (moduleId === "a-propos") {
    const profil = (s as { profil?: { referentiel?: string; regime?: string; type_entite?: string; code_projet?: string } }).profil;
    const hasUpd =
      !!latestRemoteVersion &&
      latestRemoteVersion !== appVersion &&
      String(latestRemoteVersion).localeCompare(String(appVersion || "0"), undefined, {
        numeric: true,
      }) > 0;
    return `<h2>À propos</h2>
      <table><tbody>
        <tr><td>Application</td><td>DINAC Comptable Windows</td></tr>
        <tr><td>Version installée</td><td><strong>v${esc(appVersion || "—")}</strong></td></tr>
        <tr><td>Dernière sur GitHub</td><td><strong>${latestRemoteVersion ? `v${esc(latestRemoteVersion)}` : "— (vérifier)"}</strong>${hasUpd ? " · <span style=\"color:#0a7\">mise à jour dispo</span>" : latestRemoteVersion ? " · à jour" : ""}</td></tr>
        <tr><td>Canal MAJ</td><td>GitHub Releases · electron-updater · <code>latest.yml</code></td></tr>
        <tr><td>Référentiel</td><td><strong>SYCEBNL</strong>${profil?.regime ? ` · ${esc(profil.regime.toUpperCase())}` : ""}</td></tr>
        <tr><td>Profil</td><td>${esc(profil?.type_entite?.replace(/_/g, " ") || "projet de développement")}${profil?.code_projet ? ` · ${esc(profil.code_projet)}` : ""}</td></tr>
        <tr><td>Éditeur</td><td>STICK RDC SARLU</td></tr>
        <tr><td>Connexion</td><td>${online ? "Connecté · sync auto" : "Hors ligne · cache local"}</td></tr>
        <tr><td>NAS</td><td>${nasOk ? "OK" : "KO"}</td></tr>
        <tr><td>File sync</td><td class="num">${pending}</td></tr>
      </tbody></table>
      <p class="hint">Canal régulier : <a href="${esc(updateFeedUrl)}" target="_blank" rel="noreferrer">releases/latest</a> (Setup + latest.yml). Les fichiers MAJ locaux sont nettoyés après install.</p>
      <div class="actions">
        <button type="button" id="btn-check-upd">Vérifier les mises à jour</button>
        ${hasUpd ? `<button type="button" id="btn-upd-install">Installer v${esc(latestRemoteVersion || "")}</button>` : ""}
        <button type="button" class="secondary" id="btn-clean-upd">Nettoyer fichiers MAJ</button>
      </div>`;
  }

  if (moduleId === "parametres-rh") {
    const projets = ((s as { axes?: AxeProjetApp[] }).axes || []).filter((a) => a.type_axe === "projet");
    return `${htmlPersonnel({
      canWrite: canWriteRh(user?.role),
      online,
      fiches: personnelCache,
      projets,
      titre: "Paramètres RH",
    })}
      <p class="hint">${online ? "Connecté — chargez le SMIG depuis l’API." : "Hors ligne — SMIG / barème se synchronisent à la reconnexion."}</p>
      <div id="rh-smig-box" class="panel" style="margin:.5rem 0"><p class="hint">SMIG : —</p></div>
      <div class="actions" style="margin-top:.75rem">
        <button type="button" id="btn-rh-smig" ${online ? "" : "disabled"}>Charger SMIG / barème</button>
        <button type="button" class="secondary nav-mod" data-mod="rh">RH — paiements des salaires</button>
      </div>`;
  }

  if (moduleId === "parametres-change") {
    const t = (s as { taux?: { date?: string; tauxAchatUsd?: number | null; tauxVenteUsd?: number | null; historique?: unknown[] } }).taux || {};
    const hist = (t.historique || []) as {
      date_taux: string;
      devise_source: string;
      devise_cible: string;
      taux: string;
    }[];
    const canWrite = canWriteTaux(user?.role);
    const today = new Date().toISOString().slice(0, 10);
    return `<h2>Taux de change</h2>
      <p class="page-sub">Deux taux admin distincts en FC pour 1 USD : <strong>achat USD</strong> et <strong>vente USD</strong> (non éditables à la saisie d’écritures).</p>
      <table><tbody>
        <tr><td>Date d’effet (cache)</td><td>${esc(t.date || "—")}</td></tr>
        <tr><td>Achat USD</td><td><strong>${t.tauxAchatUsd != null ? money(Number(t.tauxAchatUsd)) : "—"}</strong> FC / 1 USD</td></tr>
        <tr><td>Vente USD</td><td><strong>${t.tauxVenteUsd != null ? money(Number(t.tauxVenteUsd)) : "—"}</strong> FC / 1 USD</td></tr>
      </tbody></table>
      ${
        canWrite && online
          ? `<form id="f-taux" class="grid-2" style="margin-top:.75rem">
        <div><label>Date d’effet</label><input name="dateTaux" type="date" required value="${esc(t.date || today)}"/></div>
        <div><label>Achat USD (FC / 1 USD)</label><input name="tauxAchatUsd" type="number" step="0.01" min="1" required value="${t.tauxAchatUsd != null ? esc(String(t.tauxAchatUsd)) : ""}" placeholder="ex. 2300"/></div>
        <div><label>Vente USD (FC / 1 USD)</label><input name="tauxVenteUsd" type="number" step="0.01" min="1" required value="${t.tauxVenteUsd != null ? esc(String(t.tauxVenteUsd)) : ""}" placeholder="ex. 2280"/></div>
        <div style="display:flex;align-items:flex-end"><button type="submit" id="btn-save-taux">Valider les taux</button></div>
      </form>`
          : `<p class="hint">${canWrite ? "Connectez-vous pour valider de nouveaux taux." : "Seul l’ordonnateur peut fixer et valider les taux."}</p>`
      }
      <div class="actions" style="margin-top:.5rem">
        <button type="button" id="btn-load-taux" ${online ? "" : "disabled"}>Actualiser depuis le serveur</button>
      </div>
      <h3 style="margin-top:1rem">Historique</h3>
      <table><thead><tr><th>Date</th><th>Paire</th><th class="num">Taux</th></tr></thead>
      <tbody>${hist
        .slice(0, 20)
        .map(
          (h) =>
            `<tr><td>${esc(h.date_taux)}</td><td>${esc(h.devise_source)}→${esc(h.devise_cible)}</td><td class="num">${esc(String(h.taux))}</td></tr>`
        )
        .join("") || `<tr><td colspan="3">Aucun historique en cache — actualisez en ligne.</td></tr>`}</tbody></table>`;
  }

  if (moduleId === "parametres-projets") {
    const axes = ((s as { axes?: AxeProjetApp[] }).axes || []).filter(
      (a) => a.type_axe === "projet"
    );
    const bailleurs = ((s as { axes?: AxeProjetApp[] }).axes || []).filter(
      (a) => a.type_axe === "bailleur" && a.actif !== false
    );
    const liens = liensConnus((s as { projet_bailleurs?: unknown }).projet_bailleurs) || [];
    const edition = axes.find((a) => a.id === projetEditionId) || null;
    const bailleurIds = edition
      ? liens.filter((l) => l.axe_projet_id === edition.id).map((l) => l.axe_bailleur_id)
      : [];
    const exId = exerciceCourant()?.id || (s.exercices || [])[0]?.id || null;
    const soldes = getSoldesFondsParProjetsLocal(s.ecritures || [], s.comptes || [], exId);
    const dateCloture =
      clotureProjetDate ||
      edition?.date_fin ||
      axes.find((a) => a.id === clotureProjetId)?.date_fin ||
      axes[0]?.date_fin ||
      "";
    return `<h2>Projets</h2>
      <p class="page-sub">Cycle du projet : quatre dates, préparation, fonds reçus, utilisés et disponibles, engagement avant fonds et clôture de projet. USD puis CDF, montants 0,00 avec la devise. Disponible ≥ 0 à la saisie.</p>
      ${htmlNouveauProjet({
        canWrite: canWriteAxes(user?.role),
        online,
        edit: edition,
        bailleurs,
        bailleurIds,
      })}
      <table style="margin-top:.75rem"><thead><tr><th>Code</th><th>Libellé</th><th>Ouverture</th><th>Préparation</th><th>Exécution</th><th>Fin</th><th>Bailleurs</th><th class="num">Reçus USD</th><th class="num">Reçus CDF</th><th class="num">Utilisés USD</th><th class="num">Utilisés CDF</th><th class="num">Disponibles USD</th><th class="num">Disponibles CDF</th><th>Actif</th><th></th></tr></thead>
      <tbody>${axes
        .map((a) => {
          const n = soldesNatifOf(soldes[a.id]);
          return `<tr><td>${esc(a.code)}</td><td>${esc(a.libelle)}</td><td>${esc(dateAffichee(a.date_ouverture))}</td><td>${esc(dateAffichee(a.date_debut_preparation))}</td><td>${esc(dateAffichee(a.date_debut_execution))}</td><td>${esc(dateAffichee(a.date_fin))}</td><td>${esc(codesBailleursProjet((s as { axes?: { id: string; code: string; libelle: string; type_axe: string }[] }).axes || [], liens, a.id))}</td><td class="num">${moneyDevApp(n.recusUsd, "USD")}</td><td class="num">${moneyDevApp(n.recusCdf, "CDF")}</td><td class="num">${moneyDevApp(n.utilisesUsd, "USD")}</td><td class="num">${moneyDevApp(n.utilisesCdf, "CDF")}</td><td class="num">${moneyDevApp(n.disponibleUsd, "USD")}</td><td class="num">${moneyDevApp(n.disponibleCdf, "CDF")}</td><td>${a.actif === false ? "non" : "oui"}</td><td>${
            canWriteAxes(user?.role)
              ? `<button type="button" class="secondary btn-projet-edit" data-id="${esc(a.id)}">Modifier</button>`
              : ""
          }</td></tr>`;
        })
        .join("") || `<tr><td colspan="15">Aucun projet en cache — synchronisez.</td></tr>`}</tbody></table>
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
    const axes = ((s as { axes?: { id: string; code: string; libelle: string; type_axe: string; actif?: boolean }[] }).axes || []);
    const bailleurs = axes.filter((a) => a.type_axe === "bailleur");
    const liens = liensConnus((s as { projet_bailleurs?: unknown }).projet_bailleurs);
    const canWrite = canWriteAxes(user?.role);
    return `<h2>Bailleurs</h2>
      <p class="page-sub">Créez, modifiez et listez les bailleurs. DINAC est un bailleur parmi les autres, même s’il est l’exécutant. Les fonds propres passent par BAIL-DINAC. Un bailleur peut être rattaché à un ou plusieurs projets.</p>
      <table><thead><tr><th>Code</th><th>Libellé</th><th>Projets</th><th>Actif</th><th></th></tr></thead>
      <tbody>${bailleurs
        .map((b) => {
          const projets = !liens
            ? "—"
            : axes
                .filter((p) => p.type_axe === "projet" && liens.some((l) => l.axe_bailleur_id === b.id && l.axe_projet_id === p.id))
                .map((p) => p.code)
                .join(", ") || "aucun";
          return `<tr><td>${esc(b.code)}</td><td>${esc(b.libelle)}</td><td>${esc(projets)}</td><td>${b.actif === false ? "non" : "oui"}</td><td>${
            canWrite
              ? `<button type="button" class="secondary btn-edit-bailleur" data-id="${esc(b.id)}" data-code="${esc(b.code)}" data-libelle="${esc(b.libelle)}" data-actif="${b.actif === false ? "0" : "1"}">Modifier</button>`
              : ""
          }</td></tr>`;
        })
        .join("") || `<tr><td colspan="5">Aucun bailleur en cache — synchronisez.</td></tr>`}</tbody></table>
      ${
        canWrite
          ? `<form id="f-bailleur" class="grid-2" style="margin-top:.75rem">
        <input type="hidden" name="id" id="bailleur-id" value=""/>
        <div><label>Code</label><input name="code" id="bailleur-code" required maxlength="40" placeholder="BAIL-EXEMPLE"/></div>
        <div><label>Libellé</label><input name="libelle" id="bailleur-libelle" required maxlength="200"/></div>
        <div><label><input type="checkbox" name="actif" id="bailleur-actif" checked/> Actif</label></div>
        <div style="display:flex;align-items:flex-end"><button type="submit" ${online ? "" : "disabled"}>Enregistrer le bailleur</button></div>
      </form>
      <p class="hint">BAIL-UNESCO et BAIL-DINAC gardent leur code. Le rattachement aux projets se fait dans Paramètres → Projets. L’enregistrement demande la connexion.</p>`
          : `<p class="hint">La création des bailleurs est réservée à l’ordonnateur et au validateur.</p>`
      }`;
  }

  if (moduleId === "parametres-budget") {
    const b = (s as { budget?: { exercice?: { code?: string; libelle?: string }; lignes?: { id: string; code: string; libelle: string; compte_prefixe?: string; comptePrefixe?: string; montant_previsionnel?: number; montantPrevisionnel?: number; montant_previsionnel_usd?: number; montantPrevisionnelUsd?: number; type_ligne?: string | null; typeLigne?: string | null; phase_projet?: string | null; phaseProjet?: string | null; axe_projet_id?: string | null; axe_code?: string | null; actif?: boolean }[]; parts?: PartBailleurApp[] } }).budget || {};
    const lignes = b.lignes || [];
    const canWrite = canWriteBudget(user?.role);
    const axesBudget = ((s as { axes?: { id: string; code: string; libelle: string; type_axe: string }[] }).axes || []).filter(
      (a) => a.type_axe === "projet" || a.type_axe === "fonds" || a.type_axe === "bailleur"
    );
    return `<h2>Budget prévisionnel</h2>
      <p class="page-sub">Chaque projet peut avoir son propre budget. Le libellé, le projet, le type Ressource ou Dépense et les montants suffisent. Le compte OHADA est posé automatiquement. Les anciennes lignes restent lisibles par leur libellé. Exercice : <strong>${esc(b.exercice?.libelle || b.exercice?.code || "—")}</strong></p>
      ${(() => {
        const n = lignes.filter((l) => !typeLigneEnregistre(l)).length;
        return n > 0
          ? `<p class="hint" style="color:#8b2e2e">${n} ligne${n > 1 ? "s" : ""} sans type. Le libellé reste lisible, avec « Type à préciser ». Aucun code de compte n’est demandé.</p>`
          : "";
      })()}
      <div class="actions">
        <button type="button" id="btn-load-budget" ${online ? "" : "disabled"}>Charger / synchroniser le budget</button>
        <button type="button" class="secondary nav-mod" data-mod="etats">Voir exécution budgétaire</button>
      </div>
      <table style="margin-top:.75rem"><thead><tr><th>Code</th><th>Libellé</th><th>Type</th><th>Phase</th><th>Projet</th><th>Préfixe</th><th class="num">Prévisionnel USD</th><th class="num">Prévisionnel CDF</th><th class="num">Engagement USD</th><th class="num">Engagement CDF</th>${canWrite && online ? `<th></th>` : ""}</tr></thead>
      <tbody>${lignes
        .map((l) => {
          const prev = Number(l.montant_previsionnel ?? l.montantPrevisionnel ?? 0);
          const prevUsd = Number(l.montant_previsionnel_usd ?? l.montantPrevisionnelUsd ?? 0);
          const engUsd = Number((l as { montant_engagement_usd?: number; montantEngagementUsd?: number }).montant_engagement_usd ?? (l as { montantEngagementUsd?: number }).montantEngagementUsd ?? 0);
          const engCdf = Number((l as { montant_engagement?: number; montantEngagement?: number }).montant_engagement ?? (l as { montantEngagement?: number }).montantEngagement ?? 0);
          const pref = l.compte_prefixe || l.comptePrefixe || "";
          const type = typeLigneEnregistre(l);
          const typeLib = libelleTypeLigne(type);
          const phase = l.phase_projet || l.phaseProjet || "";
          return `<tr data-budget-id="${esc(l.id)}"><td>${esc(l.code)}</td><td>${esc(l.libelle)}</td><td${type ? "" : ` style="color:#8b2e2e"`}>${esc(typeLib)}</td><td>${esc(type === "depense" ? libellePhaseApp(phase) || "à préciser" : "")}</td><td>${esc(l.axe_code || "—")}</td><td class="num">${esc(pref)}</td><td class="num">${moneyDev(prevUsd, "USD")}</td><td class="num">${moneyDev(prev, "CDF")}</td><td class="num">${moneyDev(engUsd, "USD")}</td><td class="num">${moneyDev(engCdf, "CDF")}</td>${
            canWrite && online
              ? `<td><button type="button" class="secondary btn-budget-edit" data-id="${esc(l.id)}" data-code="${esc(l.code)}" data-libelle="${esc(l.libelle)}" data-prefixe="${esc(pref)}" data-type="${esc(type || "")}" data-phase="${esc(phase)}" data-montant-usd="${prevUsd}" data-montant="${prev}" data-axe="${esc(l.axe_projet_id || "")}">Modifier</button></td>`
              : ""
          }</tr>`;
        })
        .join("") || `<tr><td colspan="11">Aucune ligne — chargez le budget en ligne (seed serveur).</td></tr>`}</tbody></table>
      ${
        canWrite && online
          ? `<form id="f-budget" class="grid-2" style="margin-top:.75rem">
        <input type="hidden" name="id" id="budget-id" value=""/>
        <div><label>Libellé</label><input name="libelle" id="budget-libelle" required placeholder="Achats"/></div>
        <div><label>Projet ou financement</label><select name="axeFinancementId" id="budget-axe" required><option value="">—</option>${axesBudget
          .map((a) => `<option value="${esc(a.id)}" data-type="${esc(a.type_axe)}">${esc(a.code)} — ${esc(a.libelle)}</option>`)
          .join("")}</select></div>
        <div><label>Type</label><select name="typeLigne" id="budget-type" required><option value="">— Choisir —</option><option value="ressource">Ressource</option><option value="depense">Dépense</option></select></div>
        <div><label>Phase</label><select name="phaseProjet" id="budget-phase"><option value="">—</option><option value="preparation">Préparation</option><option value="execution">Exécution</option></select></div>
        <div><label>Montant prévisionnel (USD)</label><input name="montantPrevisionnelUsd" id="budget-montant-usd" type="number" step="0.01" min="0" required value="0"/></div>
        <div><label>Montant prévisionnel (CDF)</label><input name="montantPrevisionnel" id="budget-montant" type="number" step="0.01" min="0" required value="0"/></div>
        <div><label>Engagement (USD)</label><input name="montantEngagementUsd" id="budget-engagement-usd" type="number" step="0.01" min="0" value="0"/></div>
        <div><label>Engagement (CDF)</label><input name="montantEngagement" id="budget-engagement" type="number" step="0.01" min="0" value="0"/></div>
        <div style="display:flex;align-items:flex-end"><button type="submit">Enregistrer la ligne</button></div>
      </form>`
          : `<p class="hint">${online ? "Consultation seule pour ce rôle." : "Hors ligne — budget en cache local."}</p>`
      }
      ${htmlPartDesBailleurs({
        canWrite,
        online,
        projets: axesBudget.filter((a) => a.type_axe === "projet"),
        bailleurs: axesBudget.filter((a) => a.type_axe === "bailleur"),
        liens: liensConnus((s as { projet_bailleurs?: unknown }).projet_bailleurs) || [],
        lignes,
        parts: Array.isArray(b.parts) ? b.parts : [],
        projetId: complementProjetId,
        saisie: complementSaisie,
        message: complementMsg,
        erreur: complementErr,
      })}`;
  }

  if (moduleId === "rh") {
    const cachedAgents = ((s as { rhAgents?: { id: string; code: string; nom: string; salaire_base_mois?: number; jours_ouvrables_defaut?: number }[] }).rhAgents || []) as {
      id: string;
      code: string;
      nom: string;
      salaire_base_mois?: number | string;
      jours_ouvrables_defaut?: number;
    }[];
    const tiersAgents = (s.tiers || []).filter((t: { type_tiers: string }) =>
      ["agent", "prestataire"].includes(t.type_tiers)
    );
    const agents = cachedAgents.length
      ? cachedAgents
      : tiersAgents.map((t: { id: string; code: string; nom: string }) => ({
          id: t.id,
          code: t.code,
          nom: t.nom,
        }));
    const periodeDef = new Date().toISOString().slice(0, 7);
    const canWrite = canWriteRh(user?.role);
    const projetsRh = ((s as { axes?: AxeProjetApp[] }).axes || []).filter((a) => a.type_axe === "projet");
    const fichesRh = personnelCache.length ? personnelCache : (agents as PersonnelApp[]);
    return `${htmlPersonnel({
      canWrite: canWriteRh(user?.role),
      online,
      fiches: fichesRh,
      projets: projetsRh,
      titre: "RH — paiements des salaires",
    })}
      <p class="page-sub">Paiement du mois en masse → ordre aux finances (statut validé). Contrôle des fonds trésorerie salaires côté serveur.</p>
      <div class="actions">
        <button type="button" id="btn-rh-agents" ${online ? "" : "disabled"}>Charger le personnel</button>
        <button type="button" class="secondary nav-mod" data-mod="parametres-rh">Paramètres RH</button>
      </div>
      ${
        canWrite
          ? `<form id="f-rh-masse" style="margin-top:.75rem">
        <div class="grid-2">
          <div><label>Période (AAAA-MM)</label><input name="periode" id="rh-periode" required pattern="\\d{4}-\\d{2}" value="${periodeDef}"/></div>
          <div style="display:flex;align-items:flex-end"><button type="submit" id="btn-rh-masse" ${online ? "" : "disabled"}>Envoyer ordre aux finances</button></div>
        </div>
        <p class="hint" id="rh-fonds-hint">${online ? "Les fonds sont vérifiés par le serveur à l’envoi." : "Hors ligne — consultation locale uniquement."}</p>
        <table style="margin-top:.5rem"><thead><tr><th></th><th>Code</th><th>Nom</th><th class="num">Base mois</th><th class="num">Jours</th></tr></thead>
        <tbody>${agents
          .map((a) => {
            const jours = a.jours_ouvrables_defaut != null ? a.jours_ouvrables_defaut : 26;
            const base = a.salaire_base_mois != null ? money(Number(a.salaire_base_mois)) : "—";
            return `<tr>
              <td><input type="checkbox" class="rh-agent-cb" name="agentId" value="${esc(a.id)}" checked/></td>
              <td>${esc(a.code)}</td><td>${esc(a.nom)}</td>
              <td class="num">${base}</td>
              <td class="num"><input type="number" class="rh-jours" data-agent="${esc(a.id)}" min="0" step="0.5" value="${jours}" style="width:4.5rem"/></td>
            </tr>`;
          })
          .join("") || `<tr><td colspan="5">Aucun personnel — chargez le personnel ou ajoutez une fiche.</td></tr>`}</tbody></table>
      </form>`
          : `<p class="hint" style="margin-top:.75rem">Lecture seule — votre rôle ne permet pas de préparer les paiements RH.</p>
        <table style="margin-top:.5rem"><thead><tr><th>Code</th><th>Nom</th><th class="num">Base mois</th></tr></thead>
        <tbody>${agents
          .map((a) => {
            const base = a.salaire_base_mois != null ? money(Number(a.salaire_base_mois)) : "—";
            return `<tr><td>${esc(a.code)}</td><td>${esc(a.nom)}</td><td class="num">${base}</td></tr>`;
          })
          .join("") || `<tr><td colspan="3">Aucun agent en cache.</td></tr>`}</tbody></table>`
      }`;
  }

  if (moduleId === "plan") {
    const profil = (s as { profil?: { referentiel?: string; regime?: string } }).profil;
    const canWrite = canWriteComptes(user?.role);
    return `<h2>Plan SYCEBNL</h2>
      <p class="page-sub">Le plan officiel <strong>OHADA SYCEBNL</strong>${profil?.regime ? ` · régime ${esc(profil.regime.toUpperCase())}` : ""} liste chaque compte par son nom. Un compte nouveau prolonge un compte de cette liste. Pour retrouver un compte, taper son nom ou son numéro. Le libellé officiel et le numéro restent affichés.</p>
      ${
        canWrite
          ? `<form id="f-compte" class="grid-2">
        <div><label>N°</label><input name="numero" id="compte-numero" required placeholder="401000" autocomplete="off"/></div>
        <div><label>Libellé</label><input name="libelle" required/></div>
        <div><label>Classe</label><input name="classe" type="number" min="1" max="9" value="4"/></div>
        <div><label>Type</label><select name="type_compte"><option value="passif">passif</option><option value="actif">actif</option><option value="charge">charge</option><option value="produit">produit</option><option value="hors_bilan">hors_bilan</option></select></div>
        <div><label>Sens</label><select name="sens_solde"><option value="crediteur">créditeur</option><option value="debiteur">débiteur</option></select></div>
        <div><label>Devise</label><select name="devise"><option value="USD">USD</option><option value="CDF">CDF</option></select></div>
        <div style="display:flex;align-items:flex-end"><button type="submit" id="btn-add-compte">Ajouter</button></div>
      </form>
      <p id="compte-dup-hint" class="err" hidden></p>
      <p id="compte-ok-hint" class="okmsg" hidden></p>
      <p class="hint">Sans mouvement → suppression ; avec mouvement → désactivation (archivage). Trésorerie : créer un compte CDF et un compte USD si besoin.</p>`
          : `<p class="hint">Lecture seule — votre rôle ne permet pas de modifier le plan comptable.</p>`
      }
      <div class="actions">
        <label>Liste
          <select id="filtre-liste-plan">
            <option value="tous"${filtreListePlan === "tous" ? " selected" : ""}>Tous les comptes</option>
            <option value="actifs"${filtreListePlan === "actifs" ? " selected" : ""}>Comptes actifs</option>
            <option value="sommeil"${filtreListePlan === "sommeil" ? " selected" : ""}>Comptes mis en sommeil</option>
          </select>
        </label>
        <label>Atteindre un compte
          <input id="atteindre-compte" placeholder="Nom ou numéro, ex. Banques locales" autocomplete="off"/>
        </label>
        <button type="button" class="secondary" id="btn-atteindre-compte">Atteindre</button>
      </div>
      ${(() => {
        const fiche = (s.comptes || []).find((c: { id: string }) => c.id === ficheCompteId) as
          | { id: string; numero: string; libelle: string; classe: number; type_compte: string; autorise_saisie?: boolean; actif?: boolean }
          | undefined;
        if (!fiche) return "";
        const soldesFiche = soldesCompteLocal(
          (s.ecritures || []) as { lignes?: { compte_id?: string; compteId?: string; debit?: number; credit?: number; devise?: string }[] }[],
          (s.comptes || []) as { id: string; devise?: string; sens_solde?: string }[],
          fiche.id
        );
        return `<div class="panel"><h3>Fiche du compte</h3>
          <p><strong>${esc(fiche.numero)} — ${esc(fiche.libelle)}</strong></p>
          <p>${esc(typeListeCompte(fiche.autorise_saisie))} · Nature ${esc(natureCompte(fiche.numero, fiche.classe, fiche.type_compte))} · Classe ${fiche.classe} · ${fiche.actif === false ? "Compte mis en sommeil" : "Compte actif"}</p>
          <p>Solde ${moneyDev(soldesFiche.usd, "USD")} · ${moneyDev(soldesFiche.cdf, "CDF")}</p>
          <p><button type="button" class="secondary" id="btn-fiche-precedent">Compte précédent</button> <button type="button" class="secondary" id="btn-fiche-suivant">Compte suivant</button> ${boutonInterroger(fiche.id, fiche.numero)} <button type="button" class="secondary" id="btn-fermer-fiche">Fermer la fiche</button></p>
        </div>`;
      })()}
      <table><thead><tr><th>Type</th><th>N°</th><th>Libellé</th><th>Cl.</th><th>Catégorie</th><th>Nature</th><th>Devise</th><th>Report</th><th>Lettrable</th><th class="num">Solde USD</th><th class="num">Solde CDF</th><th>Interroger</th>${canWrite ? "<th>Actions</th>" : ""}</tr></thead>
      <tbody>${s.comptes.filter((c: { actif?: boolean }) => comptePasseListePlan(c.actif, filtreListePlan)).map((c: { id: string; numero: string; libelle: string; classe: number; type_compte: string; referentiel?: string; autorise_saisie?: boolean; actif?: boolean; devise?: string; sens_solde?: string }) => {
        const soldes = soldesCompteLocal(
          (s.ecritures || []) as { lignes?: { compte_id?: string; compteId?: string; debit?: number; credit?: number; devise?: string }[] }[],
          (s.comptes || []) as { id: string; devise?: string; sens_solde?: string }[],
          c.id
        );
        return `<tr data-compte-id="${esc(c.id)}">
        <td>${esc(typeListeCompte(c.autorise_saisie))}</td>
        <td class="num"><button type="button" class="secondary btn-ouvrir-fiche" data-id="${esc(c.id)}">${esc(c.numero)}</button></td>
        <td class="compte-libelle">${esc(c.libelle)}</td>
        <td>${c.classe}</td>
        <td>${esc(c.type_compte)}</td>
        <td>${esc(natureCompte(c.numero, c.classe, c.type_compte))}</td>
        <td>${esc(libelleDevisesCompte(c))}</td>
        <td>${c.classe >= 1 && c.classe <= 5 ? "Oui" : "Non"}</td>
        <td>${c.classe === 4 ? "Oui" : "Non"}</td>
        <td class="num">${moneyDev(soldes.usd, "USD")}</td>
        <td class="num">${moneyDev(soldes.cdf, "CDF")}</td>
        <td>${boutonInterroger(c.id, c.numero)}</td>
        ${
          canWrite
            ? `<td class="actions">
          <button type="button" class="secondary btn-edit-compte" data-id="${esc(c.id)}" data-libelle="${esc(c.libelle)}">Modifier</button>
          <button type="button" class="secondary btn-del-compte" data-id="${esc(c.id)}" data-numero="${esc(c.numero)}">Supprimer</button>
        </td>`
            : ""
        }
      </tr>`;
      }).join("")}</tbody></table>`;
  }

  if (moduleId === "ecritures" || moduleId === "saisie-assistee") {
    const droitsPrets = droitsJournauxCharges(journauxDroitsCache, user?.role);
    const journauxOuverts = droitsPrets
      ? journauxAutorisesSaisie(
          (s.journaux || []) as { code: string; libelle?: string }[],
          journauxDroitsCache,
          user?.role
        )
      : [];
    const portesOuvertes = portesSaisieVisibles(
      journauxOuverts.map((j) => j.code),
      user?.role
    );
    if (journalPorteSaisie === "ACHAT") {
      if (!journalPorteOuvert("ACHAT", journauxDroitsCache, user?.role)) journalPorteSaisie = "";
    } else if (journalPorteSaisie === "CHANGE") {
      if (!journalPorteOuvert("CHANGE", journauxDroitsCache, user?.role)) journalPorteSaisie = "";
    } else if (journalPorteSaisie && !portesOuvertes.includes(porteSaisieDepuisCode(journalPorteSaisie) as typeof portesOuvertes[number])) {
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
    const axes = ((s as { axes?: { id: string; code: string; libelle: string; type_axe: string }[] }).axes || []);
    const axeOpts = (type: string) => {
      const liste = axes.filter((a) => a.type_axe === type);
      return liste
        .map(
          (a) =>
            `<option value="${esc(a.id)}">${esc(a.code)} — ${esc(a.libelle)}</option>`
        )
        .join("");
    };
    const peutSaisir = canSaisirEcritures(user?.role);
    const peutEcrireDirect = canEcrireDirectement(user?.role);
    return `<h2>Saisie des écritures · SYCEBNL</h2>
      <p class="page-sub">${
        peutEcrireDirect
          ? "Choisir la porte, saisir la pièce, puis écrire dans les livres ou placer au brouillard. CDF et USD restent séparés."
          : peutSaisir
            ? "Choisir la porte, saisir la pièce, placer au brouillard. CDF et USD restent séparés. Les livres ne changent qu’après validation."
            : "Consultation seule. Le Lecteur ne saisit pas."
      }</p>
      <div class="actions">${porteJournaux}</div>
      <p class="hint">${peutSaisir ? (journalPorteSaisie === "ACHAT" ? "Achat à crédit : charge ou immobilisation contre fournisseur. Ce n’est pas une sortie de trésorerie. Fournisseur, projet, ligne budgétaire de dépense et date d’échéance obligatoires. CDF et USD restent séparés." : PORTES_SAISIE.find((p) => p.id === journalPorteSaisie)?.aide || "Choisir Entrée, Sortie, Diverses ou Report. La porte filtre les comptes et le parcours.") : "Consultation seule. La saisie des écritures est réservée à l’Ordonnateur, au Validateur et au Préparateur."}</p>
      ${
        journalPorteSaisie === "CHANGE" && peutSaisir
          ? `<form id="f-change">
        <input name="journalCode" type="hidden" value="CHANGE"/>
        <div class="grid-2">
          <div><label>Date</label><input name="dateEcriture" type="date" required value="${new Date().toISOString().slice(0, 10)}"/></div>
          <div><label>Libellé</label><input name="libelle" required value="Conversion de trésorerie"/></div>
          <div><label>Axe projet</label><select name="axeProjetId" id="saisie-projet" required><option value="">—</option>${projetsPourSaisie(axes, liensConnus((s as { projet_bailleurs?: unknown }).projet_bailleurs))
            .map((a) => `<option value="${esc(a.id)}">${esc(a.code)} — ${esc(a.libelle)}</option>`)
            .join("")}</select></div>
          <div><label>Ligne budgétaire</label><select name="budgetLigneId" id="saisie-budget" required><option value="">— choisir une ligne du projet —</option>${(
            ((s as { budget?: { lignes?: { id: string; code: string; libelle: string; axe_projet_id?: string | null; axeProjetId?: string | null; compte_prefixe?: string | null; comptePrefixe?: string | null; type_ligne?: string | null; typeLigne?: string | null; actif?: boolean }[] } }).budget?.lignes || [])
              .filter((l) => l.actif !== false && axeProjetLigneBudget(l))
              .map(
                (l) =>
                  `<option value="${esc(l.id)}" data-projet="${esc(axeProjetLigneBudget(l))}" data-code="${esc(l.code)}" data-prefixe="${esc(l.compte_prefixe || l.comptePrefixe || "")}" data-type="${esc(typeLigneEnregistre(l) || "")}">${esc(l.code)} — ${esc(l.libelle)} · ${esc(libelleTypeLigne(typeLigneEnregistre(l)))}</option>`
              )
              .join("")
          )}</select></div>
          <div><label>Axe bailleur</label><select name="axeBailleurId" id="saisie-bailleur" required><option value="">— choisir d’abord un projet —</option></select></div>
          ${htmlConversionTreso({
            comptes: (s.comptes || []) as { id: string; numero: string; libelle: string; classe?: number; actif?: boolean }[],
            tauxDirectionUsd: Number(
              (s as { taux?: { tauxDirectionUsd?: number | null; tauxAchatUsd?: number | null } }).taux?.tauxDirectionUsd ||
                (s as { taux?: { tauxAchatUsd?: number | null } }).taux?.tauxAchatUsd ||
                0
            ) || null,
            esc,
          })}
        </div>
        <div class="actions" style="margin-top:.75rem">
          ${
            peutEcrireDirect
              ? `<button type="submit" id="btn-livres-change">Écrire dans les livres</button> `
              : ""
          }
          <button type="submit" id="btn-save-change" class="${peutEcrireDirect ? "secondary" : ""}">Placer au brouillard</button>
        </div>
      </form>`
          : journalPorteSaisie && peutSaisir
          ? `<form id="f-ecriture">
        <div class="grid-2">
          <div><label>Porte</label><input name="journalCode" type="hidden" value="${esc(journalPorteSaisie)}"/><strong>${esc(journalPorteSaisie === "ACHAT" ? "Achats à crédit" : PORTES_SAISIE.find((p) => p.id === journalPorteSaisie)?.label || journalPorteSaisie)}</strong></div>
          <div><label>Date</label><input name="dateEcriture" type="date" required value="${new Date().toISOString().slice(0, 10)}"/></div>
          <div><label>Réf. pièce</label><input name="piece" placeholder="n° facture / reçu"/></div>
          <div><label>Libellé</label><input name="libelle" required/></div>
          <div><label>Axe projet</label><select name="axeProjetId" id="saisie-projet" required><option value="">—</option>${projetsPourSaisie(axes, liensConnus((s as { projet_bailleurs?: unknown }).projet_bailleurs))
            .map((a) => `<option value="${esc(a.id)}">${esc(a.code)} — ${esc(a.libelle)}</option>`)
            .join("")}</select></div>
          <div><label>Ligne budgétaire</label><select name="budgetLigneId" id="saisie-budget" required><option value="">— choisir une ligne du projet —</option>${(
            ((s as { budget?: { lignes?: { id: string; code: string; libelle: string; axe_projet_id?: string | null; axeProjetId?: string | null; compte_prefixe?: string | null; comptePrefixe?: string | null; type_ligne?: string | null; typeLigne?: string | null; actif?: boolean }[] } }).budget?.lignes || [])
              .filter((l) => l.actif !== false && axeProjetLigneBudget(l))
              .map(
                (l) =>
                  `<option value="${esc(l.id)}" data-projet="${esc(axeProjetLigneBudget(l))}" data-code="${esc(l.code)}" data-prefixe="${esc(l.compte_prefixe || l.comptePrefixe || "")}" data-type="${esc(typeLigneEnregistre(l) || "")}">${esc(l.code)} — ${esc(l.libelle)} · ${esc(libelleTypeLigne(typeLigneEnregistre(l)))}</option>`
              )
              .join("")
          )}</select><p class="hint" id="saisie-budget-hint"></p></div>
          <div><label>Axe fonds</label><select name="axeFondsId"><option value="">—</option>${axeOpts("fonds")}</select></div>
          <div><label>Axe bailleur</label><select name="axeBailleurId" id="saisie-bailleur" required><option value="">— choisir d’abord un projet —</option></select><p class="hint" id="saisie-bailleur-hint"></p></div>
        </div>
        <details>
          <summary>Justificatif</summary>
          <div class="grid-2">
            <div><label>Motif si pas de pièce</label><input name="motifAbsencePiece" placeholder="ex. reçu oral en attente"/></div>
            <div><label>Fichier pièce</label><input name="pieceFichier" type="file" accept="image/*,.pdf"/></div>
          </div>
        </details>
        <p class="hint">${
          peutEcrireDirect
            ? "Choisir le compte par son nom, indiquer la somme, puis Écrire dans les livres ou Placer au brouillard. Le libellé officiel et le numéro restent affichés. CDF et USD restent séparés."
            : "Choisir le compte par son nom, indiquer la somme, puis Placer au brouillard. Le libellé officiel et le numéro restent affichés. CDF et USD restent séparés."
        }</p>
        <div class="grid-2">
          <div><label>${journalPorteSaisie === "ACHAT" ? "Charge ou immobilisation" : journalPorteSaisie === "ENTREE" ? "Où arrivent les fonds" : journalPorteSaisie === "SORTIE" ? "Banque, caisse ou mobile money" : "Compte à débiter"}</label><input id="c1" list="${journalPorteSaisie === "ACHAT" ? "dl-comptes-achat-debit" : "dl-comptes-saisie"}" required placeholder="Nom ou numéro du compte" autocomplete="off"/>${
            journalPorteSaisie === "ACHAT"
              ? `${datalistNumerosComptes("dl-comptes-achat-debit", "ACHAT", "debit")}${datalistNumerosComptes("dl-comptes-achat-credit", "ACHAT", "credit")}`
              : datalistNumerosComptes("dl-comptes-saisie", journalPorteSaisie)
          }</div>
          <div><label>${journalPorteSaisie === "ACHAT" ? "Compte fournisseur" : journalPorteSaisie === "ENTREE" ? "D’où viennent les fonds" : journalPorteSaisie === "SORTIE" ? "Ce qui est payé" : "Compte à créditer"}</label><input id="c2" list="${journalPorteSaisie === "ACHAT" ? "dl-comptes-achat-credit" : "dl-comptes-saisie"}" required placeholder="Nom ou numéro du compte" autocomplete="off"/></div>
          <div><label>Devise de la somme</label><select id="devise-saisie"><option value="USD">USD</option><option value="CDF">CDF</option></select></div>
          <div><label>Somme</label><input id="montant" type="number" step="0.01" min="0.01" required placeholder="0,00"/></div>
        </div>
        ${htmlChoixTiersSaisie(journalPorteSaisie)}
        ${
          journalPorteSaisie === "ACHAT"
            ? `<div><label>Date d’échéance</label><input name="dateEcheance" type="date" required/></div>
        <p class="hint">L’échéance sert au suivi des paiements dans Échéances et retards.</p>`
            : ""
        }
        <p id="eq-hint" class="hint">Débit = crédit dans la devise choisie.</p>
        <input type="hidden" id="taux-usd-cdf" value="${
          ((s as { taux?: { tauxAchatUsd?: number | null } }).taux?.tauxAchatUsd != null
            ? String((s as { taux?: { tauxAchatUsd?: number | null } }).taux!.tauxAchatUsd)
            : "")
        }"/>
        <div class="actions" style="margin-top:.75rem">
          ${
            peutEcrireDirect
              ? `<button type="submit" id="btn-livres-ecriture">Écrire dans les livres</button> `
              : ""
          }
          <button type="submit" id="btn-save-ecriture" class="${peutEcrireDirect ? "secondary" : ""}">Placer au brouillard</button>
        </div>
      </form>`
          : `<p class="hint">Choisir une porte pour ouvrir la pièce.</p>`
      }
      <table style="margin-top:1rem"><thead><tr><th>Date</th><th>Journal</th><th>N°</th><th>Libellé</th><th>Pièce</th></tr></thead>
      <tbody>${(s.ecritures || []).slice().reverse().slice(0, 40).map((e: { date_ecriture: string; journal_code: string; numero: number; libelle: string; piece?: string; piece_jointe_nom?: string }) =>
        `<tr><td>${esc(e.date_ecriture)}</td><td>${esc(journalLibelleAvecCode(e.journal_code))}</td><td class="num">${e.numero}</td><td>${esc(e.libelle)}</td><td>${esc(referencePieceJournal(e) || "—")}</td></tr>`
      ).join("")}</tbody></table>
      <h3>Brouillard</h3>
      <p class="hint">Modèles, abonnements, lot, relevé et extourne restent dans cette porte. La validation se fait pièce par pièce.</p>
      <button type="button" class="secondary" id="btn-load-assistee">Actualiser le brouillard</button>
      <table><thead><tr><th>Date</th><th>Journal</th><th>Libellé</th><th>Justificatif</th></tr></thead>
      <tbody>${((assisteeCache?.brouillard || []) as { date_ecriture?: string; journal_code?: string; libelle?: string; piece_jointe_nom?: string | null; motif_absence?: string | null }[])
        .map((b) => `<tr><td>${esc(b.date_ecriture || "")}</td><td>${esc(journalLibelleAvecCode(b.journal_code || ""))}</td><td>${esc(b.libelle || "")}</td><td>${esc(b.piece_jointe_nom || b.motif_absence || "—")}</td></tr>`)
        .join("") || `<tr><td colspan="4">Aucune pièce au brouillard.</td></tr>`}</tbody></table>
      <h3>Modèles</h3>
      <table><thead><tr><th>Code</th><th>Libellé</th><th>Journal</th></tr></thead>
      <tbody>${((assisteeCache?.modeles || []) as { code?: string; libelle?: string; journal_code?: string }[])
        .map((m) => `<tr><td>${esc(m.code || "")}</td><td>${esc(m.libelle || "")}</td><td>${esc(journalLibelleAvecCode(m.journal_code || ""))}</td></tr>`)
        .join("") || `<tr><td colspan="3">Aucun modèle.</td></tr>`}</tbody></table>
      <h3>Abonnements</h3>
      <table><thead><tr><th>Libellé</th><th>Périodicité</th></tr></thead>
      <tbody>${((assisteeCache?.abonnements || []) as { libelle?: string; periodicite?: string }[])
        .map((a) => `<tr><td>${esc(a.libelle || "")}</td><td>${esc(a.periodicite || "")}</td></tr>`)
        .join("") || `<tr><td colspan="2">Aucun abonnement.</td></tr>`}</tbody></table>`;
  }

  if (moduleId === "echeances") {
    const data = (echeancesCache || {}) as {
      jour?: string;
      echeances?: {
        type_echeance?: string;
        libelle?: string;
        devise?: string;
        montant_principal?: string | number;
        date_echeance?: string;
        suiviLibelle?: string;
        suiviPaiement?: boolean;
      }[];
      achatsSansEcheance?: { libelle?: string; devise?: string; montant?: number; dateEcriture?: string; suiviLibelle?: string }[];
      salaires?: { libelle?: string; montant?: number; devise?: string; dateEcheance?: string | null; suiviLibelle?: string }[];
      budgetSuivi?: { code?: string; libelle?: string; montant?: number; devise?: string; dateEcheance?: string | null; suiviLibelle?: string }[];
    };
    const lignes = (data.echeances || []).filter((e) => e.suiviLibelle !== "Réglé");
    const sansDate = data.achatsSansEcheance || [];
    return `<h2>Échéances et retards</h2>
      <p class="page-sub">Suivi des emprunts, prêts, abonnements, salaires et fournisseurs. Un achat à crédit porte sa date d’échéance pour le suivi des paiements. Une échéance payée ou soldée sort des retards. Jour de référence : <strong>${esc(data.jour || "—")}</strong>.</p>
      <div class="actions no-print">
        <button type="button" id="btn-load-echeances" ${online ? "" : "disabled"}>Actualiser le suivi</button>
      </div>
      <p class="hint">${online ? "Les montants restent dans leur devise native. L’USD s’affiche avant le CDF, avec la devise à côté du montant. Zéro : 0,00." : "Hors ligne — le suivi se recharge à la reconnexion."}</p>
      ${htmlSoldesEtRetards({
        snap: s,
        cache: data,
        form: formRelance,
        canWrite: canSaisirEcritures(user?.role),
        esc,
      })}
      <table><thead><tr><th>Type</th><th>Libellé</th><th>Échéance</th><th>Suivi</th><th class="num">Montant</th></tr></thead>
      <tbody>${lignes
        .map((e) => {
          const dev = String(e.devise || "CDF").toUpperCase();
          return `<tr><td>${esc(e.type_echeance || "")}</td><td>${esc(e.libelle || "")}</td><td>${esc(e.date_echeance || "Échéance à préciser")}</td><td>${esc(e.suiviLibelle || "Échéance à préciser")}</td><td class="num">${moneyDev(Number(e.montant_principal || 0), dev)}</td></tr>`;
        })
        .join("") || `<tr><td colspan="5">${online ? "Aucune échéance — actualisez le suivi." : "Aucune échéance en cache."}</td></tr>`}</tbody></table>
      <h3>Achats à crédit — échéance à préciser</h3>
      <p class="hint">Ces achats étaient déjà présents sans date. Aucune date n’est inventée. Le montant reste inchangé.</p>
      <table><thead><tr><th>Libellé</th><th>Date de la pièce</th><th>Suivi</th><th class="num">Montant</th></tr></thead>
      <tbody>${sansDate
        .map((e) => {
          const dev = String(e.devise || "CDF").toUpperCase();
          return `<tr><td>${esc(e.libelle || "")}</td><td>${esc(e.dateEcriture || "")}</td><td>${esc(e.suiviLibelle || "Échéance à préciser")}</td><td class="num">${moneyDev(Number(e.montant || 0), dev)}</td></tr>`;
        })
        .join("") || `<tr><td colspan="4">Aucun achat sans date d’échéance.</td></tr>`}</tbody></table>
      <h3>Salaires suivis</h3>
      <table><thead><tr><th>Libellé</th><th>Échéance</th><th>Suivi</th><th class="num">Montant</th></tr></thead>
      <tbody>${(data.salaires || [])
        .map(
          (e) =>
            `<tr><td>${esc(e.libelle || "")}</td><td>${esc(e.dateEcheance || "—")}</td><td>${esc(e.suiviLibelle || "—")}</td><td class="num">${moneyDev(Number(e.montant || 0), e.devise || "CDF")}</td></tr>`
        )
        .join("") || `<tr><td colspan="4">Aucun salaire suivi.</td></tr>`}</tbody></table>
      <h3>Budget suivi</h3>
      <table><thead><tr><th>Code</th><th>Libellé</th><th>Échéance</th><th>Suivi</th><th class="num">Montant</th></tr></thead>
      <tbody>${(data.budgetSuivi || [])
        .map((e) => {
          const dev = String(e.devise || "CDF").toUpperCase();
          return `<tr><td>${esc(e.code || "")}</td><td>${esc(e.libelle || "")}</td><td>${esc(e.dateEcheance || "—")}</td><td>${esc(e.suiviLibelle || "—")}</td><td class="num">${moneyDev(Number(e.montant || 0), dev)}</td></tr>`;
        })
        .join("") || `<tr><td colspan="5">Aucune ligne de budget suivie.</td></tr>`}</tbody></table>`;
  }

  if (moduleId === "journaux") {
    const journaux = (s.journaux || []) as { id: string; code: string; libelle: string; type_journal: string }[];
    const portes = journauxVisiblesConsultation(journaux as { code: string; libelle?: string }[]);
    const selectedPorte = journalFilterPorte || portes[0]?.code || "OD";
    const pieces = piecesDuPorte(s.ecritures || [], journaux, selectedPorte)
      .slice()
      .sort((a: { date_ecriture: string; numero: number }, b: { date_ecriture: string; numero: number }) =>
        String(b.date_ecriture).localeCompare(String(a.date_ecriture)) || b.numero - a.numero
      )
      .slice(0, 80);
    return `<h2>Journaux · OHADA SYCEBNL</h2>
      <p class="page-sub">Pièces par journal (réf. / libellé / pièce). Un journal créé apparaît ensuite dans la Saisie des écritures.${
        canSaisirEcritures(user?.role)
          ? ` Saisie : <button type="button" class="secondary nav-mod" data-mod="saisie-assistee">Saisie des écritures</button>`
          : " Consultation seule pour votre rôle."
      }</p>
      ${
        canWriteComptes(user?.role)
          ? `<form id="f-journal" class="panel no-print">
        <h3>Créer un journal</h3>
        <p class="page-sub">Le journal créé s’ajoute dans la Saisie des écritures. VE, AC et TR restent hors porte.</p>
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
      <div class="actions no-print">
        <label>Journal <select id="jnl-filter">${portes
          .map(
            (j) =>
              `<option value="${esc(j.code)}"${j.code === selectedPorte ? " selected" : ""}>${esc(j.libelle)}</option>`
          )
          .join("")}</select></label>
        <button type="button" class="secondary" data-print-doc="journaux">Imprimer / PDF</button>
      </div>
      <section id="print-journaux" class="bilan-doc etat-print-block" data-print-doc="journaux">
        <header class="etat-formel-head">
          <div class="etat-formel-brand">DINAC · ${esc(journalLibelleAvecCode(selectedPorte))}</div>
          <h3>${esc(journalLibelleAvecCode(selectedPorte))}</h3>
          <p class="page-sub">OHADA SYCEBNL — consultation des pièces</p>
        </header>
        <table class="bilan-table"><thead><tr><th>Journal</th><th class="num">Nb</th></tr></thead><tbody>
        ${portes
          .map((j) => {
            const n = piecesDuPorte(s.ecritures || [], journaux, j.code).length;
            return `<tr${j.code === selectedPorte ? ' class="bilan-poste"' : ""}><td>${esc(j.libelle)}</td><td class="num">${n}</td></tr>`;
          })
          .join("")}
        </tbody></table>
        <h4 style="margin-top:1rem">Pièces du journal</h4>
        <table class="bilan-table"><thead><tr><th>Date</th><th>Journal</th><th>N°</th><th>Libellé</th><th>Pièce</th><th class="num">Montant</th></tr></thead>
        <tbody>${pieces
          .map((e: { date_ecriture: string; journal_code?: string; journal_id?: string; numero: number; libelle: string; piece?: string; piece_jointe_nom?: string; lignes?: { debit?: number; devise?: string }[] }) => {
            const journalCode =
              e.journal_code || journaux.find((j) => j.id === e.journal_id)?.code || selectedPorte;
            return `<tr><td>${esc(e.date_ecriture)}</td><td>${esc(journalLibelleAvecCode(journalCode))}</td><td class="num">${e.numero}</td><td>${esc(e.libelle)}</td><td>${esc(referencePieceJournal({ ...e, journal_code: journalCode }) || "—")}</td><td class="num">${montantPieceLignes(e.lignes, s.comptes)}</td></tr>`;
          })
          .join("") || `<tr><td colspan="6">Aucune pièce</td></tr>`}</tbody></table>
        <footer class="etat-formel-foot">DINAC Comptable — journal SYCEBNL</footer>
      </section>`;
  }

  if (moduleId === "grand-livre") {
    return `<h2>Grand livre · OHADA SYCEBNL</h2>
      <p class="page-sub">Mouvements par compte avec cumul — document imprimable. Filtres projet, fonds et bailleur. Chaque montant porte CDF ou USD. Le cumul suit la devise de la ligne.</p>
      <div class="actions no-print">
        <label>Compte <input id="gl-compte" list="dl-gl-compte" value="${esc(((s.comptes || []).find((c: { id: string }) => c.id === glCompteId) as { numero?: string } | undefined)?.numero || "")}" placeholder="Numéro, vide = tous les comptes" autocomplete="off"/>${datalistNumerosComptes("dl-gl-compte")}</label>
        <button type="button" id="btn-gl" class="secondary">Afficher</button>
        <button type="button" class="secondary" data-print-doc="gl">Imprimer / PDF</button>
      </div>
      ${htmlFiltresAxes(s, "gl")}
      <section id="print-gl" class="bilan-doc etat-print-block" data-print-doc="gl">
        <header class="etat-formel-head">
          <div class="etat-formel-brand">DINAC · Grand livre</div>
          <h3>Grand livre</h3>
          <p class="page-sub">OHADA SYCEBNL — consultation des mouvements</p>
        </header>
        <div id="gl-out">${glSortieHtml || `<p class="hint">Choisissez un compte puis Afficher.</p>`}</div>
        <footer class="etat-formel-foot">DINAC Comptable — grand livre SYCEBNL</footer>
      </section>`;
  }

  if (moduleId === "balance") {
    const rows = ((balanceFiltree || s.balance) || []) as {
      numero: string;
      libelle: string;
      debit: number;
      credit: number;
      solde: number;
      devise?: string;
    }[];
    const byDevise = new Map<string, typeof rows>();
    for (const r of rows) {
      const d = String(r.devise || "CDF").toUpperCase();
      if (!byDevise.has(d)) byDevise.set(d, []);
      byDevise.get(d)!.push(r);
    }
    const devises = [...byDevise.keys()].sort((a, b) =>
      a === "USD" ? -1 : b === "USD" ? 1 : a.localeCompare(b)
    );
    if (devises.length > 1) {
      return `<h2>Balance</h2>
      <p class="page-sub">Soldes natifs par devise (CDF / USD) — sans contrevaleur fictive croisée. Filtres projet, fonds et bailleur.</p>
      <div class="actions">
        <button type="button" id="btn-balance-axes" class="secondary">Afficher</button>
        <button type="button" data-print-doc="balance">Imprimer Balance / PDF</button>
        <button type="button" class="secondary" data-exp="balance">Export Balance CSV</button>
      </div>
      ${htmlFiltresAxes(s, "bal")}
      <section id="print-balance" class="bilan-doc etat-print-block" data-print-doc="balance">
      ${devises
        .map((dev) => {
          const list = byDevise.get(dev) || [];
          const totD = list.reduce((s, b) => s + Number(b.debit || 0), 0);
          const totC = list.reduce((s, b) => s + Number(b.credit || 0), 0);
          return `<h3>Situation ${esc(dev)}</h3>
      <table><thead><tr><th>N°</th><th>Libellé</th><th class="num">Débit ${esc(dev)}</th><th class="num">Crédit ${esc(dev)}</th><th class="num">Solde ${esc(dev)}</th></tr></thead>
      <tbody>${list
        .map(
          (b) =>
            `<tr><td class="num">${esc(b.numero)}</td><td>${esc(b.libelle)}</td><td class="num">${moneyDev(b.debit, dev)}</td><td class="num">${moneyDev(b.credit, dev)}</td><td class="num">${moneyDev(b.solde, dev)}</td></tr>`
        )
        .join("")}
        <tr class="bilan-total"><td colspan="2"><strong>Totaux ${esc(dev)}</strong></td><td class="num"><strong>${moneyDev(totD, dev)}</strong></td><td class="num"><strong>${moneyDev(totC, dev)}</strong></td><td class="num"><strong>${moneyDev(totD - totC, dev)}</strong></td></tr>
      </tbody></table>`;
        })
        .join("")}
      </section>`;
    }

    const totD = rows.reduce((a: number, b: { debit: number }) => a + Number(b.debit || 0), 0);
    const totC = rows.reduce((a: number, b: { credit: number }) => a + Number(b.credit || 0), 0);
    return `<h2>Balance · OHADA SYCEBNL</h2>
      <p class="page-sub">Balance générale locale — imprimable / PDF. Filtres projet, fonds et bailleur.</p>
      <div class="actions no-print">
        <button type="button" id="btn-balance-axes" class="secondary">Afficher</button>
        <button type="button" data-print-doc="balance">Imprimer Balance / PDF</button>
        <button type="button" class="secondary" data-exp="balance">Export Balance CSV</button>
      </div>
      ${htmlFiltresAxes(s, "bal")}
      <section id="print-balance" class="bilan-doc etat-print-block" data-print-doc="balance">
        <header class="etat-formel-head">
          <div class="etat-formel-brand">DINAC · Balance générale</div>
          <h3>Balance</h3>
          <p class="page-sub">OHADA SYCEBNL — ${esc(exerciceCourant()?.libelle || "")}</p>
        </header>
        <table class="bilan-table"><thead><tr><th>N°</th><th>Libellé</th><th class="num">Débit USD</th><th class="num">Crédit USD</th><th class="num">Solde USD</th><th class="num">Débit CDF</th><th class="num">Crédit CDF</th><th class="num">Solde CDF</th></tr></thead>
        <tbody>${rows.map((b) => {
          const usd = String((b as { devise?: string }).devise || "CDF").toUpperCase() === "USD";
          return `<tr><td class="num">${esc(b.numero)}</td><td>${esc(b.libelle)}</td><td class="num">${moneyDev(usd ? b.debit : 0, "USD")}</td><td class="num">${moneyDev(usd ? b.credit : 0, "USD")}</td><td class="num">${moneyDev(usd ? b.solde : 0, "USD")}</td><td class="num">${moneyDev(usd ? 0 : b.debit, "CDF")}</td><td class="num">${moneyDev(usd ? 0 : b.credit, "CDF")}</td><td class="num">${moneyDev(usd ? 0 : b.solde, "CDF")}</td></tr>`;
        }).join("") || "<tr><td colspan=8>Aucune écriture locale.</td></tr>"}
        <tr class="bilan-total"><td colspan="2"><strong>Totaux</strong></td><td class="num"><strong>${moneyDev(rows.reduce((a, b) => a + (String((b as { devise?: string }).devise || "CDF").toUpperCase() === "USD" ? Number(b.debit || 0) : 0), 0), "USD")}</strong></td><td class="num"><strong>${moneyDev(rows.reduce((a, b) => a + (String((b as { devise?: string }).devise || "CDF").toUpperCase() === "USD" ? Number(b.credit || 0) : 0), 0), "USD")}</strong></td><td class="num"><strong>${moneyDev(rows.reduce((a, b) => a + (String((b as { devise?: string }).devise || "CDF").toUpperCase() === "USD" ? Number(b.solde || 0) : 0), 0), "USD")}</strong></td><td class="num"><strong>${moneyDev(rows.reduce((a, b) => a + (String((b as { devise?: string }).devise || "CDF").toUpperCase() === "USD" ? 0 : Number(b.debit || 0)), 0), "CDF")}</strong></td><td class="num"><strong>${moneyDev(rows.reduce((a, b) => a + (String((b as { devise?: string }).devise || "CDF").toUpperCase() === "USD" ? 0 : Number(b.credit || 0)), 0), "CDF")}</strong></td><td class="num"><strong>${moneyDev(rows.reduce((a, b) => a + (String((b as { devise?: string }).devise || "CDF").toUpperCase() === "USD" ? 0 : Number(b.solde || 0)), 0), "CDF")}</strong></td></tr>
        </tbody></table>
        <footer class="etat-formel-foot">Document destiné à la consultation / dépôt — DINAC Comptable</footer>
      </section>`;
  }

  if (moduleId === "auxiliaire") {
    const tiers = (s.tiers || []) as { id?: string; code: string; nom: string; type_tiers: string }[];
    const mvByTiers = new Map<string, number>();
    for (const t of tiers) {
      mvByTiers.set(t.id || "", mouvementsTiers(s, t.id || "").length);
    }
    const canWrite = canWriteMetier(user?.role);
    const selected = auxiliaireTiersId || tiers[0]?.id || "";
    const mouvements = selected ? mouvementsTiers(s, selected) : [];
    return `<h2>Auxiliaire (tiers) · SYCEBNL</h2>
      <p class="page-sub">Fournisseurs, clients, prestataires et autres tiers — mouvements, lettrage manuel, rapprochements et pré-lettrage. Le personnel s’ajoute dans Paramètres RH ou RH — paiements des salaires.</p>
      ${
        canWrite
          ? `<form id="f-tiers" class="grid-2 no-print">
        <div><label>Code</label><input name="code" id="code-tiers-suivant" readonly value="${esc(prochainCodeTiers(tiersTypeNouveau, tiers))}"/></div>
        <div><label>Nom</label><input name="nom" required/></div>
        <div><label>Type</label><select name="type_tiers" id="type-tiers-nouveau">${typesTiersSansAgent()
          .map((t) => `<option value="${t}"${t === tiersTypeNouveau ? " selected" : ""}>${t}</option>`)
          .join("")}</select></div>
        <div style="display:flex;align-items:flex-end"><button type="submit">Ajouter</button></div>
        <p class="hint">Le code est automatique et suit le dernier code de ce type.</p>
      </form>`
          : `<p class="hint no-print">Lecture seule — votre rôle ne permet pas de créer des tiers.</p>`
      }
      <div class="actions no-print">
        <label>Tiers <select id="aux-tiers">${tiers
          .map(
            (t) =>
              `<option value="${esc(t.id || "")}"${t.id === selected ? " selected" : ""}>${esc(t.code)} — ${esc(t.nom)}</option>`
          )
          .join("")}</select></label>
        <button type="button" class="secondary" data-print-doc="aux">Imprimer / PDF</button>
      </div>
      <section id="print-aux" class="bilan-doc etat-print-block" data-print-doc="aux">
        <header class="etat-formel-head">
          <div class="etat-formel-brand">DINAC · Auxiliaire</div>
          <h3>Tiers</h3>
        </header>
        <table class="bilan-table"><thead><tr><th>Code</th><th>Nom</th><th>Type</th><th class="num">Mouv.</th></tr></thead>
        <tbody>${tiers
          .map(
            (t) =>
              `<tr><td>${esc(t.code)}</td><td>${esc(t.nom)}</td><td>${esc(t.type_tiers)}</td><td class="num">${mvByTiers.get(t.id || "") || 0}</td></tr>`
          )
          .join("") || "<tr><td colspan=4>Aucun tiers.</td></tr>"}</tbody></table>
        ${htmlAuxiliaireLettrage({
          mouvements,
          groupes: auxiliaireGroupes,
          mode: auxiliaireMode,
          ecartes: auxiliaireEcartes,
          canWrite,
          money: (n, devise) => moneyDev(n, devise || "CDF"),
          esc,
        })}
        <footer class="etat-formel-foot">Lettrage des tiers — DINAC</footer>
      </section>`;
  }

  if (moduleId === "banque") {
    const b = s.banque || { comptes_bancaires: [], releves: [] };
    const canWrite = canWriteBanque(user?.role);
    const mvt = ((s as { mouvementsBanque?: Array<{
      ligne_id: string; date: string; journal: string; compte: string; libelle: string;
      debit: number; credit: number; pointe: boolean;
    }> }).mouvementsBanque || []).slice(0, 80);
    const propositions = rapprochementCache?.propositions || [];
    return `<h2>Rapprochement bancaire · local</h2>
      <p class="page-sub">Pointage local des relevés et des écritures classe 5. Une proposition automatique n’est pointée qu’après validation. Un relevé CDF ne se rapproche pas d’une écriture USD.</p>
      <p class="hint">Comptes banque : ${(b.comptes_bancaires || []).length} · Relevés : ${(b.releves || []).length}${canWrite ? "" : " · lecture seule (pas de pointage)"}</p>
      <label>Compte banque
        <select id="banque-compte">${(b.comptes_bancaires || [])
          .map((raw) => {
            const c = raw as { id?: string; code?: string; libelle?: string };
            const id = String(c.id || "");
            return `<option value="${esc(id)}"${id === compteBanqueActif() ? " selected" : ""}>${esc(c.code || "")} — ${esc(c.libelle || "")}</option>`;
          })
          .join("")}</select>
      </label>
      <div class="actions">
        <button type="button" class="secondary" id="btn-rapprochement-auto">Proposer le rapprochement automatique</button>
        ${
          canWrite && propositions.length > 0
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
      <h3>Relevés</h3>
      <table><thead><tr><th>Date</th><th>Libellé</th><th class="num">Montant</th><th>Devise</th><th>Pointé</th>${canWrite ? `<th class="no-print"></th>` : ""}</tr></thead>
      <tbody>${(b.releves || [])
        .filter((raw) => {
          const r = raw as { compte_bancaire_id?: string };
          return !compteBanqueActif() || !r.compte_bancaire_id || r.compte_bancaire_id === compteBanqueActif();
        })
        .slice(0, 50)
        .map((raw) => {
        const r = raw as { id?: string; date_operation: string; libelle: string; montant: number; devise?: string | null; pointe: boolean };
        return `<tr><td>${esc(r.date_operation)}</td><td>${esc(r.libelle)}</td><td class="num">${money(r.montant)}</td><td>${esc(r.devise || "—")}</td><td>${r.pointe ? "oui" : "non"}</td>
        ${canWrite ? `<td class="no-print">${r.id ? `<button type="button" class="secondary btn-pointe-releve" data-id="${esc(r.id)}" data-pointe="${r.pointe ? "0" : "1"}">${r.pointe ? "Dépointer" : "Pointer"}</button>` : ""}</td>` : ""}</tr>`;
      }).join("") || `<tr><td colspan="${canWrite ? 6 : 5}">Aucun relevé en cache — sync ou web.</td></tr>`}</tbody></table>
      <h3 style="margin-top:1rem">Écritures trésorerie (cl. 5)</h3>
      <table><thead><tr><th>Date</th><th>Journal</th><th>Compte</th><th>Libellé</th><th class="num">D</th><th class="num">C</th><th>Pointé</th>${canWrite ? `<th class="no-print"></th>` : ""}</tr></thead>
      <tbody>${mvt.map((r) =>
        `<tr><td>${esc(r.date)}</td><td>${esc(journalLibelleAvecCode(r.journal))}</td><td class="num">${esc(r.compte)}</td><td>${esc(r.libelle)}</td><td class="num">${money(r.debit)}</td><td class="num">${money(r.credit)}</td><td>${r.pointe ? "oui" : "non"}</td>
        ${canWrite ? `<td class="no-print"><button type="button" class="secondary btn-pointe-ligne" data-id="${esc(r.ligne_id)}" data-pointe="${r.pointe ? "0" : "1"}">${r.pointe ? "Dépointer" : "Pointer"}</button></td>` : ""}</tr>`
      ).join("") || `<tr><td colspan="${canWrite ? 8 : 7}">Aucun mouvement classe 5 local.</td></tr>`}</tbody></table>`;
  }

  if (moduleId === "etats") {
    const e = etatsFiltres || s.etats || {
      charges: 0,
      produits: 0,
      chargesCdf: 0,
      chargesUsd: 0,
      produitsCdf: 0,
      produitsUsd: 0,
      resultat: 0,
      resultatCdf: 0,
      resultatUsd: 0,
      actifs: 0,
      passifs: 0,
      emploisRessources: { emplois: 0, ressources: 0, solde: 0, lignesEmplois: [], lignesRessources: [] },
      bilan: null,
      annexes: null,
      cdrN1: null,
      emploisRessourcesN1: null,
    };
    const er = e.emploisRessources || {
      emplois: 0,
      ressources: 0,
      solde: 0,
      emploisCdf: 0,
      emploisUsd: 0,
      ressourcesCdf: 0,
      ressourcesUsd: 0,
      soldeCdf: 0,
      soldeUsd: 0,
      lignesEmplois: [],
      lignesRessources: [],
    };
    type LigneBilan = {
      numero: string;
      libelle: string;
      montant: number;
      montantCdf?: number;
      montantUsd?: number;
      montantN1?: number | null;
      montantCdfN1?: number | null;
      montantUsdN1?: number | null;
      variation?: number | null;
    };
    type PosteBilan = {
      code: string;
      libelle: string;
      montant: number;
      montantCdf?: number;
      montantUsd?: number;
      montantN1?: number | null;
      montantCdfN1?: number | null;
      montantUsdN1?: number | null;
      variation?: number | null;
      lignes: LigneBilan[];
    };
    const b = (e as {
      bilan?: {
        titre?: string;
        sousTitre?: string;
        norme?: string;
        date?: string;
        libelleEntite?: string;
        exercice?: string;
        exerciceN1?: string;
        comparatif?: boolean;
        equilibre?: boolean;
        ecart?: number;
        resultat?: number;
        resultatCdf?: number;
        resultatUsd?: number;
        totalChargesCdf?: number;
        totalChargesUsd?: number;
        totalProduitsCdf?: number;
        totalProduitsUsd?: number;
        resultatN1?: number | null;
        variationResultat?: number | null;
        actif?: { total: number; totalCdf?: number; totalUsd?: number; totalN1?: number | null; totalCdfN1?: number | null; totalUsdN1?: number | null; variation?: number | null; postes: PosteBilan[] };
        passif?: { total: number; totalCdf?: number; totalUsd?: number; totalN1?: number | null; totalCdfN1?: number | null; totalUsdN1?: number | null; variation?: number | null; postes: PosteBilan[] };
      };
      annexes?: { titre?: string; items?: { code: string; libelle: string; texte: string }[] };
      cdrN1?: { charges: number; produits: number; resultat: number } | null;
    }).bilan;
    const annexes = (e as { annexes?: { titre?: string; items?: { code: string; libelle: string; texte: string }[] } }).annexes;
    const cmp = !!b?.comparatif;
    const colSpan = cmp ? 6 : 4;
    const headCols = cmp
      ? `<th>N°</th><th>Poste / compte</th><th class="num">USD</th><th class="num">CDF</th><th class="num">USD N−1</th><th class="num">CDF N−1</th>`
      : `<th>N°</th><th>Poste / compte</th><th class="num">USD</th><th class="num">CDF</th>`;
    const renderPoste = (p: PosteBilan) => {
      const posteRow = cmp
        ? `<tr class="bilan-poste"><td colspan="2"><strong>${esc(p.libelle)}</strong></td><td class="num"><strong>${moneyDev(p.montantUsd || 0, "USD")}</strong></td><td class="num"><strong>${moneyDev(p.montantCdf || 0, "CDF")}</strong></td><td class="num"><strong>${moneyDev(p.montantUsdN1 || 0, "USD")}</strong></td><td class="num"><strong>${moneyDev(p.montantCdfN1 || 0, "CDF")}</strong></td></tr>`
        : `<tr class="bilan-poste"><td colspan="2"><strong>${esc(p.libelle)}</strong></td><td class="num"><strong>${moneyDev(p.montantUsd || 0, "USD")}</strong></td><td class="num"><strong>${moneyDev(p.montantCdf || 0, "CDF")}</strong></td></tr>`;
      const lignes = (p.lignes || [])
        .map((l) =>
          cmp
            ? `<tr class="bilan-ligne"><td class="num">${esc(l.numero)} ${boutonInterroger("", l.numero)}</td><td>${esc(l.libelle)}</td><td class="num">${moneyDev(l.montantUsd || 0, "USD")}</td><td class="num">${moneyDev(l.montantCdf || 0, "CDF")}</td><td class="num">${moneyDev(l.montantUsdN1 || 0, "USD")}</td><td class="num">${moneyDev(l.montantCdfN1 || 0, "CDF")}</td></tr>`
            : `<tr class="bilan-ligne"><td class="num">${esc(l.numero)} ${boutonInterroger("", l.numero)}</td><td>${esc(l.libelle)}</td><td class="num">${moneyDev(l.montantUsd || 0, "USD")}</td><td class="num">${moneyDev(l.montantCdf || 0, "CDF")}</td></tr>`
        )
        .join("");
      return posteRow + lignes;
    };
    const totalRow = (
      label: string,
      totalCdf: number,
      totalUsd: number,
      totalCdfN1?: number | null,
      totalUsdN1?: number | null
    ) =>
      cmp
        ? `<tr class="bilan-total"><td colspan="2"><strong>${esc(label)}</strong></td><td class="num"><strong>${moneyDev(totalUsd, "USD")}</strong></td><td class="num"><strong>${moneyDev(totalCdf, "CDF")}</strong></td><td class="num"><strong>${moneyDev(totalUsdN1 || 0, "USD")}</strong></td><td class="num"><strong>${moneyDev(totalCdfN1 || 0, "CDF")}</strong></td></tr>`
        : `<tr class="bilan-total"><td colspan="2"><strong>${esc(label)}</strong></td><td class="num"><strong>${moneyDev(totalUsd, "USD")}</strong></td><td class="num"><strong>${moneyDev(totalCdf, "CDF")}</strong></td></tr>`;
    const actifHtml = (b?.actif?.postes || []).map(renderPoste).join("");
    const passifHtml = (b?.passif?.postes || []).map(renderPoste).join("");
    const lignesEmplois = (er.lignesEmplois || [])
      .map(
        (l: { numero?: string; libelle?: string; montant?: number; montantCdf?: number; montantUsd?: number }) =>
          `<tr><td class="num">${esc(l.numero || "")}</td><td>${esc(l.libelle || "")}</td><td class="num">${moneyDev(l.montantUsd || 0, "USD")}</td><td class="num">${moneyDev(l.montantCdf ?? l.montant ?? 0, "CDF")}</td></tr>`
      )
      .join("");
    const lignesRessources = (er.lignesRessources || [])
      .map(
        (l: { numero?: string; libelle?: string; montant?: number; montantCdf?: number; montantUsd?: number }) =>
          `<tr><td class="num">${esc(l.numero || "")}</td><td>${esc(l.libelle || "")}</td><td class="num">${moneyDev(l.montantUsd || 0, "USD")}</td><td class="num">${moneyDev(l.montantCdf ?? l.montant ?? 0, "CDF")}</td></tr>`
      )
      .join("");
    const cdrN1 = (e as { cdrN1?: { charges: number; produits: number; resultat: number } | null }).cdrN1;
    const canExport =
      !user?.role ||
      user.role === "administrateur" ||
      user.role === "validateur" ||
      user.role === "saisie" ||
      user.role === "tresorerie" ||
      user.role === "consultation";
    const annexesHtml = (annexes?.items || [])
      .map(
        (a) =>
          `<tr><td class="num">${esc(a.code)}</td><td><strong>${esc(a.libelle)}</strong><br/><span class="page-sub">${esc(a.texte)}</span></td></tr>`
      )
      .join("");
    const formalHead = (titre: string, sous: string) => `
      <header class="etat-formel-head">
        <div class="etat-formel-brand">DINAC · Comptabilité OHADA SYCEBNL</div>
        <h3>${esc(titre)}</h3>
        <p class="page-sub">${esc(sous)}</p>
        <p><strong>${esc(b?.libelleEntite || "")}</strong>${b?.exercice ? ` · Exercice ${esc(b.exercice)}` : ""}${cmp && b?.exerciceN1 ? ` · comparatif ${esc(b.exerciceN1)}` : ""} · au ${esc(b?.date || "")}</p>
        <p class="etat-formel-usage">Document destiné à la consultation, au dépôt ou au contrôle.</p>
      </header>`;
    const formalFoot = `<footer class="etat-formel-foot">Généré par DINAC Comptable — référentiel OHADA SYCEBNL (EBNL) — ne constitue pas une certification externe.</footer>`;
    const ce = (e as {
      compteExploitation?: {
        totalCharges?: number;
        totalRessources?: number;
        soldeOperations?: number;
        totalChargesCdf?: number;
        totalChargesUsd?: number;
        totalRessourcesCdf?: number;
        totalRessourcesUsd?: number;
        soldeOperationsCdf?: number;
        soldeOperationsUsd?: number;
        equilibre?: boolean;
        totalChargesExclues?: number;
        lignesCharges?: { numero: string; libelle: string; montant: number; montantCdf?: number; montantUsd?: number }[];
        lignesRessources?: { numero: string; libelle: string; montant: number; montantCdf?: number; montantUsd?: number }[];
      };
    }).compteExploitation || {};
    const rt = (e as {
      recoTresorerie?: {
        lignes?: {
          numero: string;
          libelle: string;
          famille: string;
          ouverture: number;
          debits: number;
          credits: number;
          cloture: number;
          ouvertureCdf?: number;
          debitsCdf?: number;
          creditsCdf?: number;
          clotureCdf?: number;
          ouvertureUsd?: number;
          debitsUsd?: number;
          creditsUsd?: number;
          clotureUsd?: number;
        }[];
        totalOuverture?: number;
        totalDebits?: number;
        totalCredits?: number;
        totalCloture?: number;
        totalOuvertureCdf?: number;
        totalDebitsCdf?: number;
        totalCreditsCdf?: number;
        totalClotureCdf?: number;
        totalOuvertureUsd?: number;
        totalDebitsUsd?: number;
        totalCreditsUsd?: number;
        totalClotureUsd?: number;
        equilibreMouvements?: boolean;
        banques?: { cloture: number; clotureCdf?: number; clotureUsd?: number };
        caisse?: { cloture: number; clotureCdf?: number; clotureUsd?: number };
        mobile?: { cloture: number; clotureCdf?: number; clotureUsd?: number };
      };
    }).recoTresorerie || {};
    const eb = (e as {
      executionBudgetaire?: {
        lignes?: {
          code: string;
          libelle: string;
          compte_prefixe: string;
          axe_code?: string | null;
          previsionnel: number;
          previsionnelUsd?: number;
          realise: number;
          realiseUsd?: number;
          realisationUsd?: number;
          disponible?: number;
          disponibleUsd?: number;
          ecart: number;
          tauxExecution: number | null;
          tauxExecutionUsd?: number | null;
        }[];
        totalPrevisionnel?: number;
        totalPrevisionnelUsd?: number;
        totalRealise?: number;
        totalRealiseUsd?: number;
        totalEcart?: number;
        totalEcartUsd?: number;
        tauxGlobal?: number | null;
        tauxGlobalUsd?: number | null;
      };
    }).executionBudgetaire || {};
    const ceCharges = (ce.lignesCharges || [])
      .map(
        (l) =>
          `<tr><td class="num">${esc(l.numero)}</td><td>${esc(l.libelle)}</td><td class="num">${moneyDev(l.montantUsd || 0, "USD")}</td><td class="num">${moneyDev(l.montantCdf ?? l.montant, "CDF")}</td></tr>`
      )
      .join("");
    const ceRess = (ce.lignesRessources || [])
      .map(
        (l) =>
          `<tr><td class="num">${esc(l.numero)}</td><td>${esc(l.libelle)}</td><td class="num">${moneyDev(l.montantUsd || 0, "USD")}</td><td class="num">${moneyDev(l.montantCdf ?? l.montant, "CDF")}</td></tr>`
      )
      .join("");
    const rtRows = (rt.lignes || [])
      .map(
        (l) =>
          `<tr><td class="num">${esc(l.numero)}</td><td>${esc(l.libelle)}</td><td>${esc(l.famille)}</td><td class="num">${moneyCdfUsd(l.ouvertureCdf ?? l.ouverture, l.ouvertureUsd || 0)}</td><td class="num">${moneyCdfUsd(l.debitsCdf ?? l.debits, l.debitsUsd || 0)}</td><td class="num">${moneyCdfUsd(l.creditsCdf ?? l.credits, l.creditsUsd || 0)}</td><td class="num">${moneyCdfUsd(l.clotureCdf ?? l.cloture, l.clotureUsd || 0)}</td></tr>`
      )
      .join("");
    const ebRows = (eb.lignes || [])
      .map(
        (l) =>
          `<tr><td>${esc(l.code)}</td><td>${esc(l.libelle)}</td><td${typeLigneEnregistre(l) ? "" : ` style="color:#8b2e2e"`}>${esc(libelleTypeLigne(typeLigneEnregistre(l)))}</td><td>${esc(l.axe_code || "—")}</td><td class="num">${esc(l.compte_prefixe)}</td><td class="num">${moneyDev(l.previsionnelUsd || 0, "USD")}</td><td class="num">${moneyDev(l.previsionnel, "CDF")}</td><td class="num">${moneyDev((l as { engagementUsd?: number }).engagementUsd || 0, "USD")}</td><td class="num">${moneyDev((l as { engagementCdf?: number; engagement?: number }).engagementCdf ?? (l as { engagement?: number }).engagement ?? 0, "CDF")}</td><td class="num">${moneyDev(l.realisationUsd ?? l.realiseUsd ?? 0, "USD")}</td><td class="num">${moneyDev(l.realise, "CDF")}</td><td class="num">${moneyDev(l.disponibleUsd ?? ((l.previsionnelUsd || 0) - (l.realisationUsd ?? l.realiseUsd ?? 0)), "USD")}</td><td class="num">${moneyDev(l.disponible ?? (l.previsionnel - l.realise), "CDF")}</td><td class="num">${l.tauxExecutionUsd != null ? `${l.tauxExecutionUsd} %` : "—"}</td><td class="num">${l.tauxExecution != null ? `${l.tauxExecution} %` : "—"}</td></tr>`
      )
      .join("");
    return `<h2 class="no-print">États financiers · OHADA SYCEBNL</h2>
      <p class="page-sub no-print"><strong>Cinq états</strong> — emplois–ressources · exécution budgétaire · réconciliation trésorerie · bilan · compte d’exploitation${cmp ? " · comparatif N−1" : ""}. Filtres projet, fonds et bailleur, y compris N−1.</p>
      <div class="actions no-print">
        <button type="button" id="btn-etats-axes" class="secondary">Afficher</button>
        <button type="button" data-print="er">1. Emplois–ressources</button>
        <button type="button" class="secondary" data-print="budget">2. Exécution budgétaire</button>
        <button type="button" class="secondary" data-print="reco">3. Réco. trésorerie</button>
        <button type="button" class="secondary" data-print="bilan">4. Bilan</button>
        <button type="button" class="secondary" data-print="cexpl">5. Compte d’exploitation</button>
        ${canExport ? `<button type="button" class="secondary" data-exp="emplois-ressources">CSV ER</button>
        <button type="button" class="secondary" data-exp="execution-budgetaire">Export exécution CSV</button>
        <button type="button" class="secondary" data-exp="reco-tresorerie">CSV Réco</button>
        <button type="button" class="secondary" data-exp="bilan">CSV Bilan</button>
        <button type="button" class="secondary" data-exp="bilan-legal">CSV Bilan légal</button>
        <button type="button" class="secondary" data-exp="bilan-complet-cdf">CSV Bilan complet CDF</button>
        <button type="button" class="secondary" data-exp="bilan-complet-usd">CSV Bilan complet USD</button>
        <button type="button" class="secondary" data-exp="bilan-complet-deux">CSV Bilan complet USD et CDF</button>
        <button type="button" class="secondary" data-exp="compte-exploitation">CSV Exploitation</button>` : ""}
      </div>
      ${htmlFiltresAxes(s, "eta")}
      <section id="print-er" class="bilan-doc etat-print-block" data-print-doc="er">
        ${formalHead("1. Tableau emplois–ressources", "Emplois (cl. 6 + immo. cl. 2) / ressources. CDF et USD restent séparés.")}
        <div class="bilan-grid">
          <div>
            <h4>Emplois</h4>
            <table class="bilan-table"><thead><tr><th>N°</th><th>Compte</th><th class="num">USD</th><th class="num">CDF</th></tr></thead>
            <tbody>${lignesEmplois || `<tr><td colspan="4">Aucun emploi</td></tr>`}
            <tr class="bilan-total"><td colspan="2"><strong>Total emplois</strong></td><td class="num"><strong>${moneyDev(er.emploisUsd || 0, "USD")}</strong></td><td class="num"><strong>${moneyDev(er.emploisCdf ?? er.emplois, "CDF")}</strong></td></tr>
            </tbody></table>
          </div>
          <div>
            <h4>Ressources</h4>
            <table class="bilan-table"><thead><tr><th>N°</th><th>Compte</th><th class="num">USD</th><th class="num">CDF</th></tr></thead>
            <tbody>${lignesRessources || `<tr><td colspan="4">Aucune ressource</td></tr>`}
            <tr class="bilan-total"><td colspan="2"><strong>Total ressources</strong></td><td class="num"><strong>${moneyDev(er.ressourcesUsd || 0, "USD")}</strong></td><td class="num"><strong>${moneyDev(er.ressourcesCdf ?? er.ressources, "CDF")}</strong></td></tr>
            </tbody></table>
          </div>
        </div>
        <p style="margin-top:.5rem"><strong>Solde (ressources − emplois)</strong> : <span class="num">${moneyCdfUsd(er.soldeCdf ?? er.solde, er.soldeUsd || 0)}</span></p>
        ${formalFoot}
      </section>
      <section id="print-budget" class="bilan-doc etat-print-block" data-print-doc="budget">
        ${formalHead("2. Tableau d’exécution budgétaire", "Prévisionnel (Paramètres → Budget) vs réalisé.")}
        <p class="page-sub no-print">Sans lignes budget en cache : <button type="button" class="secondary nav-mod" data-mod="parametres-budget">charger le budget</button>.</p>
        <p class="page-sub">Chaque ligne indique Ressource ou Dépense. Budget USD puis CDF, sans conversion. L’exécution compare l’USD à part et le CDF à part.</p>
        <table class="bilan-table"><thead><tr><th>Code</th><th>Libellé</th><th>Type</th><th>Projet</th><th>Préfixe</th><th class="num">Prév. USD</th><th class="num">Prév. CDF</th><th class="num">Eng. USD</th><th class="num">Eng. CDF</th><th class="num">Réalisé USD</th><th class="num">Réalisé CDF</th><th class="num">Disponible USD</th><th class="num">Disponible CDF</th><th class="num">Exéc. USD %</th><th class="num">Exéc. CDF %</th></tr></thead>
        <tbody>${ebRows || `<tr><td colspan="15">Aucune ligne budgétaire</td></tr>`}
        <tr class="bilan-total"><td colspan="5"><strong>Totaux</strong></td><td class="num"><strong>${moneyDev(eb.totalPrevisionnelUsd || 0, "USD")}</strong></td><td class="num"><strong>${moneyDev(eb.totalPrevisionnel || 0, "CDF")}</strong></td><td class="num"><strong>${moneyDev((eb as { totalEngagementUsd?: number }).totalEngagementUsd || 0, "USD")}</strong></td><td class="num"><strong>${moneyDev((eb as { totalEngagement?: number }).totalEngagement || 0, "CDF")}</strong></td><td class="num"><strong>${moneyDev(eb.totalRealiseUsd || 0, "USD")}</strong></td><td class="num"><strong>${moneyDev(eb.totalRealise || 0, "CDF")}</strong></td><td class="num"><strong>${moneyDev((eb as { totalDisponibleUsd?: number }).totalDisponibleUsd || 0, "USD")}</strong></td><td class="num"><strong>${moneyDev((eb as { totalDisponible?: number }).totalDisponible || 0, "CDF")}</strong></td><td class="num"><strong>${eb.tauxGlobalUsd != null ? `${eb.tauxGlobalUsd} %` : "—"}</strong></td><td class="num"><strong>${eb.tauxGlobal != null ? `${eb.tauxGlobal} %` : "—"}</strong></td></tr>
        </tbody></table>
        ${formalFoot}
      </section>
      <section id="print-reco" class="bilan-doc etat-print-block" data-print-doc="reco">
        ${formalHead("3. Réconciliation de trésorerie", "Classe 5 — banques (52) / caisse (571) / mobile money (552). USD puis CDF.")}
        <p class="${rt.equilibreMouvements ? "ok-text" : "err"}">${rt.equilibreMouvements ? "Contrôle mouvements OK (ouverture + débits − crédits = clôture)" : "Écart sur le contrôle des mouvements"}</p>
        <p class="page-sub">Clôture banques ${moneyCdfUsd(rt.banques?.clotureCdf ?? rt.banques?.cloture ?? 0, rt.banques?.clotureUsd || 0)} · caisse ${moneyCdfUsd(rt.caisse?.clotureCdf ?? rt.caisse?.cloture ?? 0, rt.caisse?.clotureUsd || 0)} · mobile ${moneyCdfUsd(rt.mobile?.clotureCdf ?? rt.mobile?.cloture ?? 0, rt.mobile?.clotureUsd || 0)}</p>
        <table class="bilan-table"><thead><tr><th>N°</th><th>Compte</th><th>Famille</th><th class="num">Ouverture</th><th class="num">Débits</th><th class="num">Crédits</th><th class="num">Clôture</th></tr></thead>
        <tbody>${rtRows || `<tr><td colspan="7">Aucun mouvement classe 5</td></tr>`}
        <tr class="bilan-total"><td colspan="3"><strong>Totaux</strong></td><td class="num"><strong>${moneyCdfUsd(rt.totalOuvertureCdf ?? rt.totalOuverture ?? 0, rt.totalOuvertureUsd || 0)}</strong></td><td class="num"><strong>${moneyCdfUsd(rt.totalDebitsCdf ?? rt.totalDebits ?? 0, rt.totalDebitsUsd || 0)}</strong></td><td class="num"><strong>${moneyCdfUsd(rt.totalCreditsCdf ?? rt.totalCredits ?? 0, rt.totalCreditsUsd || 0)}</strong></td><td class="num"><strong>${moneyCdfUsd(rt.totalClotureCdf ?? rt.totalCloture ?? 0, rt.totalClotureUsd || 0)}</strong></td></tr>
        </tbody></table>
        ${formalFoot}
      </section>
      <section id="print-bilan" class="bilan-doc etat-print-block" data-print-doc="bilan">
        ${formalHead(b?.titre || "4. Bilan", `${b?.norme || "OHADA SYCEBNL (EBNL)"} — ${b?.sousTitre || ""}`)}
        <p class="${b?.equilibre ? "ok-text" : "err"}">${b?.equilibre ? "Bilan équilibré en unité monétaire légale" : `Écart actif/passif : ${moneyDev(b?.ecart || 0, "CDF")}`}</p>
        <p class="page-sub">Bilans observables USD puis CDF. Le bilan légal reste en francs : devise d’origine, puis contrevaleur.</p>
        <div class="bilan-grid">
          <div>
            <h4>ACTIF — observable USD | CDF</h4>
            <table class="bilan-table"><thead><tr>${headCols}</tr></thead>
            <tbody>${actifHtml || `<tr><td colspan="${colSpan}">Aucun solde actif</td></tr>`}
            ${totalRow("Total actif", b?.actif?.totalCdf || 0, b?.actif?.totalUsd || 0, b?.actif?.totalCdfN1, b?.actif?.totalUsdN1)}
            </tbody></table>
          </div>
          <div>
            <h4>PASSIF — observable USD | CDF</h4>
            <table class="bilan-table"><thead><tr>${headCols}</tr></thead>
            <tbody>${passifHtml || `<tr><td colspan="${colSpan}">Aucun solde passif</td></tr>`}
            ${totalRow("Total passif", b?.passif?.totalCdf || 0, b?.passif?.totalUsd || 0, b?.passif?.totalCdfN1, b?.passif?.totalUsdN1)}
            </tbody></table>
          </div>
        </div>
        <h4>Bilan légal en francs</h4>
        <p class="page-sub">Chaque ligne montre d’abord la devise réellement utilisée, USD puis CDF, puis la contrevaleur en francs.</p>
        <div class="bilan-grid">
          <div>
            <h4>ACTIF légal</h4>
            <table class="bilan-table"><thead><tr><th>N°</th><th>Poste / compte</th><th class="num">USD d’origine</th><th class="num">CDF d’origine</th><th class="num">Contrevaleur francs</th></tr></thead>
            <tbody>${(b?.actif?.postes || [])
              .map((p) => {
                const tete = `<tr class="bilan-poste"><td colspan="2"><strong>${esc(p.libelle)}</strong></td><td class="num"><strong>${moneyDev(p.montantUsd || 0, "USD")}</strong></td><td class="num"><strong>${moneyDev(p.montantCdf || 0, "CDF")}</strong></td><td class="num"><strong>${moneyDev((p as { montant?: number }).montant || 0, "CDF")}</strong></td></tr>`;
                const lignes = (p.lignes || [])
                  .map((l) => `<tr class="bilan-ligne"><td class="num">${esc(l.numero)}</td><td>${esc(l.libelle)}</td><td class="num">${moneyDev(l.montantUsd || 0, "USD")}</td><td class="num">${moneyDev(l.montantCdf || 0, "CDF")}</td><td class="num">${moneyDev((l as { montant?: number }).montant || 0, "CDF")}</td></tr>`)
                  .join("");
                return tete + lignes;
              })
              .join("")}
            <tr class="bilan-total"><td colspan="2"><strong>Total actif</strong></td><td class="num"><strong>${moneyDev(b?.actif?.totalUsd || 0, "USD")}</strong></td><td class="num"><strong>${moneyDev(b?.actif?.totalCdf || 0, "CDF")}</strong></td><td class="num"><strong>${moneyDev(b?.actif?.total || 0, "CDF")}</strong></td></tr>
            </tbody></table>
          </div>
          <div>
            <h4>PASSIF légal</h4>
            <table class="bilan-table"><thead><tr><th>N°</th><th>Poste / compte</th><th class="num">USD d’origine</th><th class="num">CDF d’origine</th><th class="num">Contrevaleur francs</th></tr></thead>
            <tbody>${(b?.passif?.postes || [])
              .map((p) => {
                const tete = `<tr class="bilan-poste"><td colspan="2"><strong>${esc(p.libelle)}</strong></td><td class="num"><strong>${moneyDev(p.montantUsd || 0, "USD")}</strong></td><td class="num"><strong>${moneyDev(p.montantCdf || 0, "CDF")}</strong></td><td class="num"><strong>${moneyDev((p as { montant?: number }).montant || 0, "CDF")}</strong></td></tr>`;
                const lignes = (p.lignes || [])
                  .map((l) => `<tr class="bilan-ligne"><td class="num">${esc(l.numero)}</td><td>${esc(l.libelle)}</td><td class="num">${moneyDev(l.montantUsd || 0, "USD")}</td><td class="num">${moneyDev(l.montantCdf || 0, "CDF")}</td><td class="num">${moneyDev((l as { montant?: number }).montant || 0, "CDF")}</td></tr>`)
                  .join("");
                return tete + lignes;
              })
              .join("")}
            <tr class="bilan-total"><td colspan="2"><strong>Total passif</strong></td><td class="num"><strong>${moneyDev(b?.passif?.totalUsd || 0, "USD")}</strong></td><td class="num"><strong>${moneyDev(b?.passif?.totalCdf || 0, "CDF")}</strong></td><td class="num"><strong>${moneyDev(b?.passif?.total || 0, "CDF")}</strong></td></tr>
            </tbody></table>
          </div>
        </div>
        ${formalFoot}
      </section>
      <section id="print-cexpl" class="bilan-doc etat-print-block" data-print-doc="cexpl">
        ${formalHead("5. Compte d’exploitation", "Charges hors amort. / dépréc. (68x–69x) + ressources — solde opérations attendu = 0.")}
        <p class="${ce.equilibre ? "ok-text" : "err"}">${ce.equilibre ? "Solde des opérations = 0 en CDF et en USD" : `Solde opérations : ${moneyCdfUsd(ce.soldeOperationsCdf ?? ce.soldeOperations ?? 0, ce.soldeOperationsUsd || 0)}`}${ce.totalChargesExclues ? ` · exclus amort./dépréc. ${moneyDev(ce.totalChargesExclues, "CDF")}` : ""}</p>
        <div class="bilan-grid">
          <div>
            <h4>Charges (hors amort.)</h4>
            <table class="bilan-table"><thead><tr><th>N°</th><th>Compte</th><th class="num">USD</th><th class="num">CDF</th></tr></thead>
            <tbody>${ceCharges || `<tr><td colspan="4">Aucune charge</td></tr>`}
            <tr class="bilan-total"><td colspan="2"><strong>Total</strong></td><td class="num"><strong>${moneyDev(ce.totalChargesUsd || 0, "USD")}</strong></td><td class="num"><strong>${moneyDev(ce.totalChargesCdf ?? ce.totalCharges ?? 0, "CDF")}</strong></td></tr>
            </tbody></table>
          </div>
          <div>
            <h4>Ressources</h4>
            <table class="bilan-table"><thead><tr><th>N°</th><th>Compte</th><th class="num">USD</th><th class="num">CDF</th></tr></thead>
            <tbody>${ceRess || `<tr><td colspan="4">Aucune ressource</td></tr>`}
            <tr class="bilan-total"><td colspan="2"><strong>Total</strong></td><td class="num"><strong>${moneyDev(ce.totalRessourcesUsd || 0, "USD")}</strong></td><td class="num"><strong>${moneyDev(ce.totalRessourcesCdf ?? ce.totalRessources ?? 0, "CDF")}</strong></td></tr>
            </tbody></table>
          </div>
        </div>
        ${formalFoot}
      </section>
      <section id="print-cdr" class="bilan-doc etat-print-block" data-print-doc="cdr">
        ${formalHead("Compte de résultat (CDR) — complémentaire", "Charges (classe 6) et produits (classe 7). CDF et USD restent séparés.")}
        <table class="bilan-table"><thead><tr><th>Libellé</th><th class="num">USD</th><th class="num">CDF</th>${cmp ? `<th class="num">N−1</th><th class="num">Var.</th>` : ""}</tr></thead>
        <tbody>
          <tr><td>Total charges (cl. 6)</td><td class="num">${moneyDev((e as { chargesUsd?: number }).chargesUsd ?? b?.totalChargesUsd ?? 0, "USD")}</td><td class="num">${moneyDev((e as { chargesCdf?: number }).chargesCdf ?? b?.totalChargesCdf ?? e.charges, "CDF")}</td>${cmp ? `<td class="num">${money(cdrN1?.charges || 0)}</td><td class="num">${money(e.charges - (cdrN1?.charges || 0))}</td>` : ""}</tr>
          <tr><td>Total produits (cl. 7)</td><td class="num">${moneyDev((e as { produitsUsd?: number }).produitsUsd ?? b?.totalProduitsUsd ?? 0, "USD")}</td><td class="num">${moneyDev((e as { produitsCdf?: number }).produitsCdf ?? b?.totalProduitsCdf ?? e.produits, "CDF")}</td>${cmp ? `<td class="num">${money(cdrN1?.produits || 0)}</td><td class="num">${money(e.produits - (cdrN1?.produits || 0))}</td>` : ""}</tr>
          <tr class="bilan-total"><td><strong>Résultat net (CDR)</strong></td><td class="num"><strong>${moneyDev((e as { resultatUsd?: number }).resultatUsd ?? b?.resultatUsd ?? 0, "USD")}</strong></td><td class="num"><strong>${moneyDev((e as { resultatCdf?: number }).resultatCdf ?? b?.resultatCdf ?? e.resultat, "CDF")}</strong></td>${cmp ? `<td class="num"><strong>${money(cdrN1?.resultat || 0)}</strong></td><td class="num"><strong>${money(e.resultat - (cdrN1?.resultat || 0))}</strong></td>` : ""}</tr>
        </tbody></table>
        ${formalFoot}
      </section>
      <section id="print-annexes" class="bilan-doc etat-print-block" data-print-doc="annexes">
        ${formalHead(annexes?.titre || "Annexes / notes OHADA SYCEBNL", "Notes minimales utiles au dépôt / contrôle.")}
        <table class="bilan-table"><thead><tr><th>Réf.</th><th>Note</th></tr></thead>
        <tbody>${annexesHtml || `<tr><td colspan="2">Aucune annexe</td></tr>`}</tbody></table>
        ${formalFoot}
      </section>`;
  }

  if (moduleId === "utilisateurs") {
    const roles = [
      ["administrateur", "Ordonnateur", "Pilotage + utilisateurs (plafond 5)"],
      ["validateur", "Validateur", "Plan, états, saisie, banque"],
      ["saisie", "Préparateur", "Écritures, tiers, RH préparation"],
      ["tresorerie", "Vérificateur", "Rapprochement / pointage"],
      ["consultation", "Lecteur", "Consultation + exports"],
    ];
    return `<h2>Droits / utilisateurs · SYCEBNL</h2>
      <p class="page-sub">Session locale : <strong>${esc(user?.nomComplet || "")}</strong> · <strong>${esc(ROLE_LABELS[user?.role || ""] || user?.role || "")}</strong> (${esc(user?.role || "")})</p>
      <p>Exercice ouvert : ${esc(exerciceCourant()?.libelle || exerciceCourant()?.code || "—")}</p>
      <table class="bilan-table"><thead><tr><th>Clé</th><th>Libellé métier</th><th>Périmètre</th></tr></thead>
      <tbody>${roles.map(([k, l, p]) =>
        `<tr${k === user?.role ? ' class="bilan-poste"' : ""}><td>${esc(k)}</td><td>${esc(l)}</td><td>${esc(p)}</td></tr>`
      ).join("")}</tbody></table>
      <p class="hint">Création / changement de rôle des 5 comptes nominatifs : <a href="https://dinac.stickrdc.cd/utilisateurs" target="_blank" rel="noreferrer">dinac.stickrdc.cd/utilisateurs</a> (Ordonnateur). Le desktop applique le rôle de la session.</p>
      <h3>Droits par journal</h3>
      <p class="page-sub">Journaux ouverts à votre compte. Sans restriction, Entrées, Sorties, Opérations internes et Opérations diverses restent ouverts. L’ordonnateur pose les droits sur le web.</p>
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
    const rows = (s.audit || []).slice(0, 120);
    return `<h2>Traçabilité · audit</h2>
      <p class="page-sub">Journal d’audit local (sync cloud pour l’historique serveur).</p>
      <div class="actions no-print"><button type="button" class="secondary" data-print-doc="audit">Imprimer / PDF</button></div>
      <section id="print-audit" class="bilan-doc etat-print-block" data-print-doc="audit">
        <header class="etat-formel-head">
          <div class="etat-formel-brand">DINAC · Traçabilité</div>
          <h3>Journal d’audit</h3>
        </header>
        <table class="bilan-table"><thead><tr><th>Quand</th><th>Action</th><th>Entité</th><th>Détail</th></tr></thead>
        <tbody>${rows.map((a: { cree_le: string; action: string; entite: string; detail?: unknown }) =>
          `<tr><td>${esc(String(a.cree_le).slice(0, 19))}</td><td>${esc(a.action)}</td><td>${esc(a.entite)}</td><td>${esc(typeof a.detail === "string" ? a.detail : a.detail ? JSON.stringify(a.detail).slice(0, 80) : "—")}</td></tr>`
        ).join("") || "<tr><td colspan=4>Aucun audit en cache — sync online.</td></tr>"}</tbody></table>
        <footer class="etat-formel-foot">DINAC Comptable — audit SYCEBNL</footer>
      </section>`;
  }

  if (moduleId === "export") {
    return `<h2>Export local</h2>
      <p class="page-sub">Exports étiquetés OHADA SYCEBNL — cinq états + balance.</p>
      <div class="actions">
        <button type="button" data-exp="emplois-ressources">Emplois–ressources CSV</button>
        <button type="button" data-exp="execution-budgetaire" class="secondary">Export exécution CSV</button>
        <button type="button" data-exp="reco-tresorerie" class="secondary">Réco. trésorerie CSV</button>
        <button type="button" data-exp="bilan" class="secondary">Bilan CSV</button>
        <button type="button" data-exp="bilan-legal" class="secondary">Bilan légal CSV</button>
        <button type="button" data-exp="bilan-complet-cdf" class="secondary">Bilan complet CDF</button>
        <button type="button" data-exp="bilan-complet-usd" class="secondary">Bilan complet USD</button>
        <button type="button" data-exp="bilan-complet-deux" class="secondary">Bilan complet USD et CDF</button>
        <button type="button" data-exp="compte-exploitation" class="secondary">Compte d’exploitation CSV</button>
        <button type="button" data-exp="cdr" class="secondary">CDR CSV</button>
        <button type="button" data-exp="balance" class="secondary">Balance CSV</button>
        <button type="button" data-exp="comptes" class="secondary">Comptes CSV</button>
        <button type="button" data-exp="ecritures" class="secondary">Écritures CSV</button>
      </div>
      ${htmlFiltresAxes(s, "exp")}
      <p class="hint">Les exports de balance et d’états suivent ces filtres. Comptes et écritures restent complets.</p>
      <pre id="export-out" class="hint" style="white-space:pre-wrap;max-height:320px;overflow:auto"></pre>`;
  }

  if (moduleId === "aide") {
    const role = user?.role || "";
    const guidesHtml = Object.keys(ROLE_GUIDES)
      .map((k) => {
        const g = ROLE_GUIDES[k];
        const mine = k === role;
        return `<article class="role-card${mine ? " bilan-poste" : ""}">
          <h3>${esc(ROLE_LABELS[k] || k)} <span class="badge">${esc(k)}</span>${mine ? " · vous" : ""}</h3>
          <p>${esc(g.resume)}</p>
          <div class="role-cols">
            <div><strong>Peut</strong><ul>${g.peut.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
            <div><strong>Ne peut pas</strong><ul>${g.nePeutPas.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
          </div>
        </article>`;
      })
      .join("");
    return `<h2>Guide / FAQ</h2>
      <p class="page-sub">Parcours DINAC — saisie, sync, rôles, états. Pas d’assistant IA : réponses figées et sourcées.</p>
      <div class="panel">
        <h3>1. Saisie d’une écriture</h3>
        <ol>
          <li>Ouvrir <strong>Saisie des écritures</strong> (rôles Ordonnateur, Validateur, Préparateur). Choisir le journal réel. Un journal créé ensuite apparaît seul.</li>
          <li>Choisir journal, date, libellé ; une seule somme avec compte à débiter et contrepartie.</li>
          <li>Conversion USD/CDF au <strong>taux d’achat</strong> fixé par l’Ordonnateur (lecture seule à la saisie).</li>
          <li>Enregistrer → file sync locale ; envoi auto dès que vous êtes connecté.</li>
        </ol>
      </div>
      <div class="panel">
        <h3>2. Synchronisation (online / hors ligne)</h3>
        <ul>
          <li>Premier login : Internet obligatoire pour valider le compte.</li>
          <li>Ensuite : travail hors ligne sur le cache local.</li>
          <li>Sync <strong>automatique</strong> au retour du réseau (pas de bouton Synchroniser).</li>
          <li>Sans réseau : export jour (Fichier → Exporter le jour) pour un collègue qui importera puis synchronisera.</li>
          <li>Les droits de rôle s’appliquent aussi hors ligne : une action refusée reste refusée avant le sync.</li>
        </ul>
      </div>
      <div class="panel">
        <h3>3. Rôles (5 comptes nominatifs)</h3>
        <div class="role-guides">${guidesHtml}</div>
      </div>
      <div class="panel">
        <h3>4. États financiers SYCEBNL</h3>
        <ol>
          <li>Emplois–ressources</li>
          <li>Exécution budgétaire (besoin du budget prévisionnel)</li>
          <li>Réconciliation de trésorerie (classe 5)</li>
          <li>Bilan</li>
          <li>Compte d’exploitation (hors amort. / dépréc. ; solde opérations = 0)</li>
        </ol>
        <p class="hint">Menu <strong>États financiers</strong> · impression / PDF · exports CSV dans <strong>Export</strong>.</p>
      </div>
      <p class="hint">Guide web : <a href="https://dinac.stickrdc.cd/aide" target="_blank" rel="noreferrer">dinac.stickrdc.cd/aide</a></p>`;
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
    return htmlLettrageComptes(
      s,
      lettrageCompteId,
      lettrageCompteProposition,
      canWriteMetier(user?.role),
      esc,
      moneyDev,
      journalLibelleAvecCode
    );
  }

  if (moduleId === "cloture-exercice") {
    const etat = clotureCache || {};
    const exercice = (etat.exercice || {}) as { libelle?: string; code?: string; journauxClotures?: boolean };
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
      <p class="page-sub">Réévaluer les devises, clôturer les journaux, préparer les reports à-nouveaux, puis ouvrir l’exercice suivant. Chaque report garde le projet d’origine. CDF et USD restent séparés. Rien n’est enregistré tant que la phrase demandée n’est pas recopiée.</p>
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
        }</strong></p>
        ${
          pieces.length === 0
            ? `<p>Pièces : toutes équilibrées dans chaque devise.</p>`
            : `<p>Pièces non équilibrées : <strong>${pieces.length}</strong></p>
        <table><thead><tr><th>Pièce</th><th>Journal</th><th>Date</th><th>Écart USD</th><th>Écart CDF</th></tr></thead>
        <tbody>${pieces
          .map(
            (p) =>
              `<tr><td>${esc(p.piece || "")}</td><td>${esc(p.journal || "")}</td><td>${esc(p.date || "")}</td><td>${moneyDev(Number(p.ecartUsd || 0), "USD")}</td><td>${moneyDev(Number(p.ecartCdf || 0), "CDF")}</td></tr>`
          )
          .join("")}</tbody></table>`
        }
        <p>Lettrage des tiers : <strong>${
          lettrageTiers.length === 0
            ? "aucun mouvement de tiers non lettré"
            : `${lettrageTiers.length} compte(s) avec des mouvements non lettrés`
        }</strong></p>
        ${
          lettrageTiers.length
            ? `<table><thead><tr><th>Compte</th><th>Libellé</th><th>Mouvements non lettrés</th></tr></thead>
        <tbody>${lettrageTiers
          .map(
            (c) =>
              `<tr><td>${esc(c.numero || "")}</td><td>${esc(c.libelle || "")}</td><td>${Number(c.mouvements || 0)}</td></tr>`
          )
          .join("")}</tbody></table>`
            : ""
        }`;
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
      <table><thead><tr><th>Compte</th><th>Libellé</th><th>Projet</th><th>Solde USD</th><th>Contrevaleur enregistrée</th><th>Contrevaleur de clôture</th><th>Écart CDF</th></tr></thead>
      <tbody>${
        (reevaluation.lignes || [])
          .map(
            (l) =>
              `<tr><td>${esc(l.numero || "")}</td><td>${esc(l.libelle || "")}</td><td>${esc(l.projetCode || "—")}</td><td>${esc(soldeUsd(Number(l.soldeUsd || 0)))}</td><td>${moneyDev(Number(l.contrevaleurEnregistree || 0), "CDF")}</td><td>${moneyDev(Number(l.contrevaleurCloture || 0), "CDF")}</td><td>${moneyDev(Number(l.ecartCdf || 0), "CDF")}</td></tr>`
          )
          .join("") || `<tr><td colspan="7">Aucun solde USD de bilan.</td></tr>`
      }</tbody></table>
      <h3>Reports à-nouveaux</h3>
      <p>Résultat : <strong>${moneyDev(Number(assistant.resultatUsd || 0), "USD")}</strong> · <strong>${moneyDev(Number(assistant.resultatCdf || 0), "CDF")}</strong></p>
      <p>${assistant.pret ? "Reports prêts. Rien n’est encore écrit dans les livres." : "Reports à relire."}</p>
      <table><thead><tr><th>Compte</th><th>Libellé</th><th>Devise</th><th>Projet</th><th>Débit</th><th>Crédit</th></tr></thead>
      <tbody>${
        (assistant.lignesBilan || [])
          .map(
            (l) =>
              `<tr><td>${esc(l.numero || "")}</td><td>${esc(l.libelle || "")}</td><td>${esc(l.devise || "")}</td><td>${esc(l.projetCode || "—")}</td><td>${moneyDev(Number(l.debit || 0), l.devise || "CDF")}</td><td>${moneyDev(Number(l.credit || 0), l.devise || "CDF")}</td></tr>`
          )
          .join("") || `<tr><td colspan="6">Aucun report à préparer.</td></tr>`
      }</tbody></table>
      ${
        canWriteComptes(user?.role)
          ? `<form id="f-cloture-journaux" class="grid-2">
              <div><label>Phrase de confirmation</label><input name="confirmation" autocomplete="off"/></div>
              <div style="display:flex;align-items:flex-end"><button type="submit">Clôturer les journaux</button></div>
            </form>`
          : `<p class="hint">Consultation seule.</p>`
      }`;
  }

  if (moduleId === "saisie-assistee-brouillard") {
    const brouillard = (assisteeCache?.brouillard || []) as { id?: string; libelle?: string; date_ecriture?: string; journal_code?: string; motif_absence?: string | null; piece_jointe_nom?: string | null }[];
    const modeles = (assisteeCache?.modeles || []) as { code?: string; libelle?: string; journal_code?: string }[];
    const abonnements = (assisteeCache?.abonnements || []) as { libelle?: string; periodicite?: string }[];
    return `<h2>Saisie des écritures</h2>
      <p class="page-sub">Brouillard, modèles et abonnements. Une pièce n’entre dans les livres qu’après validation. CDF et USD s’équilibrent chacun, sans conversion. Au brouillard, une pièce jointe ou un motif d’absence accompagne la pièce. Une extourne se prépare sur le web et n’entre dans les livres qu’après validation.</p>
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
      <p class="hint">La validation d’une pièce se fait sur le web, pièce par pièce. Cet écran ne l’enregistre pas tout seul.</p>`;
  }

  return "";
}

function findCompteDoublon(numero: string) {
  const n = numero.trim().toLowerCase();
  if (!n || !snap?.comptes) return null;
  return (
    snap.comptes.find(
      (c: { numero?: string }) => String(c.numero || "").trim().toLowerCase() === n
    ) || null
  );
}

function bindCompteNumeroCheck() {
  const input = document.getElementById("compte-numero") as HTMLInputElement | null;
  const btn = document.getElementById("btn-add-compte") as HTMLButtonElement | null;
  const hint = document.getElementById("compte-dup-hint");
  if (!input || !btn || !hint) return;

  const refreshDup = () => {
    const dup = findCompteDoublon(input.value);
    if (dup) {
      const lib = (dup as { libelle?: string }).libelle || "";
      hint.textContent = `Numéro de compte déjà utilisé${lib ? ` — ${lib}` : ""}.`;
      hint.hidden = false;
      btn.disabled = true;
    } else {
      hint.textContent = "";
      hint.hidden = true;
      btn.disabled = !input.value.trim();
    }
  };

  input.addEventListener("input", refreshDup);
  input.addEventListener("blur", refreshDup);
  refreshDup();
}

async function syncCompteAfterLocal(okMessage: string) {
  message = okMessage;
  await refreshSnap();
  if (online) {
    const pushed = await window.dinac.push();
    if (!pushed.ok) {
      error = pushed.erreur || "Sync push échoué — changement gardé en local.";
      render();
      return;
    }
    const rejected = (pushed.rejected || []) as { message?: string }[];
    if (rejected.length) {
      error =
        rejected[0]?.message ||
        "Changement local OK, mais le serveur a refusé la sync.";
      render();
      return;
    }
    await doSync(false, false);
  }
  render();
  const okHint = document.getElementById("compte-ok-hint");
  if (okHint && message) {
    okHint.textContent = message;
    okHint.hidden = false;
  }
}

function bindPlanGestes() {
  document.getElementById("filtre-liste-plan")?.addEventListener("change", (ev) => {
    const v = (ev.target as HTMLSelectElement).value;
    if (v === "actifs" || v === "sommeil" || v === "tous") filtreListePlan = v;
    render();
  });
  const atteindre = () => {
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
    if (!trouve) error = "Aucun compte de ce nom ni de ce numéro.";
    else error = "";
    render();
  };
  document.getElementById("btn-atteindre-compte")?.addEventListener("click", atteindre);
  document.getElementById("atteindre-compte")?.addEventListener("keydown", (ev) => {
    if ((ev as KeyboardEvent).key === "Enter") {
      ev.preventDefault();
      atteindre();
    }
  });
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
    btn.addEventListener("click", async () => {
      const idAttr = (btn as HTMLElement).getAttribute("data-id") || "";
      const numero = (btn as HTMLElement).getAttribute("data-numero") || "";
      const compte =
        (snap?.comptes || []).find((c: { id: string; numero?: string }) => c.id === idAttr) ||
        (snap?.comptes || []).find((c: { id: string; numero?: string }) => c.numero === numero);
      if (!compte) return;
      glCompteId = compte.id;
      glSortieHtml = "";
      moduleId = "grand-livre";
      render();
      document.getElementById("btn-gl")?.dispatchEvent(new Event("click"));
    });
  });
}

function bindCompteRowActions() {
  document.querySelectorAll(".btn-edit-compte").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = (btn as HTMLElement).getAttribute("data-id") || "";
      const current =
        (btn as HTMLElement).getAttribute("data-libelle") || "";
      const next = window.prompt("Nouveau libellé du compte :", current);
      if (next == null) return;
      const libelle = next.trim();
      if (!libelle) {
        error = "Libellé requis.";
        render();
        return;
      }
      error = "";
      try {
        await window.dinac.updateCompteLocal({ id, libelle });
        await syncCompteAfterLocal(`Compte modifié — « ${libelle} ».`);
      } catch (e) {
        error = e instanceof Error ? e.message : "Modification impossible.";
        render();
      }
    });
  });

  document.querySelectorAll(".btn-del-compte").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = (btn as HTMLElement).getAttribute("data-id") || "";
      const numero = (btn as HTMLElement).getAttribute("data-numero") || "";
      if (
        !window.confirm(
          `Supprimer le compte ${numero} ?\nSans mouvement → suppression.\nAvec mouvement → désactivation.`
        )
      ) {
        return;
      }
      error = "";
      try {
        const res = await window.dinac.deleteCompteLocal({ id });
        await syncCompteAfterLocal(
          res.message ||
            (res.mode === "deactivate"
              ? `Compte ${numero} désactivé (mouvements existants).`
              : `Compte ${numero} supprimé.`)
        );
      } catch (e) {
        error = e instanceof Error ? e.message : "Suppression impossible.";
        render();
      }
    });
  });
}

function contexteComplementDesktop() {
  const s = snap || ({} as NonNullable<typeof snap>);
  const b =
    (s as {
      budget?: {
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
    }).budget || {};
  const axes = ((s as { axes?: { id: string; code: string; libelle: string; type_axe: string }[] }).axes || []);
  return {
    lignes: b.lignes || [],
    parts: Array.isArray(b.parts) ? b.parts : [],
    bailleurs: axes.filter((a) => a.type_axe === "bailleur"),
    liens: liensConnus((s as { projet_bailleurs?: unknown }).projet_bailleurs) || [],
    exercice: String(b.exercice?.code || exerciceCourant()?.code || ""),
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
  const ctx = contexteComplementDesktop();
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
  if (!canWriteBudget(user?.role) || !online || !window.dinac.apiRequest) return;
  complementSaisie = saisieComplementDepuisDom();
  const ctx = contexteComplementDesktop();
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
  const res = await window.dinac.apiRequest({
    method: "POST",
    path: "/api/budget",
    body: {
      action: "parts_bailleurs",
      exercice: ctx.exercice,
      projetId: complementProjetId,
      parts: prep.parts,
    },
  });
  if (!res.ok) {
    complementErr = res.erreur || "Les parts n’ont pas été enregistrées.";
    render();
    return;
  }
  complementMsg =
    "Montants enregistrés. Seul le dernier bailleur reçoit le reste. Les pourcentages restent un affichage.";
  complementSaisie = {};
  await refreshBudgetFromApi();
  render();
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
      const devise = (input.getAttribute("data-part-devise") || "CDF") as DevisePart;
      complementMsg = "";
      majResteComplement(devise === "USD" ? "USD" : "CDF");
    });
    input.addEventListener("blur", () => {
      const devise = input.getAttribute("data-part-devise") === "USD" ? "USD" : "CDF";
      void enregistrerPartsComplement(devise);
    });
  });
}

function bindModuleEvents() {
  bindPlanGestes();
  const fCompte = document.getElementById("f-compte");
  if (fCompte) {
    bindCompteNumeroCheck();
    bindCompteRowActions();
    fCompte.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (actionBusy) return;
      const form = fCompte as HTMLFormElement;
      const fd = new FormData(form);
      const numero = String(fd.get("numero") || "").trim();
      const libelle = String(fd.get("libelle") || "").trim();
      const classe = Number(fd.get("classe"));
      const type_compte = String(fd.get("type_compte") || "").trim();
      const sens_solde = String(fd.get("sens_solde") || "").trim();
      const devise = String(fd.get("devise") || "CDF").trim().toUpperCase();
      error = "";
      message = "";
      if (!numero || !libelle || !classe || !type_compte || !sens_solde) {
        error = "Champs incomplets pour le nouveau compte.";
        render();
        return;
      }
      const dup = findCompteDoublon(numero);
      if (dup) {
        error = `Numéro de compte déjà utilisé${
          (dup as { libelle?: string }).libelle
            ? ` — ${(dup as { libelle?: string }).libelle}`
            : ""
        }.`;
        render();
        return;
      }
      actionBusy = true;
      const btn = document.getElementById("btn-add-compte") as HTMLButtonElement | null;
      if (btn) {
        btn.disabled = true;
        btn.textContent = "Ajout…";
      }
      try {
        const created = await window.dinac.createCompteLocal({
          numero,
          libelle,
          classe,
          type_compte,
          sens_solde,
          devise: devise === "USD" ? "USD" : "CDF",
        });
        if (!created?.record?.id) {
          error = "Création locale refusée.";
          render();
          return;
        }
        await syncCompteAfterLocal(
          online
            ? `Compte ${numero} « ${libelle} » ajouté et synchronisé.`
            : `Compte ${numero} « ${libelle} » ajouté avec succès.`
        );
      } catch (e) {
        error = e instanceof Error ? e.message : "Création compte impossible.";
        render();
      } finally {
        actionBusy = false;
      }
    });
  }

  const fEcr = document.getElementById("f-ecriture");
  if (fEcr) {
    const round2 = (n: number) => Math.round(Number(n || 0) * 100) / 100;
    const montantInput = document.getElementById("montant") as HTMLInputElement | null;
    const eqHint = document.getElementById("eq-hint");
    const deviseSel = document.getElementById("devise-saisie") as HTMLSelectElement | null;
    const refreshEq = () => {
      if (!eqHint || !montantInput) return;
      const m = round2(Number(montantInput.value || 0));
      const ds = String(deviseSel?.value || "USD").toUpperCase() === "USD" ? "USD" : "CDF";
      if (!(m > 0)) {
        eqHint.textContent = "Débit = crédit dans la devise choisie.";
        return;
      }
      eqHint.textContent = `Débit ${m.toFixed(2)} ${ds} · crédit ${m.toFixed(2)} ${ds} · sans conversion`;
    };
    [montantInput, deviseSel].forEach((el) => {
      el?.addEventListener("input", refreshEq);
      el?.addEventListener("change", refreshEq);
    });
    refreshEq();
    fEcr.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (actionBusy) return;
      const submitter = (ev as SubmitEvent).submitter as HTMLButtonElement | null;
      const versLivres =
        canEcrireDirectement(user?.role) && submitter?.id === "btn-livres-ecriture";
      const fd = new FormData(fEcr as HTMLFormElement);
      const projetSaisi = String(fd.get("axeProjetId") || "");
      const bailleurSaisi = String(fd.get("axeBailleurId") || "");
      const liensSaisie = liensConnus((snap as { projet_bailleurs?: unknown } | null)?.projet_bailleurs);
      if (liensSaisie && projetSaisi && bailleursPourProjet(((snap as { axes?: { id: string; code: string; libelle: string; type_axe: string; actif?: boolean }[] } | null)?.axes || []), liensSaisie, projetSaisi).length === 0) {
        error = messageProjetSansBailleur();
        render();
        return;
      }
      if (!bailleurSaisi) {
        error = "Le bailleur du projet est obligatoire sur chaque écriture.";
        render();
        return;
      }
      const compteDebit = idCompteDepuisSaisie((document.getElementById("c1") as HTMLInputElement).value);
      const compteCredit = idCompteDepuisSaisie((document.getElementById("c2") as HTMLInputElement).value);
      const montant = round2(
        Number((document.getElementById("montant") as HTMLInputElement).value || 0)
      );
      const deviseSaisie =
        String((document.getElementById("devise-saisie") as HTMLSelectElement).value || "USD").toUpperCase() === "USD"
          ? "USD"
          : "CDF";
      const tauxUsdCdf = Number(
        (document.getElementById("taux-usd-cdf") as HTMLInputElement | null)?.value || 0
      );
      if (!compteDebit || !compteCredit) {
        error = "Choisir le compte à débiter et le compte à créditer.";
        render();
        return;
      }
      if (compteDebit === compteCredit) {
        error = "La contrepartie doit être un compte différent.";
        render();
        return;
      }
      if (!(montant > 0)) {
        error = "Saisir une somme supérieure à zéro.";
        render();
        return;
      }
      const montantDebit = montant;
      const montantCredit = montant;
      const deviseDebit = deviseSaisie;
      const deviseCredit = deviseSaisie;
      const tauxCdfDebit = deviseSaisie === "USD" && tauxUsdCdf > 0 ? tauxUsdCdf : 1;
      const tauxCdfCredit = tauxCdfDebit;
      actionBusy = true;
      const saveBtn = document.getElementById("btn-save-ecriture") as HTMLButtonElement | null;
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = "Enregistrement…";
      }
      try {
        const motif = String(fd.get("motifAbsencePiece") || "").trim();
        const piece = String(fd.get("piece") || "").trim();
        const fileInput = (fEcr as HTMLFormElement).querySelector(
          'input[name="pieceFichier"]'
        ) as HTMLInputElement | null;
        const file = fileInput?.files?.[0];
        const pieceJointeNom = file?.name || undefined;
        let pieceJointeBase64: string | undefined;
        if (file) {
          const buf = await file.arrayBuffer();
          const bytes = new Uint8Array(buf);
          let binary = "";
          for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
          pieceJointeBase64 = btoa(binary);
        }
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
        const compteDebitInfo = (snap?.comptes || []).find((c) => c.id === compteDebit);
        const compteCreditInfo = (snap?.comptes || []).find((c) => c.id === compteCredit);
        const choixTiers = nomTiersDepuisForm(fd);
        const compteTiers =
          String(compteDebitInfo?.numero || "").startsWith("40") ||
          String(compteDebitInfo?.numero || "").startsWith("41")
            ? compteDebit
            : String(compteCreditInfo?.numero || "").startsWith("40") ||
                String(compteCreditInfo?.numero || "").startsWith("41")
              ? compteCredit
              : "";
        if (porte === "ACHAT") {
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
        const journalCode = journalPourEnregistrement(
          porte,
          compteDebitInfo?.numero || "",
          compteCreditInfo?.numero || "",
          (snap?.journaux || []) as { code: string }[]
        );
        if (!online) {
          error = versLivres
            ? "L’écriture dans les livres demande la connexion."
            : "Le brouillard demande la connexion. La pièce n’entre pas dans les livres.";
          render();
          return;
        }
        const res = await window.dinac.apiRequest({
          method: "POST",
          path: versLivres ? "/api/ecritures" : "/api/saisie-assistee/brouillard",
          body: {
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
          pieceJointeBase64,
          achatCredit: porte === "ACHAT" || undefined,
          dateEcheance: porte === "ACHAT" ? String(fd.get("dateEcheance") || "") : undefined,
          lignes: [
            {
              compteId: compteDebit,
              debit: montantDebit,
              credit: 0,
              devise: deviseDebit,
              taux_cdf: tauxCdfDebit || 1,
              montant_saisi: montant,
              devise_saisie: deviseSaisie,
              libelle: compteDebit === compteTiers && choixTiers.nom ? libellePiece : undefined,
              tiersId: compteDebit === compteTiers && choixTiers.tiersId ? choixTiers.tiersId : undefined,
            },
            {
              compteId: compteCredit,
              debit: 0,
              credit: montantCredit,
              devise: deviseCredit,
              taux_cdf: tauxCdfCredit || 1,
              montant_saisi: montant,
              devise_saisie: deviseSaisie,
              libelle: compteCredit === compteTiers && choixTiers.nom ? libellePiece : undefined,
              tiersId: compteCredit === compteTiers && choixTiers.tiersId ? choixTiers.tiersId : undefined,
            },
          ],
          },
        });
        if (!res.ok) {
          error = res.erreur || (versLivres ? "Écriture refusée." : "Pièce refusée au brouillard.");
          render();
          return;
        }
        const alerte = String((res.data as { alerteDepassement?: string } | undefined)?.alerteDepassement || "");
        message = `${
          versLivres
            ? "Écriture enregistrée dans les livres."
            : "Pièce placée au brouillard. Les livres ne sont pas modifiés."
        }${alerte ? ` ${alerte}` : ""}`;
        assisteeCache = null;
        await loadAssistee(false);
      } finally {
        actionBusy = false;
      }
    });
  }

  const fChange = document.getElementById("f-change") as HTMLFormElement | null;
  if (fChange) {
    fChange.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (actionBusy) return;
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
      const compte = ((snap?.comptes || []) as { id: string; numero: string }[]).find(
        (c) => c.id === compteId
      );
      const taux = Number(
        (snap as { taux?: { tauxDirectionUsd?: number | null; tauxAchatUsd?: number | null } } | null)?.taux
          ?.tauxDirectionUsd ||
          (snap as { taux?: { tauxAchatUsd?: number | null } } | null)?.taux?.tauxAchatUsd ||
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
          : "Le brouillard demande la connexion. La pièce n’entre pas dans les livres.";
        render();
        return;
      }
      actionBusy = true;
      try {
        const journalCode = journalEnregistrementTreso(compte?.numero || "") || "BQ";
        const res = await window.dinac.apiRequest({
          method: "POST",
          path: versLivres ? "/api/ecritures" : "/api/saisie-assistee/brouillard",
          body: {
            journalCode,
            dateEcriture: String(fd.get("dateEcriture")),
            libelle: String(fd.get("libelle") || "Conversion de trésorerie"),
            axeProjetId: projetSaisi,
            budgetLigneId: String(fd.get("budgetLigneId") || "") || undefined,
            porteSaisie: "SORTIE",
            axeBailleurId: bailleurSaisi,
            lignes,
            ecritureChange: true,
          },
        });
        if (!res.ok) {
          error = res.erreur || "Conversion refusée.";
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
      } finally {
        actionBusy = false;
      }
    });
  }

  const typeTiersNouveau = document.getElementById("type-tiers-nouveau") as HTMLSelectElement | null;
  typeTiersNouveau?.addEventListener("change", () => {
    tiersTypeNouveau = typeTiersNouveau.value || "fournisseur";
    render();
  });

  const fTiers = document.getElementById("f-tiers");
  if (fTiers) {
    fTiers.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const fd = new FormData(fTiers as HTMLFormElement);
      const typeTiers = String(fd.get("type_tiers") || "fournisseur");
      if (typeTiers === "agent") {
        error = "Le personnel s’ajoute dans Paramètres RH ou RH — paiements des salaires.";
        render();
        return;
      }
      const res = await window.dinac.createTiers({
        code: prochainCodeTiers(typeTiers, (snap?.tiers || []) as { code?: string; type_tiers?: string }[]),
        nom: String(fd.get("nom")),
        type_tiers: typeTiers,
      });
      if (!res.ok) {
        error = res.erreur || "Tiers refusé";
        render();
        return;
      }
      message = "Tiers ajouté.";
      if (online) await doSync(true);
      else {
        await refreshSnap();
        render();
      }
    });
  }

  const btnGl = document.getElementById("btn-gl");
  if (btnGl) {
    btnGl.addEventListener("click", async () => {
      const saisieGl = (document.getElementById("gl-compte") as HTMLInputElement).value;
      glCompteId = saisieGl.trim() ? idCompteDepuisSaisie(saisieGl) : "";
      const filtres = lireFiltresAxes("gl");
      const rows = await window.dinac.grandLivre(glCompteId || null, filtres);
      const moisMap = new Map<string, { debitCdf: number; creditCdf: number; debitUsd: number; creditUsd: number }>();
      for (const r of rows as { date: string; debit: number; credit: number; devise?: string }[]) {
        const mois = String(r.date || "").slice(0, 7);
        const prev = moisMap.get(mois) || { debitCdf: 0, creditCdf: 0, debitUsd: 0, creditUsd: 0 };
        if (String(r.devise || "CDF").toUpperCase() === "USD") {
          prev.debitUsd += Number(r.debit || 0);
          prev.creditUsd += Number(r.credit || 0);
        } else {
          prev.debitCdf += Number(r.debit || 0);
          prev.creditCdf += Number(r.credit || 0);
        }
        moisMap.set(mois, prev);
      }
      const totauxMensuels = [...moisMap.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(
          ([mois, t]) =>
            `<tr><td>${esc(mois)}</td><td class="num">${moneyDev(t.debitUsd, "USD")}</td><td class="num">${moneyDev(t.creditUsd, "USD")}</td><td class="num">${moneyDev(t.debitCdf, "CDF")}</td><td class="num">${moneyDev(t.creditCdf, "CDF")}</td></tr>`
        )
        .join("");
      glSortieHtml = `<table class="bilan-table"><thead><tr><th>Date</th><th>Jnl</th><th>Pièce</th><th>Libellé</th><th>Contrepartie</th><th>Lettrage</th><th class="num">D</th><th class="num">C</th><th class="num">Cumul</th></tr></thead><tbody>
        ${rows.map((r: { date: string; journal: string; piece?: string; libelle: string; contrepartie?: string; lettrage?: string; debit: number; credit: number; cumul: number; devise?: string }) => {
          const devise = String(r.devise || "CDF").toUpperCase() === "USD" ? "USD" : "CDF";
          return `<tr><td>${esc(r.date)}</td><td>${esc(journalLibelleAvecCode(r.journal))}</td><td>${esc(r.piece || "—")}</td><td>${esc(r.libelle)}</td><td>${esc(r.contrepartie || "—")}</td><td>${esc(r.lettrage || "—")}</td><td class="num">${moneyDev(r.debit, devise)}</td><td class="num">${moneyDev(r.credit, devise)}</td><td class="num">${moneyDev(r.cumul, devise)}</td></tr>`;
        }).join("") || `<tr><td colspan="9">Aucun mouvement</td></tr>`}</tbody>
        <tfoot>
          <tr><th colspan="6">Total USD</th><th class="num">${moneyDev(rows.filter((r: { devise?: string }) => String(r.devise || "CDF").toUpperCase() === "USD").reduce((s: number, r: { debit: number }) => s + Number(r.debit || 0), 0), "USD")}</th><th class="num">${moneyDev(rows.filter((r: { devise?: string }) => String(r.devise || "CDF").toUpperCase() === "USD").reduce((s: number, r: { credit: number }) => s + Number(r.credit || 0), 0), "USD")}</th><th></th></tr>
          <tr><th colspan="6">Total CDF</th><th class="num">${moneyDev(rows.filter((r: { devise?: string }) => String(r.devise || "CDF").toUpperCase() !== "USD").reduce((s: number, r: { debit: number }) => s + Number(r.debit || 0), 0), "CDF")}</th><th class="num">${moneyDev(rows.filter((r: { devise?: string }) => String(r.devise || "CDF").toUpperCase() !== "USD").reduce((s: number, r: { credit: number }) => s + Number(r.credit || 0), 0), "CDF")}</th><th></th></tr>
        </tfoot></table>
        <h3>Totaux mensuels</h3>
        <table class="bilan-table"><thead><tr><th>Mois</th><th class="num">Débit USD</th><th class="num">Crédit USD</th><th class="num">Débit CDF</th><th class="num">Crédit CDF</th></tr></thead><tbody>${totauxMensuels || `<tr><td colspan="5">Aucun total mensuel</td></tr>`}</tbody></table>`;
      const out = document.getElementById("gl-out")!;
      out.innerHTML = glSortieHtml;
    });
  }

  const btnBalanceAxes = document.getElementById("btn-balance-axes");
  if (btnBalanceAxes) {
    btnBalanceAxes.addEventListener("click", async () => {
      const filtres = lireFiltresAxes("bal");
      const res = await window.dinac.consultationAxes(filtres);
      balanceFiltree = res.balance || [];
      render();
    });
  }

  const btnEtatsAxes = document.getElementById("btn-etats-axes");
  if (btnEtatsAxes) {
    btnEtatsAxes.addEventListener("click", async () => {
      const filtres = lireFiltresAxes("eta");
      const res = await window.dinac.consultationAxes(filtres);
      etatsFiltres = res.etats;
      render();
    });
  }

  const jnlFilter = document.getElementById("jnl-filter") as HTMLSelectElement | null;
  if (jnlFilter) {
    jnlFilter.addEventListener("change", () => {
      journalFilterPorte = jnlFilter.value || null;
      render();
    });
  }
  const fJournal = document.getElementById("f-journal") as HTMLFormElement | null;
  fJournal?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (actionBusy || !window.dinac.apiRequest) return;
    actionBusy = true;
    error = "";
    message = "";
    try {
      const fd = new FormData(fJournal);
      const res = await window.dinac.apiRequest({
        method: "POST",
        path: "/api/journaux",
        body: {
          code: String(fd.get("code") || ""),
          libelle: String(fd.get("libelle") || ""),
          type_journal: String(fd.get("type_journal") || "OD"),
        },
      });
      if (!res.ok) {
        error = res.erreur || "Création du journal refusée.";
        render();
        return;
      }
      message = "Journal créé. Il apparaît dans la Saisie des écritures.";
      await refreshSnap();
    } catch (e) {
      error = e instanceof Error ? e.message : "Création du journal impossible.";
    } finally {
      actionBusy = false;
      render();
    }
  });

  document.querySelectorAll(".btn-pointe-releve").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = (btn as HTMLElement).getAttribute("data-id") || "";
      const pointe = (btn as HTMLElement).getAttribute("data-pointe") === "1";
      const res = await window.dinac.setRelevePointe({ id, pointe });
      if (!res.ok) {
        error = res.erreur || "Pointage relevé refusé";
        render();
        return;
      }
      message = pointe ? "Relevé pointé (local)." : "Relevé dépointé (local).";
      await refreshSnap();
      render();
    });
  });

  document.querySelectorAll(".btn-pointe-ligne").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ligneId = (btn as HTMLElement).getAttribute("data-id") || "";
      const pointe = (btn as HTMLElement).getAttribute("data-pointe") === "1";
      const res = await window.dinac.setLignePointe({ ligneId, pointe });
      if (!res.ok) {
        error = res.erreur || "Pointage ligne refusé";
        render();
        return;
      }
      message = pointe ? "Écriture pointée (local)." : "Écriture dépointée (local).";
      await refreshSnap();
      render();
    });
  });

  document.querySelectorAll("[data-exp]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const type = (btn as HTMLElement).getAttribute("data-exp") || "balance";
      const prefixFiltres =
        moduleId === "balance"
          ? "bal"
          : moduleId === "etats"
            ? "eta"
            : moduleId === "export"
              ? "exp"
              : "";
      const filtres = prefixFiltres
        ? lireFiltresAxes(prefixFiltres)
        : {
            projet: filtreAxeProjet,
            fonds: filtreAxeFonds,
            bailleur: filtreAxeBailleur,
          };
      const res = await window.dinac.exportCsv(type, filtres);
      const out = document.getElementById("export-out");
      if (out) {
        out.textContent = res.ok ? res.csv || "" : res.erreur || "";
        return;
      }
      if (!res.ok || !res.csv) {
        error = res.erreur || "Export CSV impossible";
        render();
        return;
      }
      const blob = new Blob([res.csv], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      const labels: Record<string, string> = {
        bilan: "bilan-sycebnl",
        "bilan-legal": "bilan-legal-francs",
        "bilan-complet-cdf": "bilan-complet-cdf",
        "bilan-complet-usd": "bilan-complet-usd",
        "bilan-complet-deux": "bilan-complet-usd-cdf",
        cdr: "cdr-compte-de-resultat",
        "emplois-ressources": "emplois-ressources-sycebnl",
        "execution-budgetaire": "execution-budgetaire-sycebnl",
        "reco-tresorerie": "reco-tresorerie-sycebnl",
        "compte-exploitation": "compte-exploitation-sycebnl",
        balance: "balance",
        comptes: "comptes",
        ecritures: "ecritures",
      };
      a.download = `dinac-${labels[type] || type}-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
      message = `Export ${labels[type] || type} CSV téléchargé.`;
      render();
    });
  });

  const printModes = [
    "bilan",
    "cdr",
    "er",
    "budget",
    "reco",
    "cexpl",
    "annexes",
    "journaux",
    "gl",
    "balance",
    "aux",
    "audit",
  ];
  document.querySelectorAll("[data-print], [data-print-doc]").forEach((btn) => {
    if ((btn as HTMLElement).tagName === "SECTION") return;
    btn.addEventListener("click", () => {
      const which =
        (btn as HTMLElement).getAttribute("data-print") ||
        (btn as HTMLElement).getAttribute("data-print-doc") ||
        "bilan";
      for (const m of printModes) document.body.classList.remove(`print-${m}`);
      document.body.classList.add(`print-${which}`);
      window.print();
      setTimeout(() => {
        for (const m of printModes) document.body.classList.remove(`print-${m}`);
      }, 500);
    });
  });
}

function renderApp() {
  ensureModuleAllowed();
  const ex = exerciceCourant();
  const exLabel = ex
    ? `Exercice ${esc(ex.code || ex.libelle || "—")} · ouvert`
    : "Aucun exercice ouvert";
  const roleLabel = user
    ? `${esc(user.nomComplet)} · ${esc(ROLE_LABELS[user.role] || user.role)} (${esc(user.login)})`
    : "";
  const canImport =
    canSaisirEcritures(user?.role) ||
    canWriteComptes(user?.role) ||
    canWriteMetier(user?.role);
  appEl.innerHTML = `<div class="shell">
    <aside class="sidebar">
      <div class="brand">DINAC Comptable
        <small>Comptabilité · SYCEBNL · ${online ? "sync cloud" : "hors ligne"}</small>
      </div>
      <nav class="nav">${navHtml()}</nav>
      <div class="sidebar-foot">
        <div class="about-version">v${esc(appVersion || "—")}</div>
        <button type="button" class="nav-mod" data-mod="aide">Guide / FAQ</button>
        <button type="button" class="nav-mod" data-mod="a-propos">À propos / MAJ</button>
      </div>
    </aside>
    <div class="workspace">
      <header class="topbar">
        <div class="topbar-left">
          <span class="exercice-chip">${exLabel}</span>
          ${choixLivreHtml()}
          ${chips()}
        </div>
        <div class="topbar-right">
          <span class="muted topbar-user">${roleLabel}</span>
          <button type="button" class="secondary" id="btn-export">Exporter le jour</button>
          ${canImport ? `<button type="button" class="secondary" id="btn-import">Importer</button>` : ""}
          <button type="button" class="secondary" id="btn-logout">Déconnexion</button>
        </div>
      </header>
      ${connectivityBanner()}
      <main class="main">
        ${
          updateBanner
            ? `<div class="update-banner" role="status">
          <strong>Nouvelle version ${esc(updateBanner.version)}</strong>
          <span>${
            updateBanner.state === "downloading"
              ? "Téléchargement…"
              : updateBanner.state === "downloaded"
                ? "Prête — redémarrez pour installer."
                : "Une mise à jour est disponible."
          }</span>
          ${
            updateBanner.state === "available"
              ? `<button type="button" id="btn-upd-install">Installer</button>`
              : ""
          }
          <button type="button" class="secondary" id="btn-upd-dismiss">Plus tard</button>
        </div>`
            : ""
        }
        ${error ? `<div class="err">${esc(error)}</div>` : ""}
        ${message ? `<div class="okmsg">${esc(message)}</div>` : ""}
        ${expireLe ? `<p class="hint">Session locale jusqu’au ${esc(new Date(expireLe).toLocaleString("fr-FR"))}</p>` : ""}
        <div class="panel">${moduleBody()}</div>
      </main>
    </div>
  </div>`;

  document.querySelectorAll(".nav-mod").forEach((b) => {
    b.addEventListener("click", () => {
      const cible = (b as HTMLElement).getAttribute("data-mod") as ModuleId;
      moduleId = cible === "relances" ? "echeances" : cible;
      if (moduleId !== "saisie-assistee") prefillReglementApp = null;
      error = "";
      message = "";
      render();
      if (moduleId === "saisie-assistee" && online) void doSync(true, true);
    });
  });
  document.getElementById("btn-export")!.addEventListener("click", async () => {
    const res = await window.dinac.exportDay();
    if (res.annule) return;
    message = res.ok
      ? `Export ${res.jour} — ${res.ops} ops · ${res.jsonPath}`
      : "";
    error = res.ok ? "" : res.erreur || "Export KO";
    render();
  });
  document.getElementById("btn-import")?.addEventListener("click", async () => {
    const res = await window.dinac.importDay();
    if (res.annule) return;
    await refreshSnap();
    message = res.ok ? `Import +${res.added} ops` : "";
    error = res.ok ? "" : res.erreur || "Import KO";
    render();
  });
  document.querySelectorAll(".choix-livre-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const suivant = (btn as HTMLElement).getAttribute("data-livre");
      if (suivant === "exercice" || suivant === "reel") void choisirLivre(suivant);
    });
  });
  document.getElementById("btn-logout")!.addEventListener("click", async () => {
    await window.dinac.logout();
    user = null;
    snap = null;
    echeancesCache = null;
    echeancesEchec = false;
    echeancesEnCours = false;
    assisteeCache = null;
    journauxDroitsCache = null;
    compteBanqueChoisi = "";
    rapprochementCache = null;
    if (syncTimer) window.clearInterval(syncTimer);
    renderLogin();
  });
  document.getElementById("btn-upd-install")?.addEventListener("click", () => {
    void window.dinac.installUpdate?.();
    if (updateBanner) updateBanner = { ...updateBanner, state: "downloading" };
    render();
  });
  document.getElementById("btn-upd-dismiss")?.addEventListener("click", () => {
    updateBanner = null;
    render();
  });
  document.getElementById("btn-check-upd")?.addEventListener("click", () => {
    void manualCheckUpdates();
  });
  document.getElementById("btn-clean-upd")?.addEventListener("click", async () => {
    const r = await window.dinac.cleanupUpdates?.();
    message =
      r?.ok && (r.removed || 0) > 0
        ? `${r.removed} élément(s) de mise à jour nettoyé(s).`
        : r?.ok
          ? "Aucun fichier MAJ à supprimer."
          : r?.erreur || "Nettoyage impossible.";
    render();
  });
  bindWebParityEvents();
  bindModuleEvents();
  bindAlignementEvents();
  bindTableSort(document.querySelector(".panel"), moduleId);
}

async function refreshTauxFromApi() {
  if (!window.dinac.apiRequest) return false;
  const res = await window.dinac.apiRequest({
    method: "GET",
    path: `/api/taux-change?date=${new Date().toISOString().slice(0, 10)}`,
  });
  if (!res.ok) {
    error = res.erreur || "Impossible de charger les taux.";
    return false;
  }
  await window.dinac.saveTauxCache?.(res.data || {});
  await refreshSnap();
  return true;
}

async function refreshBudgetFromApi() {
  if (!window.dinac.apiRequest) return false;
  const res = await window.dinac.apiRequest({
    method: "GET",
    path: "/api/budget",
  });
  if (!res.ok) {
    error = res.erreur || "Impossible de charger le budget.";
    return false;
  }
  await window.dinac.saveBudgetCache?.(res.data || { lignes: [] });
  await refreshSnap();
  return true;
}

async function loadCloture(force: boolean) {
  if (!online || !window.dinac.apiRequest) return;
  if (!force && (clotureCache || clotureEchec)) return;
  if (clotureEnCours) return;
  if (force) clotureEchec = false;
  clotureEnCours = true;
  try {
    const res = await window.dinac.apiRequest({ method: "GET", path: "/api/cloture-exercice" });
    if (!res.ok) {
      clotureEchec = true;
      error = res.erreur || "Impossible de lire la clôture.";
      render();
      return;
    }
    clotureEchec = false;
    clotureCache = (res.data || {}) as Record<string, unknown>;
    render();
  } finally {
    clotureEnCours = false;
  }
}

async function loadJournauxDroits(force: boolean) {
  if (!online || !window.dinac.apiRequest) return;
  if (journauxDroitsCache && !force) return;
  const res = await window.dinac.apiRequest({ method: "GET", path: "/api/utilisateurs/journaux" });
  if (!res.ok) {
    error = res.erreur || "Impossible de lire les droits par journal.";
    render();
    return;
  }
  journauxDroitsCache = {
    restreint: Boolean((res.data || {}).restreint),
    journaux: Array.isArray((res.data || {}).journaux) ? ((res.data || {}).journaux as string[]) : [],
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
  if (!online || !window.dinac.apiRequest) {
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
  const res = await window.dinac.apiRequest({
    method: "GET",
    path: `/api/banque/rapprochement-auto?compte=${encodeURIComponent(compteId)}`,
  });
  if (!res.ok) {
    error = res.erreur || "Proposition impossible.";
    render();
    return;
  }
  const propositions = Array.isArray((res.data || {}).propositions)
    ? ((res.data || {}).propositions as { releveId?: string; ligneId?: string; montant?: number; devise?: string }[])
    : [];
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
  if (!canWriteBanque(user?.role) || !window.dinac.apiRequest) return;
  const compteId = rapprochementCache?.compteId || premierCompteBanque();
  const propositions = rapprochementCache?.propositions || [];
  if (!compteId || propositions.length === 0) return;
  const res = await window.dinac.apiRequest({
    method: "POST",
    path: "/api/banque/rapprochement-auto",
    body: { compte: compteId, propositions },
  });
  if (!res.ok) {
    error = res.erreur || "Pointage automatique impossible.";
    render();
    return;
  }
  rapprochementCache = { compteId, propositions: [], message: "Rapprochements pointés." };
  await refreshSnap();
  render();
}

async function loadAssistee(force: boolean) {
  if (!online || !window.dinac.apiRequest) return;
  if (assisteeCache && !force) return;
  const [brouillard, modeles, abonnements] = await Promise.all([
    window.dinac.apiRequest({ method: "GET", path: "/api/saisie-assistee/brouillard" }),
    window.dinac.apiRequest({ method: "GET", path: "/api/saisie-assistee/modeles" }),
    window.dinac.apiRequest({ method: "GET", path: "/api/saisie-assistee/abonnements" }),
  ]);
  assisteeCache = {
    brouillard: ((brouillard.data || {}) as { brouillard?: unknown[] }).brouillard || [],
    modeles: ((modeles.data || {}) as { modeles?: unknown[] }).modeles || [],
    abonnements: ((abonnements.data || {}) as { abonnements?: unknown[] }).abonnements || [],
  };
  render();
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
    if (!canWriteMetier(user?.role)) {
      error = "Droit insuffisant pour pré-lettrer.";
      render();
      return;
    }
    if (!online || !window.dinac.apiRequest) {
      error = "Internet requis pour retenir un pré-lettrage.";
      render();
      return;
    }
    if (!lettrageCompteId || lettrageComptePreGroupes.length === 0) {
      error = "Proposez d’abord le pré-lettrage.";
      render();
      return;
    }
    const res = await window.dinac.apiRequest({
      method: "POST",
      path: "/api/lettrage-comptes/prelettrage/retenir",
      body: { compteId: lettrageCompteId, groupes: lettrageComptePreGroupes },
    });
    if (!res.ok) {
      error = res.erreur || "Pré-lettrage refusé.";
      render();
      return;
    }
    message = `Pré-lettrage retenu : ${(res.data?.codes || []).join(", ")}. Ce n’est pas encore un lettrage définitif.`;
    lettrageCompteProposition = "";
    lettrageComptePreGroupes = [];
    await refreshSnap();
    render();
  });
  document.getElementById("btn-confirmer-pre-compte")?.addEventListener("click", async () => {
    if (!canWriteMetier(user?.role)) {
      error = "Droit insuffisant pour lettrer.";
      render();
      return;
    }
    if (!online || !window.dinac.apiRequest) {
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
    const res = await window.dinac.apiRequest({
      method: "POST",
      path: "/api/lettrage-comptes/prelettrage/confirmer",
      body: { compteId: lettrageCompteId, codes },
    });
    if (!res.ok) {
      error = res.erreur || "Confirmation refusée.";
      render();
      return;
    }
    message = `Lettrage définitif : ${(res.data?.codes || []).join(", ")}`;
    await refreshSnap();
    render();
  });
  document.getElementById("btn-lettrer-compte")?.addEventListener("click", async () => {
    if (!online || !window.dinac.apiRequest) {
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
      const res = await window.dinac.apiRequest({
        method: "POST",
        path: "/api/lettrage-comptes",
        body: { compteId: lettrageCompteId, ligneIds: g.ligneIds, code: g.code },
      });
      if (!res.ok) {
        error = res.erreur || "Lettrage refusé.";
        render();
        return;
      }
    }
    message = "Rapprochements lettrés.";
    lettrageCompteProposition = "";
    lettrageCompteGroupes = [];
    await refreshSnap();
    render();
  });
  document.getElementById("btn-load-cloture")?.addEventListener("click", () => {
    void loadCloture(true);
  });
  if (moduleId === "cloture-exercice" && online && !clotureCache && !clotureEchec) void loadCloture(false);
  document.getElementById("f-cloture-journaux")?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!online || !window.dinac.apiRequest) {
      error = "Internet requis pour clôturer les journaux.";
      render();
      return;
    }
    const confirmation = String(new FormData(ev.target as HTMLFormElement).get("confirmation") || "");
    const res = await window.dinac.apiRequest({
      method: "POST",
      path: "/api/cloture-exercice/journaux",
      body: { confirmation },
    });
    if (!res.ok) {
      error = res.erreur || "Clôture refusée.";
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
  if (moduleId === "saisie-assistee" && online && !budgetSaisiePret) {
    budgetSaisiePret = true;
    void refreshBudgetFromApi().then(() => render());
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
    if (!saisieProjet || !select) return;
    const axes = ((snap as { axes?: { id: string; code: string; libelle: string; type_axe: string; actif?: boolean }[] } | null)?.axes || []);
    const liens = liensConnus((snap as { projet_bailleurs?: unknown } | null)?.projet_bailleurs);
    const proposes = bailleursPourProjet(axes, liens, saisieProjet.value);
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
  document.getElementById("btn-load-echeances")?.addEventListener("click", () => {
    void loadEcheances(true);
  });
  if (moduleId === "echeances" && online && !echeancesCache && !echeancesEchec) {
    void loadEcheances(false);
  }
  if (moduleId === "saisie-assistee" && prefillReglementApp) {
    appliquerPrefillSaisie(prefillReglementApp);
  }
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
    if (!online || !window.dinac.apiRequest) {
      error = "Internet requis pour finaliser la relance.";
      render();
      return;
    }
    const montant = nombreMontantAffiche(
      (document.getElementById("relance-montant") as HTMLInputElement | null)?.value || formRelance.montant
    );
    const texte = (document.getElementById("relance-texte") as HTMLTextAreaElement | null)?.value || formRelance.texte;
    const date = (document.getElementById("relance-date") as HTMLInputElement | null)?.value || formRelance.date;
    const res = await window.dinac.apiRequest({
      method: "POST",
      path: "/api/relances/finaliser",
      body: {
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
      },
    });
    if (!res.ok) {
      error = res.erreur || "Finalisation refusée.";
      render();
      return;
    }
    message = "Relance finalisée. Rien n’a été envoyé. Aucune pièce n’a été écrite.";
    render();
  });
  document.getElementById("btn-regler-relance")?.addEventListener("click", () => {
    void ouvrirReglementRelance();
  });
  const auxTiers = document.getElementById("aux-tiers") as HTMLSelectElement | null;
  auxTiers?.addEventListener("change", () => {
    auxiliaireTiersId = auxTiers.value || null;
    auxiliaireMode = null;
    auxiliaireGroupes = null;
    auxiliaireEcartes = [];
    render();
  });
  document.getElementById("btn-pre-lettrage")?.addEventListener("click", () => {
    const id = auxiliaireTiersId || (document.getElementById("aux-tiers") as HTMLSelectElement | null)?.value || "";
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
    const id = auxiliaireTiersId || (document.getElementById("aux-tiers") as HTMLSelectElement | null)?.value || "";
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
  if (online && window.dinac.apiRequest) {
    const res = await window.dinac.apiRequest({
      method: "POST",
      path: "/api/relances/controle-reglement",
      body: {
        tiersId: formRelance.tiersId || undefined,
        devise: formRelance.devise,
        montant,
        soldeOuvert: formRelance.soldeOuvert,
        projetId: formRelance.projetId || undefined,
        porte: formRelance.porte,
      },
    });
    if (!res.ok) {
      error = res.erreur || "Règlement refusé.";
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
  if (!online || !window.dinac.apiRequest) {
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
    const res = await window.dinac.apiRequest({ method: "GET", path: "/api/echeances" });
    if (!res.ok) {
      echeancesEchec = true;
      error = res.erreur || "Impossible de charger les échéances.";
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

async function appliquerLettrage(mode: "pre" | "auto") {
  if (!canWriteMetier(user?.role)) {
    error = "Droit insuffisant pour lettrer.";
    render();
    return;
  }
  if (!online || !window.dinac.apiRequest) {
    error = "Internet requis pour écrire un lettrage. La proposition locale reste visible.";
    render();
    return;
  }
  const tiersId =
    auxiliaireTiersId || (document.getElementById("aux-tiers") as HTMLSelectElement | null)?.value || "";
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
  const path =
    mode === "pre" ? "/api/tiers/lettrage/prelettrage/retenir" : "/api/tiers/lettrage/appliquer";
  const res = await window.dinac.apiRequest({
    method: "POST",
    path,
    body: { tiersId, groupes: groupes.map((g) => ({ ligneIds: g.ligneIds, code: g.code })) },
  });
  if (!res.ok) {
    error = res.erreur || "Lettrage refusé.";
    render();
    return;
  }
  message = mode === "pre" ? "Pré-lettrage retenu." : "Rapprochements lettrés.";
  error = "";
  auxiliaireGroupes = null;
  auxiliaireMode = null;
  await doSync(true, false);
}

async function confirmerPreLettrage() {
  if (!online || !window.dinac.apiRequest) {
    error = "Internet requis pour passer un pré-lettrage en lettrage définitif.";
    render();
    return;
  }
  const tiersId =
    auxiliaireTiersId || (document.getElementById("aux-tiers") as HTMLSelectElement | null)?.value || "";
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
  const res = await window.dinac.apiRequest({
    method: "POST",
    path: "/api/tiers/lettrage/prelettrage/confirmer",
    body: { tiersId, codes },
  });
  if (!res.ok) {
    error = res.erreur || "Confirmation refusée.";
    render();
    return;
  }
  message = "Pré-lettrage passé en lettrage définitif.";
  error = "";
  await doSync(true, false);
}

async function lettrerSelection() {
  if (!online || !window.dinac.apiRequest) {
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
  const res = await window.dinac.apiRequest({
    method: "POST",
    path: "/api/tiers/lettrage",
    body: { ligneIds, code: "MAN" },
  });
  if (!res.ok) {
    error = res.erreur || "Lettrage manuel refusé.";
    render();
    return;
  }
  message = "Sélection lettrée.";
  error = "";
  await doSync(true, false);
}

function bindWebParityEvents() {
  document.getElementById("btn-load-taux")?.addEventListener("click", async () => {
    message = "";
    error = "";
    if (await refreshTauxFromApi()) {
      message = "Taux actualisés depuis le serveur.";
    }
    render();
  });

  const fTaux = document.getElementById("f-taux") as HTMLFormElement | null;
  fTaux?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (actionBusy || !window.dinac.apiRequest) return;
    actionBusy = true;
    error = "";
    message = "";
    try {
      const fd = new FormData(fTaux);
      const res = await window.dinac.apiRequest({
        method: "POST",
        path: "/api/taux-change",
        body: {
          dateTaux: String(fd.get("dateTaux") || ""),
          tauxAchatUsd: Number(fd.get("tauxAchatUsd")),
          tauxVenteUsd: Number(fd.get("tauxVenteUsd")),
          sourceInfo: "parametre-admin-windows",
        },
      });
      if (!res.ok) {
        error = res.erreur || "Enregistrement taux refusé.";
        render();
        return;
      }
      await refreshTauxFromApi();
      message = "Taux d’achat et de vente validés.";
      render();
    } finally {
      actionBusy = false;
    }
  });

  document.getElementById("btn-load-budget")?.addEventListener("click", async () => {
    message = "";
    error = "";
    if (await refreshBudgetFromApi()) {
      message = "Budget synchronisé.";
    }
    render();
  });

  document.querySelectorAll(".btn-budget-edit").forEach((btn) => {
    btn.addEventListener("click", () => {
      const el = btn as HTMLElement;
      (document.getElementById("budget-id") as HTMLInputElement | null)!.value =
        el.getAttribute("data-id") || "";
      (document.getElementById("budget-libelle") as HTMLInputElement | null)!.value =
        el.getAttribute("data-libelle") || "";
      const typeBudget = document.getElementById("budget-type") as HTMLSelectElement | null;
      if (typeBudget) {
        const type = el.getAttribute("data-type") || "";
        typeBudget.value = type === "ressource" || type === "depense" ? type : "";
      }
      (document.getElementById("budget-montant-usd") as HTMLInputElement | null)!.value =
        el.getAttribute("data-montant-usd") || "0";
      (document.getElementById("budget-montant") as HTMLInputElement | null)!.value =
        el.getAttribute("data-montant") || "0";
      const axeBudget = document.getElementById("budget-axe") as HTMLSelectElement | null;
      if (axeBudget) axeBudget.value = el.getAttribute("data-axe") || "";
      const phaseBudget = document.getElementById("budget-phase") as HTMLSelectElement | null;
      if (phaseBudget) phaseBudget.value = el.getAttribute("data-phase") || "";
    });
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
        const protege = code.value === "BAIL-UNESCO" || code.value === "BAIL-DINAC";
        code.readOnly = protege;
      }
      if (libelle) libelle.value = el.getAttribute("data-libelle") || "";
      if (actif) actif.checked = el.getAttribute("data-actif") !== "0";
    });
  });
  const projetBailleursSelect = document.getElementById("projet-bailleurs-projet") as HTMLSelectElement | null;
  const cocherBailleursProjet = () => {
    const liens = liensConnus((snap as { projet_bailleurs?: unknown } | null)?.projet_bailleurs) || [];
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
    if (actionBusy || !window.dinac.apiRequest) return;
    if (!online) {
      error = "L’enregistrement d’un bailleur demande la connexion.";
      render();
      return;
    }
    actionBusy = true;
    error = "";
    message = "";
    try {
      const fd = new FormData(fBailleur);
      const res = await window.dinac.apiRequest({
        method: "POST",
        path: "/api/axes",
        body: {
          action: "upsert",
          typeAxe: "bailleur",
          id: String(fd.get("id") || "") || undefined,
          code: String(fd.get("code") || ""),
          libelle: String(fd.get("libelle") || ""),
          actif: (document.getElementById("bailleur-actif") as HTMLInputElement | null)?.checked !== false,
        },
      });
      if (!res.ok) {
        error = res.erreur || "Enregistrement du bailleur refusé.";
        render();
        return;
      }
      message = "Bailleur enregistré.";
      await window.dinac.pull();
      await refreshSnap();
    } catch {
      error = "Erreur réseau.";
    } finally {
      actionBusy = false;
      render();
    }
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
    if (actionBusy || !window.dinac.apiRequest) return;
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
    const edition = (((snap as { axes?: AxeProjetApp[] } | null)?.axes || []).find((a) => a.id === projetEditionId));
    actionBusy = true;
    error = "";
    message = "";
    try {
      const res = await window.dinac.apiRequest({
        method: "POST",
        path: "/api/axes",
        body: {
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
        },
      });
      if (!res.ok) {
        error = res.erreur || "Enregistrement du projet refusé.";
        render();
        return;
      }
      message = projetEditionId ? "Projet mis à jour." : "Projet enregistré.";
      projetEditionId = "";
      await window.dinac.pull();
      await refreshSnap();
    } catch {
      error = "Erreur réseau.";
    } finally {
      actionBusy = false;
      render();
    }
  });
  const fEngagement = document.getElementById("f-engagement") as HTMLFormElement | null;
  fEngagement?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!online || !window.dinac.apiRequest) {
      error = "L’engagement avant fonds demande la connexion.";
      render();
      return;
    }
    const fd = new FormData(fEngagement);
    const res = await window.dinac.apiRequest({
      method: "POST",
      path: "/api/projets/engagements",
      body: {
        axeProjetId: String(fd.get("axeProjetId") || ""),
        devise: String(fd.get("devise") || "USD"),
        montant: Number(String(fd.get("montant") || "0").replace(",", ".")),
        source: String(fd.get("source") || "somme_decidee"),
        motif: String(fd.get("motif") || ""),
      },
    });
    if (!res.ok) {
      error = res.erreur || "Engagement refusé.";
      render();
      return;
    }
    engagementsCache = Array.isArray(res.data?.autorisations) ? res.data.autorisations : engagementsCache;
    message = "Plafond d’engagement autorisé.";
    render();
  });
  document.getElementById("btn-lire-cloture-projet")?.addEventListener("click", async () => {
    if (!online || !window.dinac.apiRequest) {
      error = "La lecture des soldes de clôture demande la connexion.";
      render();
      return;
    }
    clotureProjetId = (document.getElementById("cloture-projet-id") as HTMLSelectElement | null)?.value || "";
    clotureProjetDate = (document.getElementById("cloture-projet-date") as HTMLInputElement | null)?.value || "";
    const q = new URLSearchParams();
    if (clotureProjetId) q.set("projet", clotureProjetId);
    if (clotureProjetDate) q.set("date", clotureProjetDate);
    const res = await window.dinac.apiRequest({ method: "GET", path: `/api/cloture-projet?${q.toString()}` });
    if (!res.ok) {
      error = res.erreur || "Soldes de clôture indisponibles.";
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
    if (!online || !window.dinac.apiRequest) {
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
    const res = await window.dinac.apiRequest({
      method: "POST",
      path: "/api/cloture-projet",
      body: {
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
      },
    });
    if (!res.ok) {
      error = res.erreur || "Clôture de projet refusée.";
      render();
      return;
    }
    clotureProjetEtat = res.data?.etat || clotureProjetEtat;
    message = "Projet clos.";
    await window.dinac.pull();
    await refreshSnap();
    render();
  });
  document.getElementById("btn-rh-personnel")?.addEventListener("click", () => {
    void chargerPersonnel(true);
  });
  const fPersonnel = document.getElementById("f-personnel") as HTMLFormElement | null;
  fPersonnel?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!online || !window.dinac.apiRequest) {
      error = "L’ajout du personnel demande la connexion.";
      render();
      return;
    }
    const fd = new FormData(fPersonnel);
    const res = await window.dinac.apiRequest({
      method: "POST",
      path: "/api/rh/agents",
      body: {
        code: String(fd.get("code") || ""),
        nom: String(fd.get("nom") || ""),
        typeAgent: "agent",
        fonction: String(fd.get("fonction") || "") || null,
        axeProjetId: String(fd.get("axeProjetId") || "") || null,
        salaireBaseJour: fd.get("salaireBaseJour") ? Number(fd.get("salaireBaseJour")) : null,
        salaireBaseMois: fd.get("salaireBaseMois") ? Number(fd.get("salaireBaseMois")) : null,
        devise: String(fd.get("devise") || "USD"),
        joursOuvrablesDefaut: Number(fd.get("joursOuvrables") || 26),
      },
    });
    if (!res.ok) {
      error = res.erreur || "Ajout du personnel refusé.";
      render();
      return;
    }
    message = "Personnel ajouté.";
    await chargerPersonnel(false);
  });

  const fBudget = document.getElementById("f-budget") as HTMLFormElement | null;
  fBudget?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (actionBusy || !window.dinac.apiRequest) return;
    actionBusy = true;
    error = "";
    message = "";
    try {
      const fd = new FormData(fBudget);
      const id = String(fd.get("id") || "").trim();
      const typeLigne = String(fd.get("typeLigne") || "");
      if (typeLigne !== "ressource" && typeLigne !== "depense") {
        error = "Choisir Ressource ou Dépense.";
        actionBusy = false;
        render();
        return;
      }
      const phaseProjet = String(fd.get("phaseProjet") || "");
      if (typeLigne === "depense" && phaseProjet !== "preparation" && phaseProjet !== "execution") {
        error = "Une ligne de dépense doit indiquer Préparation ou Exécution.";
        actionBusy = false;
        render();
        return;
      }
      const res = await window.dinac.apiRequest({
        method: "POST",
        path: "/api/budget",
        body: {
          action: "upsert",
          id: id || undefined,
          libelle: String(fd.get("libelle") || ""),
          typeLigne,
          phaseProjet: typeLigne === "depense" ? phaseProjet : null,
          montantPrevisionnelUsd: Number(fd.get("montantPrevisionnelUsd") || 0),
          montantPrevisionnel: Number(fd.get("montantPrevisionnel")),
          montantEngagementUsd: Number(fd.get("montantEngagementUsd") || 0),
          montantEngagement: Number(fd.get("montantEngagement") || 0),
          axeFinancementId: String(fd.get("axeFinancementId") || "") || undefined,
          axeType:
            (document.getElementById("budget-axe") as HTMLSelectElement | null)?.selectedOptions[0]?.getAttribute(
              "data-type"
            ) || undefined,
        },
      });
      if (!res.ok) {
        error = res.erreur || "Enregistrement budget refusé.";
        render();
        return;
      }
      if (res.data?.lignes) {
        const budget = (snap as { budget?: Record<string, unknown> })?.budget || {};
        await window.dinac.saveBudgetCache?.({
          ...budget,
          exercice: budget.exercice || null,
          lignes: res.data.lignes,
        });
      } else {
        await refreshBudgetFromApi();
      }
      await refreshSnap();
      message = "Ligne budgétaire enregistrée.";
      render();
    } finally {
      actionBusy = false;
    }
  });

  bindPartDesBailleurs();
  if (moduleId === "parametres-budget" && online && !budgetModuleCharge) {
    budgetModuleCharge = true;
    void refreshBudgetFromApi().then(() => render());
  }

  document.getElementById("btn-rh-smig")?.addEventListener("click", async () => {
    if (!window.dinac.apiRequest) return;
    const box = document.getElementById("rh-smig-box");
    const smig = await window.dinac.apiRequest({ method: "GET", path: "/api/rh/smig" });
    const bareme = await window.dinac.apiRequest({ method: "GET", path: "/api/rh/bareme" });
    if (!smig.ok) {
      error = smig.erreur || "SMIG indisponible.";
      render();
      return;
    }
    const val = smig.data?.valeur_num ?? smig.data?.smig ?? smig.data?.valeur ?? "—";
    const baremeRows = bareme.data?.lignes ?? bareme.data;
    const nBareme = Array.isArray(baremeRows) ? baremeRows.length : 0;
    if (box) {
      box.innerHTML = `<p>SMIG : <strong>${esc(String(val))}</strong> · barème : ${nBareme} ligne(s)</p>
        <p class="hint">Édition complète (comptes trésorerie salaires…) sur le web Paramètres RH.</p>`;
    }
    message = "Paramètres RH chargés.";
  });

  document.getElementById("btn-rh-agents")?.addEventListener("click", async () => {
    if (!window.dinac.apiRequest) return;
    error = "";
    const res = await window.dinac.apiRequest({ method: "GET", path: "/api/rh/agents" });
    if (!res.ok) {
      error = res.erreur || "Agents RH indisponibles.";
      render();
      return;
    }
    const agents = Array.isArray(res.data?.agents)
      ? res.data.agents
      : Array.isArray(res.data)
        ? res.data
        : [];
    personnelCache = agents as PersonnelApp[];
    await window.dinac.saveRhAgentsCache?.(agents);
    await refreshSnap();
    message = `${agents.length} fiche(s) de personnel chargée(s).`;
    render();
  });

  const fRh = document.getElementById("f-rh-masse") as HTMLFormElement | null;
  fRh?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (actionBusy || !window.dinac.apiRequest) return;
    actionBusy = true;
    error = "";
    message = "";
    try {
      const periode = String(
        (document.getElementById("rh-periode") as HTMLInputElement)?.value || ""
      ).trim();
      const lignes: { agentId: string; joursPointes?: number }[] = [];
      document.querySelectorAll(".rh-agent-cb:checked").forEach((cb) => {
        const id = (cb as HTMLInputElement).value;
        const joursEl = document.querySelector(
          `.rh-jours[data-agent="${id}"]`
        ) as HTMLInputElement | null;
        lignes.push({
          agentId: id,
          joursPointes: joursEl ? Number(joursEl.value) : undefined,
        });
      });
      if (!lignes.length) {
        error = "Sélectionnez au moins un agent.";
        render();
        return;
      }
      const res = await window.dinac.apiRequest({
        method: "POST",
        path: "/api/rh/paiements/ordre-masse",
        body: { periode, lignes },
      });
      if (!res.ok) {
        error = res.erreur || "Ordre de paiement refusé.";
        render();
        return;
      }
      message =
        res.data?.message ||
        `Ordre masse envoyé — ${res.data?.crees ?? res.data?.created ?? lignes.length} paiement(s).`;
      render();
    } finally {
      actionBusy = false;
    }
  });
}

async function manualCheckUpdates() {
  error = "";
  message = "Vérification des mises à jour…";
  render();
  try {
    const res = await window.dinac.checkUpdate?.();
    if (!res) {
      error = "Vérification indisponible.";
      message = "";
      render();
      return;
    }
    if (res.feed) updateFeedUrl = res.feed;
    const latest = res.latest || res.pending || null;
    if (latest) latestRemoteVersion = latest;
    if (res.raison === "dev") {
      if (res.updateAvailable && latest) {
        updateBanner = { version: latest, state: "available" };
        message = `MAJ ${esc(latest)} visible sur GitHub (mode dév — install via Setup / Release).`;
      } else {
        message = `Mode développement · v${esc(res.version || appVersion)} · GitHub ${latest ? `v${esc(latest)}` : "—"}.`;
      }
      render();
      return;
    }
    if (!res.ok && !latest) {
      error = res.erreur || "Échec de la vérification.";
      message = "";
      render();
      return;
    }
    if (res.updateAvailable && latest) {
      updateBanner = { version: latest, state: "available" };
      message = `Nouvelle version ${esc(latest)} disponible (installée : v${esc(res.version || "")}).`;
      render();
      return;
    }
    message = `Application à jour · v${esc(res.version || appVersion)}${latest ? ` · GitHub v${esc(latest)}` : ""}`;
    error = "";
    render();
  } catch (e) {
    error = e instanceof Error ? e.message : "Échec vérification";
    message = "";
    render();
  }
}

async function chargerPersonnel(manuel: boolean) {
  if (!online || !window.dinac.apiRequest) {
    if (manuel) {
      error = "Le chargement du personnel demande la connexion.";
      render();
    }
    return;
  }
  personnelCharge = true;
  const res = await window.dinac.apiRequest({ method: "GET", path: "/api/rh/agents" });
  if (!res.ok) {
    personnelCharge = false;
    error = res.erreur || "Personnel indisponible.";
    render();
    return;
  }
  personnelCache = Array.isArray(res.data?.agents) ? (res.data.agents as PersonnelApp[]) : [];
  await window.dinac.saveRhAgentsCache?.(personnelCache);
  if (manuel) message = `${personnelCache.length} fiche(s) de personnel chargée(s).`;
  render();
}

async function chargerCycleProjet() {
  if (!online || !window.dinac.apiRequest || cycleCharge) return;
  cycleCharge = true;
  const res = await window.dinac.apiRequest({ method: "GET", path: "/api/projets/engagements" });
  if (res.ok && Array.isArray(res.data?.autorisations)) {
    engagementsCache = res.data.autorisations;
  } else {
    cycleCharge = false;
  }
  render();
}

function render() {
  if (!user) renderLogin();
  else renderApp();
}

function watchUpdates() {
  window.dinac.onUpdateAvailable?.((data) => {
    if (!data?.version) return;
    latestRemoteVersion = data.version;
    updateBanner = { version: data.version, state: "available" };
    if (user) render();
  });
  window.dinac.onUpdateDownloaded?.((data) => {
    if (!data?.version) return;
    updateBanner = { version: data.version, state: "downloaded" };
    if (user) render();
  });
  window.dinac.onUpdateStatus?.((data) => {
    if (data?.state === "downloading" && updateBanner) {
      updateBanner = { ...updateBanner, state: "downloading" };
      if (user) render();
    }
    if (data?.state === "up-to-date" && user) {
      message = `Application à jour · v${esc(data.version || appVersion)}`;
      render();
    }
  });
}

/** Actions du menu natif Fichier (export / import / MAJ). */
function watchNativeMenu() {
  window.dinac.onMenuExportDay?.(() => {
    void (async () => {
      if (!user) return;
      const res = await window.dinac.exportDay();
      if (res.annule) return;
      message = res.ok
        ? `Export ${res.jour} — ${res.ops} ops · ${res.jsonPath}`
        : "";
      error = res.ok ? "" : res.erreur || "Export KO";
      render();
    })();
  });
  window.dinac.onMenuImportDay?.(() => {
    void (async () => {
      if (!user) return;
      const res = await window.dinac.importDay();
      if (res.annule) return;
      await refreshSnap();
      message = res.ok ? `Import +${res.added} ops` : "";
      error = res.ok ? "" : res.erreur || "Import KO";
      render();
    })();
  });
  window.dinac.onMenuCheckUpdate?.(() => {
    void manualCheckUpdates();
  });
  window.dinac.onMenuOpenModule?.((id) => {
    if (!user) return;
    const next = String(id || "") as ModuleId;
    if (!MODULES.some((m) => m.id === next)) return;
    if (!canOpenModule(user.role, next)) {
      error = "Menu non autorisé pour votre rôle.";
      render();
      return;
    }
    moduleId = next;
    error = "";
    render();
  });
}

function watchDeepLinks() {
  window.dinac.onDeepLink?.((data) => {
    void (async () => {
      if (data.status === "ok" && data.utilisateur) {
        user = data.utilisateur as User;
        expireLe = data.expire_le || null;
        error = "";
        message = "Connexion Gmail réussie.";
        await refreshConnectivity();
        await doSync(true);
        startSyncLoop((await window.dinac.getConfig()).syncIntervalSec);
        render();
        return;
      }
      if (data.status === "pending") {
        error = "";
        message =
          `Demande Gmail enregistrée${data.email ? ` (${data.email})` : ""}. ` +
          `Un Ordonnateur doit valider le compte et attribuer un rôle.`;
        renderLogin();
        return;
      }
      if (data.status === "refuse") {
        message = "";
        error = `Inscription refusée${data.email ? ` (${data.email})` : ""}.`;
        renderLogin();
        return;
      }
      if (data.status === "error" || data.message) {
        message = "";
        error = data.message || "Échec connexion Gmail.";
        renderLogin();
      }
    })();
  });
}

async function boot() {
  watchUpdates();
  watchNativeMenu();
  watchDeepLinks();
  try {
    const v = await window.dinac.getVersion?.();
    appVersion = v?.version || "";
  } catch {
    /* ignore */
  }
  // Relance un check (le main process le fait aussi au démarrage)
  try {
    const upd = await window.dinac.checkUpdate?.();
    if (upd?.feed) updateFeedUrl = upd.feed;
    if (upd?.latest) latestRemoteVersion = upd.latest;
    if (upd?.updateAvailable && upd.latest) {
      updateBanner = { version: upd.latest, state: "available" };
    }
  } catch {
    /* ignore */
  }

  const session = await window.dinac.session();
  if (session.ok && session.utilisateur) {
    user = session.utilisateur;
    expireLe = session.expire_le || null;
    chargerDroitsLocaux();
    await refreshConnectivity();
    if (online) await loadJournauxDroits(true);
    await refreshSnap();
    startSyncLoop((await window.dinac.getConfig()).syncIntervalSec);
    if (online) await doSync(true);
    else {
      message = "Session locale — modules offline actifs.";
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
