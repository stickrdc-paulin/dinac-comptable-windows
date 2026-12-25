/** Cycle projet aligné sur le web : dates, fonds natifs, engagement, clôture, personnel. */

export type AxeProjetApp = {
  id: string;
  code: string;
  libelle: string;
  type_axe?: string;
  actif?: boolean;
  date_ouverture?: string | null;
  date_debut_preparation?: string | null;
  date_debut_execution?: string | null;
  date_fin?: string | null;
  clos?: boolean;
  date_cloture?: string | null;
};

export type SoldesNatifApp = {
  recusUsd: number;
  recusCdf: number;
  utilisesUsd: number;
  utilisesCdf: number;
  disponibleUsd: number;
  disponibleCdf: number;
};

export type AutorisationEngagementApp = {
  id: string;
  axe_projet_id: string;
  devise: string;
  montant: number;
  source: string;
  motif: string;
  utilisateur_nom?: string | null;
};

export type PersonnelApp = {
  id: string;
  code: string;
  nom: string;
  fonction?: string | null;
  salaire_base_mois?: number | string | null;
  jours_ouvrables_defaut?: number;
  devise?: string | null;
  axe_projet_id?: string | null;
};

export type EtatClotureApp = {
  projet?: {
    id: string;
    code: string;
    libelle: string;
    dateOuverture?: string | null;
    dateDebutPreparation?: string | null;
    dateDebutExecution?: string | null;
    dateFin?: string | null;
    clos?: boolean;
    dateCloture?: string | null;
  } | null;
  soldes?: {
    numero: string;
    libelle: string;
    devise: string;
    debit: number;
    credit: number;
    solde: number;
  }[];
  fondsNonConsommes?: { compte: string; usd: number; cdf: number }[];
  engagements?: { usd: number; cdf: number };
  piecesProposees?: {
    devise: string;
    debitNumero: string;
    creditNumero: string;
    montant: number;
  }[];
  alertes?: string[];
  reliquat?: { usd: number; cdf: number; aReliquat: boolean };
  projetsCibles?: { id: string; code: string; libelle: string }[];
};

export function escHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function moneyDevApp(n: number, devise: string): string {
  return `${Number(n || 0).toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${devise}`;
}

export function dateAffichee(raw: string | null | undefined): string {
  return raw || "à saisir";
}

/** Comme le web : exercice ouvert le plus récent par date de début. */
export function exerciceCourantDepuisListe<T extends {
  id?: string;
  code?: string;
  libelle?: string;
  cloture?: boolean;
  date_debut?: string | null;
  dateDebut?: string | null;
}>(list: T[] | null | undefined): T | null {
  const tries = [...(list || [])].sort((a, b) =>
    String(b.date_debut || b.dateDebut || "").localeCompare(String(a.date_debut || a.dateDebut || ""))
  );
  return tries.find((e) => !e.cloture) || tries[0] || null;
}

export function libellePhaseApp(phase: string | null | undefined): string {
  if (phase === "preparation") return "Préparation";
  if (phase === "execution") return "Exécution";
  return "";
}

export function soldesNatifOf(sol: {
  natif?: Partial<SoldesNatifApp> | null;
  fondsDecaisses?: number;
  fondsUtilises?: number;
  fondsDisponible?: number;
} | null | undefined): SoldesNatifApp {
  const n = sol?.natif;
  if (n) {
    return {
      recusUsd: Number(n.recusUsd || 0),
      recusCdf: Number(n.recusCdf || 0),
      utilisesUsd: Number(n.utilisesUsd || 0),
      utilisesCdf: Number(n.utilisesCdf || 0),
      disponibleUsd: Number(n.disponibleUsd || 0),
      disponibleCdf: Number(n.disponibleCdf || 0),
    };
  }
  return {
    recusUsd: 0,
    recusCdf: Number(sol?.fondsDecaisses || 0),
    utilisesUsd: 0,
    utilisesCdf: Number(sol?.fondsUtilises || 0),
    disponibleUsd: 0,
    disponibleCdf: Number(sol?.fondsDisponible || 0),
  };
}

