/** États de suivi et relances calculés sur le cache local. CDF et USD restent séparés. */

export type VueSuivi =
  | "grand-livre-tiers"
  | "balance-tiers"
  | "balance-agee"
  | "echeancier"
  | "justificatif"
  | "analytique";

type LigneSnap = {
  id?: string;
  compte_id?: string;
  compteId?: string;
  debit?: number;
  credit?: number;
  devise?: string;
  lettrage?: string | null;
  tiers_id?: string | null;
  tiersId?: string | null;
  libelle?: string | null;
  axe_projet_id?: string | null;
  axeProjetId?: string | null;
  axe_fonds_id?: string | null;
  axeFondsId?: string | null;
  axe_bailleur_id?: string | null;
  axeBailleurId?: string | null;
};

type EcritureSnap = {
  id?: string;
  date_ecriture?: string;
  date?: string;
  journal_code?: string;
  journal?: string;
  journal_id?: string;
  numero?: number;
  libelle?: string;
  piece?: string | null;
  lignes?: LigneSnap[];
};

type Snap = {
  comptes?: { id: string; numero?: string; devise?: string }[];
  journaux?: any[];
  tiers?: any[];
  ecritures?: any[];
  axes?: any[];
};

export type MouvementLocal = {
  tiersId: string;
  date: string;
  debit: number;
  credit: number;
  devise: "CDF" | "USD";
  lettrage: string;
  journal: string;
  numero: number;
  libelle: string;
  piece: string;
  compte: string;
  ligneId: string;
  ecritureId: string;
  dateEcheance: string;
};

export type EcheanceLocale = {
  ecriture_constatation_id?: string | null;
  ecritureConstatationId?: string | null;
  date_echeance?: string | null;
  dateEcheance?: string | null;
  regle?: boolean;
};

function deviseNative(value: string | undefined): "CDF" | "USD" {
  return String(value || "CDF").trim().toUpperCase() === "USD" ? "USD" : "CDF";
}

function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

function joursEntre(debut: string, fin: string): number {
  const a = Date.parse(`${debut}T00:00:00Z`);
  const b = Date.parse(`${fin}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return 0;
  return Math.round((b - a) / 86400000);
}

function estRemiseAZero(m: MouvementLocal): boolean {
  const t = `${m.piece || ""} ${m.libelle || ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return (
    t.includes("reset-tresorerie") ||
    t.includes("cp-reset") ||
    t.includes("remise a zero tresorerie") ||
    t.includes("contrepass reset")
  );
}

function dateAge(m: MouvementLocal): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(m.dateEcheance) ? m.dateEcheance : m.date;
}

function rattacherEcheances(mouvements: MouvementLocal[], echeances: EcheanceLocale[]): MouvementLocal[] {
  const parEcriture = new Map<string, string>();
  for (const echeance of echeances) {
    const id = String(echeance.ecriture_constatation_id || echeance.ecritureConstatationId || "").trim();
    const date = String(echeance.date_echeance || echeance.dateEcheance || "").trim();
    if (!id || echeance.regle || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const actuelle = parEcriture.get(id);
    if (!actuelle || date < actuelle) parEcriture.set(id, date);
  }
  return mouvements.map((m) => {
    const dateEcheance = m.ecritureId ? parEcriture.get(m.ecritureId) || "" : "";
    return dateEcheance ? { ...m, dateEcheance } : m;
  });
}

export function dateDuJour(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lubumbashi" });
}

function journalDe(e: EcritureSnap, snap: Snap): string {
  return (
    e.journal_code ||
    e.journal ||
    (snap.journaux || []).find((j) => j.id === e.journal_id)?.code ||
    ""
  );
}

export function mouvementsDesTiers(snap: Snap): MouvementLocal[] {
  const comptes = snap.comptes || [];
  const out: MouvementLocal[] = [];
  for (const t of snap.tiers || []) {
    if (t.actif === false || !t.id) continue;
    const collectif = String(t.compte_id || "").trim();
    for (const e of snap.ecritures || []) {
      for (const l of e.lignes || []) {
        const tid = String(l.tiers_id || l.tiersId || "").trim();
        const compteId = String(l.compte_id || l.compteId || "").trim();
        const collectifExclusif =
          !!collectif &&
          (snap.tiers || []).filter(
            (autre) => autre.actif !== false && String(autre.compte_id || "").trim() === collectif
          ).length === 1;
        const lie = tid === t.id || (!tid && collectifExclusif && compteId === collectif);
        if (!lie) continue;
        const compte = comptes.find((c) => c.id === compteId);
        out.push({
          tiersId: t.id,
          date: String(e.date_ecriture || e.date || ""),
          debit: Number(l.debit || 0),
          credit: Number(l.credit || 0),
          devise: deviseNative(l.devise || compte?.devise),
          lettrage: String(l.lettrage || ""),
          journal: journalDe(e, snap),
          numero: Number(e.numero || 0),
          libelle: String(l.libelle || e.libelle || ""),
          piece: String(e.piece || ""),
          compte: String(compte?.numero || ""),
          ligneId: String(l.id || ""),
          ecritureId: String(e.id || ""),
          dateEcheance: "",
        });
      }
    }
  }
  return out;
}

export function mouvementsDuCompte(snap: Snap, compteId: string): MouvementLocal[] {
  const comptes = snap.comptes || [];
  const compte = comptes.find((c) => c.id === compteId);
  const out: MouvementLocal[] = [];
  for (const e of snap.ecritures || []) {
    for (const l of e.lignes || []) {
      const id = String(l.compte_id || l.compteId || "");
      if (id !== compteId) continue;
      out.push({
        tiersId: String(l.tiers_id || l.tiersId || ""),
        date: String(e.date_ecriture || e.date || ""),
        debit: Number(l.debit || 0),
        credit: Number(l.credit || 0),
        devise: deviseNative(l.devise || compte?.devise),
        lettrage: String(l.lettrage || ""),
        journal: journalDe(e, snap),
        numero: Number(e.numero || 0),
        libelle: String(l.libelle || e.libelle || ""),
        piece: String(e.piece || ""),
        compte: String(compte?.numero || ""),
        ligneId: String(l.id || `${e.id || ""}:${out.length}`),
        ecritureId: String(e.id || ""),
        dateEcheance: "",
      });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.numero - b.numero);
}

function nomTiers(snap: Snap, id: string): string {
  const t = (snap.tiers || []).find((x) => x.id === id);
  return t ? `${t.code || ""} — ${t.nom || ""}` : id;
}

function texteRelance(opts: {
  code: string;
  nom: string;
  devise: "CDF" | "USD";
  solde: number;
  plusAncienne: string;
  jours: number;
  aujourdhui: string;
}): string {
  const montant = Math.abs(roundMoney(opts.solde)).toFixed(2);
  const sens = opts.solde >= 0 ? "débiteur" : "créditeur";
  return [
    "DINAC — texte de relance",
    `Au ${opts.aujourdhui}`,
    "",
    `${opts.code} — ${opts.nom}`,
    `Solde encore ouvert : ${montant} ${opts.devise} ${sens}`,
    `Plus ancienne écriture non lettrée : ${opts.plusAncienne} (${opts.jours} jours)`,
    "",
    "Ce texte prépare la relance. Il n’envoie rien et ne lettre aucun mouvement.",
    "Les montants CDF et USD restent séparés.",
  ].join("\n");
}

export function htmlRelances(
  snap: Snap,
  esc: (s: string) => string,
  moneyDev: (n: number, devise?: string) => string
): string {
  const jour = dateDuJour();
  const map = new Map<string, { tiersId: string; devise: "CDF" | "USD"; debit: number; credit: number; plusAncienne: string }>();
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
  const lignes = [...map.values()]
    .map((s) => ({ ...s, solde: roundMoney(s.debit - s.credit), jours: joursEntre(s.plusAncienne, jour) }))
    .filter((s) => Math.abs(s.solde) > 0.009)
    .sort((a, b) => b.jours - a.jours);
  return `<h2>Relances</h2>
    <p class="page-sub">Soldes encore ouverts des tiers, d’après les mouvements non lettrés du tiers ou de son compte collectif, lorsque ce compte n’est utilisé que par ce tiers. CDF et USD restent séparés. Cet écran prépare un texte de relance. Il n’envoie rien, ne lettre rien et n’écrit aucune pièce. Au ${esc(jour)}.</p>
    <table><thead><tr><th>Tiers</th><th>Devise</th><th class="num">Solde ouvert</th><th>Plus ancienne</th><th class="num">Jours</th><th>Relance</th></tr></thead>
    <tbody>${
      lignes
        .map((s) => {
          const t = (snap.tiers || []).find((x) => x.id === s.tiersId);
          const texte = t
            ? `<pre class="hint" style="white-space:pre-wrap;margin:0.35rem 0 0">${esc(
                texteRelance({
                  code: String(t.code || ""),
                  nom: String(t.nom || ""),
                  devise: s.devise,
                  solde: s.solde,
                  plusAncienne: s.plusAncienne,
                  jours: s.jours,
                  aujourdhui: jour,
                })
              )}</pre>`
            : "";
          return `<tr><td>${esc(nomTiers(snap, s.tiersId))}</td><td>${esc(s.devise)}</td><td class="num">${esc(moneyDev(s.solde, s.devise))}</td><td>${esc(s.plusAncienne)}</td><td class="num">${s.jours}</td><td>${s.jours >= 30 ? "Relance à préparer" : "Suivi en cours"}${texte}</td></tr>`;
        })
        .join("") || `<tr><td colspan="6">Aucun solde de tiers à relancer.</td></tr>`
    }</tbody></table>`;
}

export function htmlEtatsSuivi(
  snap: Snap,
  vue: VueSuivi,
  tiersId: string,
  esc: (s: string) => string,
  moneyDev: (n: number, devise?: string) => string,
  journalLabel: (code: string) => string,
  echeances: EcheanceLocale[] = []
): string {
  const jour = dateDuJour();
  const mouvements = rattacherEcheances(mouvementsDesTiers(snap), echeances);
  const vues: { id: VueSuivi; label: string }[] = [
    { id: "balance-tiers", label: "Balance des tiers" },
    { id: "grand-livre-tiers", label: "Grand livre des tiers" },
    { id: "balance-agee", label: "Balance âgée" },
    { id: "echeancier", label: "Échéancier" },
    { id: "justificatif", label: "Justificatif de solde" },
    { id: "analytique", label: "Soldes analytiques" },
  ];
  const nav = vues
    .map((v) => `<button type="button" class="secondary btn-suivi-vue" data-vue="${v.id}">${esc(v.label)}</button>`)
    .join(" ");
  let corps = "";
  if (vue === "balance-tiers") {
    const map = new Map<string, { tiersId: string; devise: "CDF" | "USD"; debit: number; credit: number }>();
    for (const m of mouvements) {
      const cle = `${m.tiersId}|${m.devise}`;
      const actuel = map.get(cle) || { tiersId: m.tiersId, devise: m.devise, debit: 0, credit: 0 };
      actuel.debit = roundMoney(actuel.debit + m.debit);
      actuel.credit = roundMoney(actuel.credit + m.credit);
      map.set(cle, actuel);
    }
    const lignes = [...map.values()].filter((l) => Math.abs(l.debit) > 0.009 || Math.abs(l.credit) > 0.009);
    corps = `<table><thead><tr><th>Tiers</th><th>Devise</th><th class="num">Débit</th><th class="num">Crédit</th><th class="num">Solde</th></tr></thead><tbody>${
      lignes
        .map((l) => {
          const solde = roundMoney(l.debit - l.credit);
          return `<tr><td>${esc(nomTiers(snap, l.tiersId))}</td><td>${esc(l.devise)}</td><td class="num">${esc(moneyDev(l.debit, l.devise))}</td><td class="num">${esc(moneyDev(l.credit, l.devise))}</td><td class="num">${esc(moneyDev(solde, l.devise))}</td></tr>`;
        })
        .join("") || `<tr><td colspan="5">Aucun mouvement de tiers.</td></tr>`
    }</tbody></table>`;
  } else if (vue === "balance-agee") {
    const map = new Map<string, { tiersId: string; devise: "CDF" | "USD"; a: number; b: number; c: number; d: number; total: number }>();
    for (const m of mouvements) {
      if (m.lettrage.trim() || estRemiseAZero(m)) continue;
      const montant = roundMoney(m.debit - m.credit);
      if (Math.abs(montant) < 0.009) continue;
      const jours = joursEntre(dateAge(m), jour);
      const cle = `${m.tiersId}|${m.devise}`;
      const actuel = map.get(cle) || { tiersId: m.tiersId, devise: m.devise, a: 0, b: 0, c: 0, d: 0, total: 0 };
      if (jours <= 30) actuel.a = roundMoney(actuel.a + montant);
      else if (jours <= 60) actuel.b = roundMoney(actuel.b + montant);
      else if (jours <= 90) actuel.c = roundMoney(actuel.c + montant);
      else actuel.d = roundMoney(actuel.d + montant);
      actuel.total = roundMoney(actuel.total + montant);
      map.set(cle, actuel);
    }
    const lignes = [...map.values()].filter((l) => Math.abs(l.total) > 0.009);
    corps = `<p class="page-sub">Montants encore ouverts. L’âge part de la date d’échéance lorsqu’une échéance ouverte est liée à l’écriture, sinon de la date d’écriture. Les remises à zéro de trésorerie n’entrent pas dans ce classement.</p>
      <table><thead><tr><th>Tiers</th><th>Devise</th><th class="num">0 à 30</th><th class="num">31 à 60</th><th class="num">61 à 90</th><th class="num">Plus de 90</th><th class="num">Total</th></tr></thead><tbody>${
        lignes
          .map(
            (l) =>
              `<tr><td>${esc(nomTiers(snap, l.tiersId))}</td><td>${esc(l.devise)}</td><td class="num">${esc(moneyDev(l.a, l.devise))}</td><td class="num">${esc(moneyDev(l.b, l.devise))}</td><td class="num">${esc(moneyDev(l.c, l.devise))}</td><td class="num">${esc(moneyDev(l.d, l.devise))}</td><td class="num">${esc(moneyDev(l.total, l.devise))}</td></tr>`
          )
          .join("") || `<tr><td colspan="7">Aucun solde ouvert à classer.</td></tr>`
      }</tbody></table>`;
  } else if (vue === "echeancier") {
    const lignes = mouvements
      .filter((m) => !m.lettrage.trim() && !estRemiseAZero(m) && Math.abs(m.debit - m.credit) > 0.009)
      .sort((a, b) => dateAge(a).localeCompare(dateAge(b)) || a.date.localeCompare(b.date) || a.numero - b.numero);
    corps = `<p class="page-sub">L’âge suit la date d’échéance liée, sinon la date d’écriture. Les remises à zéro de trésorerie n’apparaissent pas ici.</p>
      <table><thead><tr><th>Date d’écriture</th><th>Échéance</th><th>Âge depuis</th><th class="num">Jours</th><th>Tiers</th><th>Journal</th><th>Pièce</th><th>Libellé</th><th>Devise</th><th class="num">Montant ouvert</th></tr></thead><tbody>${
      lignes
        .map(
          (m) =>
            `<tr><td>${esc(m.date)}</td><td>${esc(m.dateEcheance || "—")}</td><td>${m.dateEcheance ? "échéance" : "date d’écriture"}</td><td class="num">${joursEntre(dateAge(m), jour)}</td><td>${esc(nomTiers(snap, m.tiersId))}</td><td>${esc(journalLabel(m.journal))}</td><td>${esc(m.piece || "—")}</td><td>${esc(m.libelle)}</td><td>${esc(m.devise)}</td><td class="num">${esc(moneyDev(roundMoney(m.debit - m.credit), m.devise))}</td></tr>`
        )
        .join("") || `<tr><td colspan="10">Aucun mouvement de tiers encore ouvert.</td></tr>`
    }</tbody></table>`;
  } else if (vue === "grand-livre-tiers" || vue === "justificatif") {
    const tiers = (snap.tiers || []).filter((t) => t.actif !== false && t.id);
    const choix =
      vue === "justificatif"
        ? `<label>Tiers <select id="suivi-tiers"><option value="">Choisir un tiers</option>${tiers
            .map((t) => `<option value="${esc(t.id || "")}"${t.id === tiersId ? " selected" : ""}>${esc(t.code || "")} — ${esc(t.nom || "")}</option>`)
            .join("")}</select></label>`
        : "";
    const groupes = new Map<string, MouvementLocal[]>();
    for (const m of mouvements) {
      if (vue === "justificatif" && m.tiersId !== tiersId) continue;
      const cle = `${m.tiersId}|${m.devise}`;
      const liste = groupes.get(cle) || [];
      liste.push(m);
      groupes.set(cle, liste);
    }
    if (vue === "justificatif" && !tiersId) {
      corps = `${choix}<p>Choisissez un tiers pour voir le justificatif de son solde.</p>`;
    } else if (groupes.size === 0) {
      corps = `${choix}<p>Aucun mouvement de tiers.</p>`;
    } else {
      corps =
        choix +
        [...groupes.entries()]
          .map(([cle, lignes]) => {
            const [id, devise] = cle.split("|");
            let solde = 0;
            const rows = lignes
              .slice()
              .sort((a, b) => a.date.localeCompare(b.date) || a.numero - b.numero)
              .map((m) => {
                solde = roundMoney(solde + m.debit - m.credit);
                return `<tr><td>${esc(m.date)}</td><td>${esc(journalLabel(m.journal))}</td><td class="num">${m.numero}</td><td>${esc(m.compte)}</td><td>${esc(m.piece || "—")}</td><td>${esc(m.libelle)}</td><td class="num">${esc(moneyDev(m.debit, m.devise))}</td><td class="num">${esc(moneyDev(m.credit, m.devise))}</td><td class="num">${esc(moneyDev(solde, m.devise))}</td><td>${esc(m.lettrage || "—")}</td></tr>`;
              })
              .join("");
            return `<h3>${esc(nomTiers(snap, id))} · ${esc(devise)} · solde ${esc(moneyDev(solde, devise))}</h3>
              <table><thead><tr><th>Date</th><th>Journal</th><th>N°</th><th>Compte</th><th>Pièce</th><th>Libellé</th><th class="num">Débit</th><th class="num">Crédit</th><th class="num">Solde</th><th>Lettrage</th></tr></thead><tbody>${rows}</tbody></table>`;
          })
          .join("");
    }
  } else {
    const tableauAxe = (
      typeAxe: string,
      titre: string,
      colonne: string,
      sans: string,
      lire: (l: LigneSnap) => string
    ) => {
      const noms = new Map(
        (snap.axes || [])
          .filter((a) => a.type_axe === typeAxe)
          .map((a) => [a.id, `${a.code} — ${a.libelle}`])
      );
      const map = new Map<string, { axeId: string; devise: "CDF" | "USD"; debit: number; credit: number }>();
      for (const e of snap.ecritures || []) {
        for (const l of e.lignes || []) {
          const compte = (snap.comptes || []).find((c) => c.id === (l.compte_id || l.compteId));
          const devise = deviseNative(l.devise || compte?.devise);
          const axeId = lire(l) || "sans-axe";
          const cle = `${axeId}|${devise}`;
          const actuel = map.get(cle) || { axeId, devise, debit: 0, credit: 0 };
          actuel.debit = roundMoney(actuel.debit + Number(l.debit || 0));
          actuel.credit = roundMoney(actuel.credit + Number(l.credit || 0));
          map.set(cle, actuel);
        }
      }
      const lignes = [...map.values()];
      return `<h3>${esc(titre)}</h3><table><thead><tr><th>${esc(colonne)}</th><th>Devise</th><th class="num">Débit</th><th class="num">Crédit</th><th class="num">Solde</th></tr></thead><tbody>${
        lignes
          .map((l) => {
            const nom = l.axeId === "sans-axe" ? sans : noms.get(l.axeId) || l.axeId;
            return `<tr><td>${esc(nom)}</td><td>${esc(l.devise)}</td><td class="num">${esc(moneyDev(l.debit, l.devise))}</td><td class="num">${esc(moneyDev(l.credit, l.devise))}</td><td class="num">${esc(moneyDev(roundMoney(l.debit - l.credit), l.devise))}</td></tr>`;
          })
          .join("") || `<tr><td colspan="5">Aucun mouvement.</td></tr>`
      }</tbody></table>`;
    };
    corps =
      tableauAxe("projet", "Soldes par projet", "Projet", "Sans projet", (l) =>
        String(l.axe_projet_id || l.axeProjetId || "").trim()
      ) +
      tableauAxe("fonds", "Soldes par fonds", "Fonds", "Sans fonds", (l) =>
        String(l.axe_fonds_id || l.axeFondsId || "").trim()
      ) +
      tableauAxe("bailleur", "Soldes par bailleur", "Bailleur", "Sans bailleur", (l) =>
        String(l.axe_bailleur_id || l.axeBailleurId || "").trim()
      );
  }
  return `<h2>États de suivi</h2>
    <p class="page-sub">Grand livre et balance des tiers, balance âgée, échéancier, justificatif de solde et soldes par projet, fonds et bailleur. CDF et USD restent séparés. L’âge part de la date d’échéance lorsqu’une échéance ouverte est liée à l’écriture, sinon de la date d’écriture. Les remises à zéro de trésorerie restent hors de la balance âgée et de l’échéancier. Cet écran n’écrit aucune pièce. Au ${esc(jour)}.</p>
    <div class="actions">${nav}</div>
    ${corps}`;
}

export function htmlLettrageComptes(
  snap: Snap,
  compteId: string,
  proposition: string,
  canWrite: boolean,
  esc: (s: string) => string,
  moneyDev: (n: number, devise?: string) => string,
  journalLabel: (code: string) => string
): string {
  const comptes = (snap.comptes || []).filter((c) => c.id);
  const mouvements = compteId ? mouvementsDuCompte(snap, compteId) : [];
  return `<h2>Lettrage des comptes</h2>
    <p class="page-sub">Lettrage d’un compte du plan. CDF avec CDF, USD avec USD, sans conversion. Le pré-lettrage reste provisoire. Un écart dans la même devise peut être proposé. Rien n’est lettré tant que les rapprochements ne sont pas validés. Le lettrage des tiers reste dans Auxiliaire.</p>
    <label>Compte <input id="lettrage-compte" list="dl-lettrage-compte" value="${esc((comptes.find((c) => c.id === compteId) as { numero?: string } | undefined)?.numero || "")}" placeholder="Numéro de compte" autocomplete="off"/><datalist id="dl-lettrage-compte">${comptes
      .map((c) => `<option value="${esc(c.numero || "")}">${esc((c as { libelle?: string }).libelle || "")}</option>`)
      .join("")}</datalist></label>
    <table><thead><tr><th>Date</th><th>Journal</th><th>N°</th><th>Libellé</th><th>Devise</th><th class="num">Débit</th><th class="num">Crédit</th><th>Lettrage</th></tr></thead>
    <tbody>${
      mouvements
        .map(
          (m) =>
            `<tr><td>${esc(m.date)}</td><td>${esc(journalLabel(m.journal))}</td><td class="num">${m.numero}</td><td>${esc(m.libelle)}</td><td>${esc(m.devise)}</td><td class="num">${esc(moneyDev(m.debit, m.devise))}</td><td class="num">${esc(moneyDev(m.credit, m.devise))}</td><td>${esc(m.lettrage || "—")}</td></tr>`
        )
        .join("") || `<tr><td colspan="8">${compteId ? "Aucun mouvement sur ce compte." : "Choisissez un compte."}</td></tr>`
    }</tbody></table>
    <div class="actions">
      <button type="button" class="secondary" id="btn-pre-lettrage-compte">Proposer le pré-lettrage</button>
      <button type="button" class="secondary" id="btn-proposer-compte">Proposer les rapprochements</button>
      ${
        canWrite
          ? `<button type="button" class="secondary" id="btn-retenir-pre-compte">Retenir le pré-lettrage proposé</button>
      <button type="button" class="secondary" id="btn-confirmer-pre-compte">Passer le pré-lettrage en définitif</button>
      <button type="button" id="btn-lettrer-compte">Lettrer les rapprochements proposés</button>`
          : `<p class="hint">Consultation seule. Vous pouvez proposer un pré-lettrage ou un rapprochement, sans rien enregistrer.</p>`
      }
    </div>
    ${proposition ? `<p class="okmsg">${esc(proposition)}</p>` : ""}`;
}