export function htmlFondsUsdPuisCdf(sol: Parameters<typeof soldesNatifOf>[0]): string {
  const n = soldesNatifOf(sol);
  return `${moneyDevApp(n.disponibleUsd, "USD")} · ${moneyDevApp(n.disponibleCdf, "CDF")}`;
}

export function phraseClotureProjet(code: string): string {
  return `clôturer le projet ${code}`;
}

export function typesTiersSansAgent(): string[] {
  return ["fournisseur", "client", "prestataire", "autre"];
}

export function htmlNouveauProjet(opts: {
  canWrite: boolean;
  online: boolean;
  edit: AxeProjetApp | null;
  bailleurs: { id: string; code: string; libelle: string }[];
  bailleurIds: string[];
}): string {
  if (!opts.canWrite) {
    return `<p class="hint">Lecture seule — seul l’ordonnateur ou le validateur peut créer ou modifier les projets.</p>`;
  }
  const e = opts.edit;
  const title = e ? "Modifier le projet" : "Nouveau projet";
  const cases = opts.bailleurs
    .map((b) => {
      const checked = opts.bailleurIds.includes(b.id) ? " checked" : "";
      return `<label style="display:block"><input type="checkbox" name="bailleurIds" value="${escHtml(b.id)}"${checked}/> ${escHtml(b.code)} — ${escHtml(b.libelle)}</label>`;
    })
    .join("") || "Aucun bailleur actif — créez-en un dans Paramètres → Bailleurs.";
  return `<form id="f-projet" class="grid-2" style="margin-top:.75rem">
    <input type="hidden" name="id" id="projet-id" value="${escHtml(e?.id || "")}"/>
    <h3 style="grid-column:1/-1">${title}</h3>
    <div><label>Code</label><input name="code" id="projet-code" required maxlength="40" placeholder="PRJ-EXEMPLE" value="${escHtml(e?.code || "")}" ${e?.code === "PRJ-DN03" ? "disabled" : ""}/></div>
    <div><label>Libellé</label><input name="libelle" id="projet-libelle" required maxlength="200" placeholder="Nom du projet" value="${escHtml(e?.libelle || "")}"/></div>
    <div><label><input type="checkbox" name="actif" id="projet-actif"${e && e.actif === false ? "" : " checked"}/> Actif</label></div>
    <div><label>Date d’ouverture</label><input name="dateOuverture" id="projet-ouverture" type="date" required value="${escHtml(e?.date_ouverture || "")}"/></div>
    <div><label>Début de préparation</label><input name="dateDebutPreparation" id="projet-preparation" type="date" required value="${escHtml(e?.date_debut_preparation || "")}"/></div>
    <div><label>Début d’exécution</label><input name="dateDebutExecution" id="projet-execution" type="date" required value="${escHtml(e?.date_debut_execution || "")}"/></div>
    <div><label>Date de fin</label><input name="dateFin" id="projet-fin" type="date" required value="${escHtml(e?.date_fin || "")}" ${e?.date_fin ? "disabled" : ""}/></div>
    <div style="grid-column:1/-1"><label>Bailleurs du projet (au moins un si le projet est actif)</label>${cases}</div>
    <div style="display:flex;align-items:flex-end;gap:.5rem">
      <button type="submit" ${opts.online ? "" : "disabled"}>${e ? "Mettre à jour" : "Enregistrer"}</button>
      ${e ? `<button type="button" class="secondary" id="btn-projet-annuler">Annuler</button>` : ""}
    </div>
  </form>
  <p class="hint">Les quatre dates sont obligatoires. Un projet actif sans bailleur est refusé. L’enregistrement demande la connexion. La date de fin déjà enregistrée se change par une prorogation.</p>`;
}

export function htmlEngagementAvantFonds(opts: {
  canWrite: boolean;
  online: boolean;
  projets: AxeProjetApp[];
  autorisations: AutorisationEngagementApp[];
}): string {
  const options = opts.projets
    .filter((p) => p.actif !== false && !p.clos)
    .map((p) => `<option value="${escHtml(p.id)}">${escHtml(p.code)} — ${escHtml(p.libelle)}</option>`)
    .join("");
  const rows = opts.autorisations
    .map((a) => {
      const projet = opts.projets.find((p) => p.id === a.axe_projet_id);
      const base = a.source === "facture_bailleur" ? "Facture bailleur impayée" : "Somme décidée";
      return `<tr><td>${escHtml(projet?.code || a.axe_projet_id)}</td><td>${escHtml(a.devise)}</td><td class="num">${moneyDevApp(Number(a.montant || 0), a.devise || "USD")}</td><td>${escHtml(base)}</td><td>${escHtml(a.motif)}</td><td>${escHtml(a.utilisateur_nom || "—")}</td></tr>`;
    })
    .join("") || `<tr><td colspan="6">Aucun plafond d’engagement autorisé.</td></tr>`;
  const form = opts.canWrite
    ? `<form id="f-engagement" class="grid-2" style="margin-top:.75rem">
        <div><label>Projet</label><select name="axeProjetId" required><option value="">Choisir</option>${options}</select></div>
        <div><label>Devise</label><select name="devise"><option value="USD">USD</option><option value="CDF">CDF</option></select></div>
        <div><label>Plafond</label><input name="montant" required inputmode="decimal"/></div>
        <div><label>Base</label><select name="source"><option value="somme_decidee">Somme décidée</option><option value="facture_bailleur">Facture bailleur impayée</option></select></div>
        <div><label>Motif</label><input name="motif" required maxlength="400"/></div>
        <div style="display:flex;align-items:flex-end"><button type="submit" ${opts.online ? "" : "disabled"}>Autoriser le plafond</button></div>
      </form>`
    : `<p class="hint">Lecture seule. L’autorisation est réservée à l’ordonnateur et au validateur.</p>`;
  return `<section id="engagement-avant-fonds" style="margin-top:1rem">
    <h3>Engagement avant fonds</h3>
    <p class="hint">L’ordonnateur ou le validateur autorise un plafond par projet et par devise, sur une facture bailleur encore impayée ou sur une somme décidée. Le motif est obligatoire. Les fonds disponibles ne bougent pas. Le paiement reste bloqué sans fonds reçus.</p>
    ${form}
    <table style="margin-top:.75rem"><thead><tr><th>Projet</th><th>Devise</th><th>Plafond</th><th>Base</th><th>Motif</th><th>Par</th></tr></thead>
    <tbody>${rows}</tbody></table>
  </section>`;
}

export function htmlClotureProjet(opts: {
  canClose: boolean;
  canChooseFonds?: boolean;
  online: boolean;
  projets: AxeProjetApp[];
  projetId: string;
  dateCloture: string;
  etat: EtatClotureApp | null;
}): string {
  const options = opts.projets
    .map((p) => `<option value="${escHtml(p.id)}"${p.id === opts.projetId ? " selected" : ""}>${escHtml(p.code)} — ${escHtml(p.libelle)}${p.clos ? " (clos)" : ""}</option>`)
    .join("");
  const etat = opts.etat;
  const soldes = (etat?.soldes || [])
    .map(
      (s) =>
        `<tr><td>${escHtml(s.numero)}</td><td>${escHtml(s.libelle)}</td><td>${escHtml(s.devise)}</td><td class="num">${moneyDevApp(s.debit, s.devise)}</td><td class="num">${moneyDevApp(s.credit, s.devise)}</td><td class="num">${moneyDevApp(s.solde, s.devise)}</td></tr>`
    )
    .join("") || `<tr><td colspan="6">Aucun mouvement. ${moneyDevApp(0, "USD")} · ${moneyDevApp(0, "CDF")}</td></tr>`;
  const fonds = (etat?.fondsNonConsommes || [])
    .map((f) => `<tr><td>${escHtml(f.compte)}</td><td class="num">${moneyDevApp(f.usd, "USD")}</td><td class="num">${moneyDevApp(f.cdf, "CDF")}</td></tr>`)
    .join("") || `<tr><td colspan="3">${moneyDevApp(0, "USD")} · ${moneyDevApp(0, "CDF")}</td></tr>`;
  const pieces = (etat?.piecesProposees || [])
    .map(
      (p) =>
        `<tr><td>${escHtml(p.devise)}</td><td>${escHtml(p.debitNumero)}</td><td>${escHtml(p.creditNumero)}</td><td class="num">${moneyDevApp(p.montant, p.devise)}</td></tr>`
    )
    .join("") || `<tr><td colspan="4">Aucun fonds non consommé. ${moneyDevApp(0, "USD")} · ${moneyDevApp(0, "CDF")}</td></tr>`;
  const projet = etat?.projet;
  const phrase = projet ? phraseClotureProjet(projet.code) : "";
  const aReliquat = Boolean(etat?.reliquat?.aReliquat);
  const choixHtml =
    aReliquat && !projet?.clos
      ? `<div style="margin-top:.75rem">
          <p>Le rapport est produit. L’ordonnateur choisit ensuite le sort des fonds non utilisés.</p>
          ${
            opts.canChooseFonds
              ? `<label><input type="radio" name="choixFonds" value="retour_bailleur"/> Retour au bailleur</label>
          <label><input type="radio" name="choixFonds" value="fonds_propres"/> Réaffectation aux fonds propres, avec accord du bailleur</label>
          <label><input type="radio" name="choixFonds" value="transfert_projet"/> Transfert vers un autre projet</label>
          <label>Accord du bailleur <input name="accordBailleur" id="cloture-accord-bailleur"/></label>
          <label>Projet destinataire
            <select name="projetCibleId" id="cloture-projet-cible">
              <option value="">Choisir un projet ouvert</option>
              ${(etat?.projetsCibles || [])
                .map((p) => `<option value="${escHtml(p.id)}">${escHtml(p.code)} — ${escHtml(p.libelle)}</option>`)
                .join("")}
            </select>
          </label>`
              : `<p>Le choix des fonds non utilisés est réservé à l’ordonnateur.</p>`
          }
        </div>`
      : "";
  const peutConfirmer =
    opts.canClose && projet && !projet.clos && (!aReliquat || Boolean(opts.canChooseFonds));
  const confirm =
    peutConfirmer
      ? `<form id="f-cloture-projet" style="margin-top:.75rem">
          ${choixHtml}
          <label>Pour confirmer, saisir : ${escHtml(phrase)}</label>
          <input name="confirmation" id="cloture-projet-confirmation"/>
          <button type="submit" ${opts.online ? "" : "disabled"}>Clôturer le projet</button>
        </form>
        <p class="hint">Lire les soldes ne clôture pas le projet. La clôture d’exercice reste un autre écran.</p>`
      : `${choixHtml}<p class="hint">Consultation seule.</p>`;
  return `<section id="cloture-projet" style="margin-top:1rem">
    <h3>Clôture de projet</h3>
    <p class="hint">Distincte de la clôture d’exercice. Soldes natifs USD puis CDF. Fonds 162 à 164 et 462 à 464. Un projet clos n’accepte plus d’écriture. La consultation reste ouverte.</p>
    <div class="grid-2">
      <div><label>Projet</label><select id="cloture-projet-id">${options || `<option value="">Aucun projet</option>`}</select></div>
      <div><label>Date de clôture</label><input id="cloture-projet-date" type="date" value="${escHtml(opts.dateCloture)}"/></div>
    </div>
    <div class="actions" style="margin-top:.5rem">
      <button type="button" id="btn-lire-cloture-projet" ${opts.online ? "" : "disabled"}>Lire les soldes</button>
    </div>
    ${
      projet
        ? `<p class="hint">Ouverture ${escHtml(dateAffichee(projet.dateOuverture))} · préparation ${escHtml(dateAffichee(projet.dateDebutPreparation))} · exécution ${escHtml(dateAffichee(projet.dateDebutExecution))} · fin ${escHtml(dateAffichee(projet.dateFin))}${projet.clos ? " · clos" : ""}</p>`
        : `<p class="hint">Choisissez le projet, puis lisez les soldes. Rien n’est confirmé tant que la phrase n’est pas saisie.</p>`
    }
    ${(etat?.alertes || []).map((a) => `<p>${escHtml(a)}</p>`).join("")}
    <h4>Soldes du projet</h4>
    <table><thead><tr><th>Compte</th><th>Libellé</th><th>Devise</th><th>Débit</th><th>Crédit</th><th>Solde</th></tr></thead><tbody>${soldes}</tbody></table>
    <h4>Fonds non consommés</h4>
    <table><thead><tr><th>Compte</th><th>USD</th><th>CDF</th></tr></thead><tbody>${fonds}</tbody></table>
    <p>Engagements ouverts : ${moneyDevApp(etat?.engagements?.usd || 0, "USD")} · ${moneyDevApp(etat?.engagements?.cdf || 0, "CDF")}</p>
    <h4>Pièces proposées</h4>
    <table><thead><tr><th>Devise</th><th>Débit</th><th>Crédit</th><th>Montant</th></tr></thead><tbody>${pieces}</tbody></table>
    ${confirm}
  </section>`;
}

export function htmlPersonnel(opts: {
  canWrite: boolean;
  online: boolean;
  fiches: PersonnelApp[];
  projets: AxeProjetApp[];
  titre: string;
}): string {
  const projets = opts.projets
    .map((p) => `<option value="${escHtml(p.id)}">${escHtml(p.code)} — ${escHtml(p.libelle)}</option>`)
    .join("");
  const rows = opts.fiches
    .map((f) => {
      const projet = opts.projets.find((p) => p.id === f.axe_projet_id);
      const affectation = projet ? `${projet.code} — ${projet.libelle}` : "Personnel de l’organisation";
      const devise = String(f.devise || "CDF").toUpperCase() === "USD" ? "USD" : "CDF";
      const base = f.salaire_base_mois != null ? moneyDevApp(Number(f.salaire_base_mois), devise) : "—";
      return `<tr><td>${escHtml(f.code)}</td><td>${escHtml(f.nom)}</td><td>${escHtml(f.fonction || "—")}</td><td>${escHtml(affectation)}</td><td>${escHtml(devise)}</td><td class="num">${base}</td></tr>`;
    })
    .join("") || `<tr><td colspan="6">Aucune fiche de personnel en cache — chargez le personnel.</td></tr>`;
  const form = opts.canWrite
    ? `<form id="f-personnel" class="grid-2" style="margin-top:.75rem">
        <div><label>Code</label><input name="code" required maxlength="40"/></div>
        <div><label>Nom</label><input name="nom" required maxlength="200"/></div>
        <div><label>Fonction</label><input name="fonction" placeholder="ex. ajusteur"/></div>
        <div><label>Affectation</label><select name="axeProjetId"><option value="">Personnel de l’organisation</option>${projets}</select></div>
        <div><label>Salaire base / jour</label><input name="salaireBaseJour" type="number" step="0.01" min="0"/></div>
        <div><label>Salaire base / mois</label><input name="salaireBaseMois" type="number" step="0.01" min="0"/></div>
        <div><label>Devise de paie</label><select name="devise"><option value="USD">USD</option><option value="CDF">CDF</option></select></div>
        <div><label>Jours ouvrables (défaut)</label><input name="joursOuvrables" type="number" min="1" value="26"/></div>
        <div style="display:flex;align-items:flex-end"><button type="submit" ${opts.online ? "" : "disabled"}>Ajouter le personnel</button></div>
      </form>
      <p class="hint">La fonction est libre. Le personnel s’ajoute ici, pas dans l’Auxiliaire.</p>`
    : `<p class="hint">Lecture seule — votre rôle ne permet pas d’ajouter le personnel.</p>`;
  return `<h2>${escHtml(opts.titre)}</h2>
    <p class="page-sub">Le personnel s’ajoute et se modifie ici. L’Auxiliaire sert aux fournisseurs et aux autres tiers.</p>
    <div class="actions">
      <button type="button" id="btn-rh-personnel" ${opts.online ? "" : "disabled"}>Charger le personnel</button>
    </div>
    <table style="margin-top:.75rem"><thead><tr><th>Code</th><th>Nom</th><th>Fonction</th><th>Affectation</th><th>Devise</th><th class="num">Base mois</th></tr></thead>
    <tbody>${rows}</tbody></table>
    ${form}`;
}
