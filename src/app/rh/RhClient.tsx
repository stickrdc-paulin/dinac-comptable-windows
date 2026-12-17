"use client";

import { FormEvent, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  RH_AGENT_TYPE_LABELS,
  RH_ELEMENT_TYPE_LABELS,
  RH_STATUT_LABELS,
  calculerBulletin,
  type RhStatut,
} from "@/lib/rh";
import {
  alerteSousSmig,
  isSmigDefined,
  plancherSmig,
  salairesDepuisCoeff,
  type RhSmig,
} from "@/lib/rh-smig";
import { beginSubmit, endSubmit } from "@/lib/submit-guard";
import type { RhComptesParams } from "@/lib/rh-comptes";
import { PaiementMoisPanel } from "./PaiementMoisPanel";

type BaremeEchelon = {
  id: string;
  classification: string;
  echelon: string;
  libelle: string | null;
  coeff_smig: string | null;
  salaire_base_jour: string | null;
  salaire_base_mois: string | null;
};

type Agent = {
  id: string;
  code: string;
  nom: string;
  type_agent: string;
  matricule: string | null;
  telephone: string | null;
  actif: boolean;
  fonction?: string | null;
  departement?: string | null;
  bareme_id?: string | null;
  salaire_base_jour?: string | null;
  salaire_base_mois?: string | null;
  indemnite_logement?: string | null;
  indemnite_transport?: string | null;
  jours_ouvrables_defaut?: number;
};

type Paiement = {
  id: string;
  agent_id: string;
  periode: string;
  type_element: string;
  libelle: string;
  montant: string;
  statut: string;
  date_prevue: string | null;
  date_paiement: string | null;
  notes: string | null;
  ecriture_id: string | null;
  agent_code: string;
  agent_nom: string;
  type_agent: string;
  jours_pointes?: string | null;
  net_a_payer?: string | null;
};

type Compte = { id: string; numero: string; libelle: string };
type Axe = { id: string; code: string; libelle: string; type_axe: string };

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function currentPeriode() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function money(v: number) {
  return v.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function agentNums(a: Agent) {
  return {
    salaire_base_jour: a.salaire_base_jour != null ? Number(a.salaire_base_jour) : null,
    salaire_base_mois: a.salaire_base_mois != null ? Number(a.salaire_base_mois) : null,
    indemnite_logement: a.indemnite_logement != null ? Number(a.indemnite_logement) : 0,
    indemnite_transport:
      a.indemnite_transport != null ? Number(a.indemnite_transport) : 0,
    jours_ouvrables_defaut: a.jours_ouvrables_defaut ?? 26,
  };
}

export function RhClient({
  agents: initialAgents,
  paiements,
  comptes,
  axes = [],
  bareme: initialBareme,
  smig,
  rhComptes,
  periode,
  statut,
  initialAgentId,
  canWrite,
}: {
  agents: Agent[];
  paiements: Paiement[];
  comptes: Compte[];
  axes?: Axe[];
  bareme: BaremeEchelon[];
  smig: RhSmig;
  rhComptes: RhComptesParams;
  periode: string;
  statut: string;
  initialAgentId?: string;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [agents, setAgents] = useState(initialAgents);
  const [bareme] = useState(initialBareme);
  const smigOk = isSmigDefined(smig);
  const [msg, setMsg] = useState("");
  const [erreur, setErreur] = useState("");
  const [busyPaiement, setBusyPaiement] = useState(false);
  const [busyCompta, setBusyCompta] = useState(false);
  const paiementLock = useRef(false);
  const comptaLock = useRef(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [ficheId, setFicheId] = useState<string | null>(
    initialAgentId || null
  );
  const [joursPointes, setJoursPointes] = useState("");
  const [bulletinPeriode, setBulletinPeriode] = useState(
    periode || currentPeriode()
  );
  const [ficheBaremeId, setFicheBaremeId] = useState("");
  const [ficheBaseJour, setFicheBaseJour] = useState("");
  const [ficheBaseMois, setFicheBaseMois] = useState("");

  const actifs = useMemo(() => agents.filter((a) => a.actif), [agents]);
  const charges = comptes.filter((c) => c.numero.startsWith("6"));
  const reglements = comptes.filter(
    (c) => c.numero.startsWith("4") || c.numero.startsWith("5")
  );
  const axesProjet = axes.filter((a) => a.type_axe === "projet");
  const fiche = agents.find((a) => a.id === ficheId) || null;

  function ouvrirFiche(a: Agent) {
    setFicheId(a.id);
    setJoursPointes(String(a.jours_ouvrables_defaut || 26));
    setFicheBaremeId(a.bareme_id || "");
    setFicheBaseJour(a.salaire_base_jour || "");
    setFicheBaseMois(a.salaire_base_mois || "");
  }

  function appliquerBaremeSurFiche(baremeId: string) {
    setFicheBaremeId(baremeId);
    const e = bareme.find((b) => b.id === baremeId);
    if (!e) return;
    const coeff =
      e.coeff_smig != null && Number(e.coeff_smig) > 0
        ? Number(e.coeff_smig)
        : null;
    if (coeff != null && smigOk) {
      const calc = salairesDepuisCoeff(coeff, smig);
      setFicheBaseJour(calc.baseJour != null ? String(calc.baseJour) : "");
      setFicheBaseMois(calc.baseMois != null ? String(calc.baseMois) : "");
      return;
    }
    if (!smigOk) {
      setErreur(
        "SMIG non défini : ouvrez Paramètres RH pour l’enregistrer avant d’appliquer un échelon."
      );
      setFicheBaremeId("");
      return;
    }
    if (e.salaire_base_jour) setFicheBaseJour(e.salaire_base_jour);
    if (e.salaire_base_mois) setFicheBaseMois(e.salaire_base_mois);
  }

  const alerteFicheSmig = useMemo(() => {
    if (!smigOk) return null;
    return alerteSousSmig({
      baseJour: ficheBaseJour ? Number(ficheBaseJour) : null,
      baseMois: ficheBaseMois ? Number(ficheBaseMois) : null,
      smig,
    });
  }, [ficheBaseJour, ficheBaseMois, smig, smigOk]);

  const bulletin = useMemo(() => {
    if (!fiche) return null;
    const nums = agentNums(fiche);
    const jDef = nums.jours_ouvrables_defaut || 26;
    const jp = Number(joursPointes);
    return calculerBulletin({
      agent: nums,
      periode: bulletinPeriode,
      joursPointes: Number.isFinite(jp) && jp > 0 ? jp : jDef,
      primes: paiements
        .filter(
          (p) =>
            p.agent_id === fiche.id &&
            p.periode === bulletinPeriode &&
            p.type_element === "prime" &&
            p.statut !== "annule"
        )
        .reduce((s, p) => s + Number(p.montant || 0), 0),
    });
  }, [fiche, joursPointes, bulletinPeriode, paiements]);

  function toggle(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function printBulletin() {
    document.body.classList.add("print-rh");
    window.print();
    setTimeout(() => document.body.classList.remove("print-rh"), 400);
  }

  async function creerAgent(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setErreur("");
    setMsg("");
    const fd = new FormData(form);
    const floor = smigOk ? plancherSmig(smig) : null;
    const res = await fetch("/api/rh/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: fd.get("code"),
        nom: fd.get("nom"),
        typeAgent: fd.get("typeAgent"),
        matricule: fd.get("matricule") || null,
        telephone: fd.get("telephone") || null,
        fonction: fd.get("fonction") || null,
        departement: fd.get("departement") || null,
        salaireBaseJour: fd.get("salaireBaseJour") || floor?.baseJour || null,
        salaireBaseMois: fd.get("salaireBaseMois") || floor?.baseMois || null,
        indemniteLogement: fd.get("indemniteLogement") || 0,
        indemniteTransport: fd.get("indemniteTransport") || 0,
        joursOuvrablesDefaut: fd.get("joursOuvrables") || 26,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Création agent impossible.");
      return;
    }
    form.reset();
    if (data.agent) setAgents((prev) => [...prev, data.agent].sort((a, b) => a.code.localeCompare(b.code)));
    setMsg(
      data.plancherSmigApplique || data.message
        ? data.message ||
            "Agent créé — salaire de base imposé au plancher SMIG × 1."
        : "Agent enregistré — salaire de base saisi sur la fiche."
    );
    router.refresh();
  }

  async function sauverFiche(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!fiche) return;
    setErreur("");
    setMsg("");
    if (alerteFicheSmig) {
      setErreur(
        `Enregistrement bloqué — ${alerteFicheSmig}. Plancher = SMIG × 1.`
      );
      return;
    }
    const fd = new FormData(e.currentTarget);
    const res = await fetch(`/api/rh/agents/${fiche.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nom: fd.get("nom"),
        typeAgent: fd.get("typeAgent"),
        matricule: fd.get("matricule") || null,
        telephone: fd.get("telephone") || null,
        fonction: fd.get("fonction") || null,
        departement: fd.get("departement") || null,
        baremeId: ficheBaremeId || null,
        salaireBaseJour: ficheBaseJour ? Number(ficheBaseJour) : null,
        salaireBaseMois: ficheBaseMois ? Number(ficheBaseMois) : null,
        indemniteLogement: Number(fd.get("indemniteLogement") || 0),
        indemniteTransport: Number(fd.get("indemniteTransport") || 0),
        joursOuvrablesDefaut: Number(fd.get("joursOuvrables") || 26),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Enregistrement fiche impossible.");
      return;
    }
    if (data.agent) {
      setAgents((prev) =>
        prev.map((a) => (a.id === data.agent.id ? data.agent : a))
      );
      setFicheBaseJour(data.agent.salaire_base_jour || "");
      setFicheBaseMois(data.agent.salaire_base_mois || "");
      setFicheBaremeId(data.agent.bareme_id || "");
    }
    setMsg(
      "Fiche enregistrée — salaire ≥ SMIG × 1 (barème coeff × SMIG et/ou saisie)."
    );
    router.refresh();
  }

  async function creerPaiement(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!beginSubmit(paiementLock)) return;
    const form = e.currentTarget;
    setErreur("");
    setMsg("");
    setBusyPaiement(true);
    try {
    const fd = new FormData(form);
    const res = await fetch("/api/rh/paiements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agentId: fd.get("agentId"),
        periode: fd.get("periode"),
        typeElement: fd.get("typeElement"),
        libelle: fd.get("libelle"),
        montant: Number(fd.get("montant")),
        datePrevue: fd.get("datePrevue") || null,
        notes: fd.get("notes") || null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Création paiement impossible.");
      return;
    }
    form.reset();
    setMsg("Élément de paiement préparé.");
    router.refresh();
    } finally {
      endSubmit(paiementLock, setBusyPaiement);
    }
  }

  async function changerStatut(id: string, next: RhStatut) {
    setErreur("");
    setMsg("");
    const res = await fetch(`/api/rh/paiements/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ statut: next }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Changement de statut impossible.");
      return;
    }
    setMsg(`Statut → ${RH_STATUT_LABELS[next]}.`);
    router.refresh();
  }

  async function comptabiliser(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!beginSubmit(comptaLock)) return;
    setErreur("");
    setMsg("");
    if (!selected.length) {
      setErreur("Sélectionnez au moins un paiement validé.");
      endSubmit(comptaLock);
      return;
    }
    setBusyCompta(true);
    try {
      const fd = new FormData(e.currentTarget);
      const res = await fetch("/api/rh/paiements/comptabiliser", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paiementIds: selected,
          compteChargeId: fd.get("compteChargeId"),
          compteReglementId: fd.get("compteReglementId"),
          dateEcriture: fd.get("dateEcriture"),
          journalCode: "OD",
          axeProjetId: fd.get("axeProjetId") || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Comptabilisation impossible.");
        return;
      }
      setSelected([]);
      setMsg(
        `Comptabilisé : ${data.paiements} paiement(s), total ${data.total}. Écriture n°${data.ecriture?.numero}.`
      );
      router.refresh();
    } finally {
      endSubmit(comptaLock, setBusyCompta);
    }
  }

  const defCharge = rhComptes.compteChargeSalairesId || "";
  const defReglement =
    rhComptes.compteSalairesAPayerId ||
    rhComptes.compteTresorerieSalairesId ||
    "";

  return (
    <>
      {erreur ? <p className="error no-print">{erreur}</p> : null}
      {msg ? <p className="okmsg no-print">{msg}</p> : null}

      <PaiementMoisPanel
        agents={agents}
        rhComptes={rhComptes}
        canWrite={canWrite}
        periodeInitiale={periode}
        smig={smig}
      />

      <div className="panel no-print">
        <h2>Paramètres RH</h2>
        <p className="muted" style={{ marginBottom: "0.55rem" }}>
          SMIG, barème (coefficients × SMIG) et références salariales se règlent
          dans le menu Paramètres.
        </p>
        {!smigOk ? (
          <p className="error">
            SMIG non défini — enregistrez-le avant d’appliquer un échelon ou de
            calculer un salaire de base depuis le barème.
          </p>
        ) : (
          <p className="okmsg" style={{ marginBottom: "0.55rem" }}>
            Plancher SMIG × 1 :{" "}
            {smig.montantMois != null
              ? `${money(smig.montantMois)} ${smig.devise}/mois`
              : `${money(smig.montantJourEffectif || 0)} ${smig.devise}/jour`}
            {smig.montantJourEffectif != null
              ? ` · ${money(smig.montantJourEffectif)} ${smig.devise}/jour`
              : ""}
            {smig.montantHeureEffectif != null
              ? ` · ${money(smig.montantHeureEffectif)} ${smig.devise}/h`
              : ""}
          </p>
        )}
        <Link className="btn secondary" href="/parametres-rh">
          Ouvrir Paramètres RH
        </Link>
      </div>

      <div className="panel no-print">
        <h2>Agents — fiches</h2>
        <p className="muted">
          Salaire de base = coefficient × SMIG (barème) + saisie manuelle sur
          fiche (évolutif). Le pointage s’applique sur le taux de la fiche pour
          le paiement.
        </p>
        <table className="table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Nom</th>
              <th>Fonction</th>
              <th>Base jour</th>
              <th>Base mois</th>
              <th>Statut</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {agents.length === 0 ? (
              <tr>
                <td colSpan={7} className="muted">
                  Aucun agent — créez le premier ci-dessous.
                </td>
              </tr>
            ) : (
              agents.map((a) => (
                <tr key={a.id}>
                  <td>{a.code}</td>
                  <td>{a.nom}</td>
                  <td>{a.fonction || "—"}</td>
                  <td>
                    {a.salaire_base_jour != null
                      ? money(Number(a.salaire_base_jour))
                      : "—"}
                  </td>
                  <td>
                    {a.salaire_base_mois != null
                      ? money(Number(a.salaire_base_mois))
                      : "—"}
                  </td>
                  <td>
                    {a.actif ? (
                      <span className="badge ok">Actif</span>
                    ) : (
                      <span className="badge warn">Inactif</span>
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => ouvrirFiche(a)}
                    >
                      Fiche / bulletin
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {canWrite ? (
          <form className="grid-form" onSubmit={creerAgent} style={{ marginTop: "0.75rem" }}>
            <label>
              Code
              <input name="code" required placeholder="AG001" />
            </label>
            <label>
              Nom complet
              <input name="nom" required placeholder="Nom Prénom" />
            </label>
            <label>
              Type
              <select name="typeAgent" defaultValue="agent">
                <option value="agent">Agent</option>
                <option value="fonctionnaire">Fonctionnaire</option>
              </select>
            </label>
            <label>
              Fonction
              <input name="fonction" placeholder="ex. Comptable" />
            </label>
            <label>
              Département
              <input name="departement" placeholder="ex. Finance" />
            </label>
            <label>
              Salaire base / jour
              <input
                name="salaireBaseJour"
                type="number"
                step="0.01"
                min="0"
                placeholder={
                  smigOk && smig.montantJourEffectif != null
                    ? `min ${smig.montantJourEffectif} (SMIG)`
                    : "≥ SMIG jour"
                }
              />
            </label>
            <label>
              Salaire base / mois
              <input
                name="salaireBaseMois"
                type="number"
                step="0.01"
                min="0"
                placeholder={
                  smigOk && smig.montantMois != null
                    ? `min ${smig.montantMois} (SMIG)`
                    : "≥ SMIG mois"
                }
              />
            </label>
            <label>
              Jours ouvrables (défaut)
              <input name="joursOuvrables" type="number" min="1" defaultValue={26} />
            </label>
            <label>
              Ind. logement
              <input name="indemniteLogement" type="number" step="0.01" min="0" defaultValue={0} />
            </label>
            <label>
              Ind. transport
              <input name="indemniteTransport" type="number" step="0.01" min="0" defaultValue={0} />
            </label>
            <label>
              Matricule
              <input name="matricule" />
            </label>
            <label>
              Téléphone
              <input name="telephone" />
            </label>
            <div className="actions">
              <button className="btn" type="submit">
                Ajouter l’agent
              </button>
            </div>
          </form>
        ) : null}
      </div>

      {fiche ? (
        <>
          <div className="panel no-print">
            <h2>
              Fiche — {fiche.code} · {fiche.nom}
            </h2>
            {canWrite ? (
              <form className="grid-form" onSubmit={sauverFiche}>
                <label>
                  Nom
                  <input name="nom" required defaultValue={fiche.nom} key={`n-${fiche.id}`} />
                </label>
                <label>
                  Type
                  <select name="typeAgent" defaultValue={fiche.type_agent} key={`t-${fiche.id}`}>
                    <option value="agent">Agent</option>
                    <option value="fonctionnaire">Fonctionnaire</option>
                  </select>
                </label>
                <label>
                  Fonction
                  <input name="fonction" defaultValue={fiche.fonction || ""} key={`f-${fiche.id}`} />
                </label>
                <label>
                  Département
                  <input name="departement" defaultValue={fiche.departement || ""} key={`d-${fiche.id}`} />
                </label>
                <label>
                  Échelon barème
                  <select
                    value={ficheBaremeId}
                    onChange={(e) => appliquerBaremeSurFiche(e.target.value)}
                  >
                    <option value="">— manuel seul —</option>
                    {bareme.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.classification}
                        {b.echelon}
                        {b.libelle ? ` — ${b.libelle}` : ""}
                        {b.coeff_smig != null
                          ? ` (${Number(b.coeff_smig)}× SMIG)`
                          : ""}
                      </option>
                    ))}
                  </select>
                </label>
                {alerteFicheSmig ? (
                  <p className="error" style={{ gridColumn: "1 / -1" }}>
                    Enregistrement impossible — {alerteFicheSmig}
                  </p>
                ) : null}
                <label>
                  Salaire base / jour
                  <input
                    name="salaireBaseJour"
                    type="number"
                    step="0.01"
                    min="0"
                    value={ficheBaseJour}
                    onChange={(e) => setFicheBaseJour(e.target.value)}
                  />
                </label>
                <label>
                  Salaire base / mois
                  <input
                    name="salaireBaseMois"
                    type="number"
                    step="0.01"
                    min="0"
                    value={ficheBaseMois}
                    onChange={(e) => setFicheBaseMois(e.target.value)}
                  />
                </label>
                <label>
                  Jours ouvrables
                  <input
                    name="joursOuvrables"
                    type="number"
                    min="1"
                    defaultValue={fiche.jours_ouvrables_defaut || 26}
                    key={`j-${fiche.id}`}
                  />
                </label>
                <label>
                  Ind. logement
                  <input
                    name="indemniteLogement"
                    type="number"
                    step="0.01"
                    defaultValue={fiche.indemnite_logement || "0"}
                    key={`il-${fiche.id}`}
                  />
                </label>
                <label>
                  Ind. transport
                  <input
                    name="indemniteTransport"
                    type="number"
                    step="0.01"
                    defaultValue={fiche.indemnite_transport || "0"}
                    key={`it-${fiche.id}`}
                  />
                </label>
                <label>
                  Matricule
                  <input name="matricule" defaultValue={fiche.matricule || ""} key={`m-${fiche.id}`} />
                </label>
                <label>
                  Téléphone
                  <input name="telephone" defaultValue={fiche.telephone || ""} key={`tel-${fiche.id}`} />
                </label>
                <div className="actions">
                  <button
                    className="btn"
                    type="submit"
                    disabled={!!alerteFicheSmig}
                    title={
                      alerteFicheSmig
                        ? "Corrigez le salaire de base (≥ SMIG × 1)"
                        : undefined
                    }
                  >
                    Enregistrer la fiche
                  </button>
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => setFicheId(null)}
                  >
                    Fermer
                  </button>
                </div>
              </form>
            ) : (
              <p className="muted">Lecture seule.</p>
            )}
          </div>

          {bulletin ? (
            <div className="panel etat-formel" id="bulletin-paie">
              <div className="no-print grid-form" style={{ marginBottom: "0.75rem" }}>
                <label>
                  Période bulletin
                  <input
                    type="month"
                    value={bulletinPeriode}
                    onChange={(e) => setBulletinPeriode(e.target.value)}
                  />
                </label>
                <label>
                  Jours pointés
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={joursPointes}
                    onChange={(e) => setJoursPointes(e.target.value)}
                    placeholder={String(bulletin.joursOuvrables)}
                  />
                </label>
                <div className="actions">
                  <button type="button" className="btn" onClick={printBulletin}>
                    Imprimer / PDF bulletin
                  </button>
                </div>
              </div>

              <div className="etat-formel-brand">
                DINAC · Bulletin de paie (modèle BP)
              </div>
              <h2>Bulletin de paie — {bulletin.periode}</h2>
              <p>
                <strong>{fiche.nom}</strong> ({fiche.code})
                {fiche.fonction ? ` · ${fiche.fonction}` : ""}
                {fiche.departement ? ` · ${fiche.departement}` : ""}
                {fiche.matricule ? ` · Mat. ${fiche.matricule}` : ""}
              </p>
              <p className="page-sub">
                Type :{" "}
                {RH_AGENT_TYPE_LABELS[
                  fiche.type_agent as keyof typeof RH_AGENT_TYPE_LABELS
                ] || fiche.type_agent}{" "}
                · Pointage {bulletin.joursPointes} / {bulletin.joursOuvrables}{" "}
                jours · Base jour {money(bulletin.salaireBaseJour)} · Base mois{" "}
                {money(bulletin.salaireBaseMois)}
              </p>
              <table className="table">
                <thead>
                  <tr>
                    <th>Gains</th>
                    <th className="num">Montant</th>
                  </tr>
                </thead>
                <tbody>
                  {bulletin.lignesGain.map((l) => (
                    <tr key={l.libelle}>
                      <td>{l.libelle}</td>
                      <td className="num">{money(l.montant)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td>
                      <strong>Brut</strong>
                    </td>
                    <td className="num">
                      <strong>{money(bulletin.brut)}</strong>
                    </td>
                  </tr>
                </tbody>
              </table>
              <table className="table" style={{ marginTop: "0.75rem" }}>
                <thead>
                  <tr>
                    <th>Retenues</th>
                    <th className="num">Montant</th>
                  </tr>
                </thead>
                <tbody>
                  {bulletin.lignesRetenue.map((l) => (
                    <tr key={l.libelle}>
                      <td>{l.libelle}</td>
                      <td className="num">{money(l.montant)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td>Base imposable</td>
                    <td className="num">{money(bulletin.baseImposable)}</td>
                  </tr>
                  <tr>
                    <td>
                      <strong>Net à payer</strong>
                    </td>
                    <td className="num">
                      <strong>{money(bulletin.netAPayer)}</strong>
                    </td>
                  </tr>
                </tbody>
              </table>
              <p className="etat-formel-foot">{bulletin.note}</p>
            </div>
          ) : null}
        </>
      ) : null}

      <div className="panel no-print">
        <h2>File finances — ordres à payer</h2>
        <p className="muted">
          Lignes au statut <strong>Validé</strong> = ordre reçu des RH, à
          comptabiliser (OD / banque). Les ordres masse arrivent déjà validés.
        </p>
        <form className="grid-form" method="get" style={{ marginBottom: "0.75rem" }}>
          <label>
            Période
            <input name="periode" defaultValue={periode} placeholder="AAAA-MM" />
          </label>
          <label>
            Statut
            <select name="statut" defaultValue={statut}>
              <option value="">Tous</option>
              {Object.entries(RH_STATUT_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <div className="actions">
            <button className="btn secondary" type="submit">
              Filtrer
            </button>
            <Link className="btn secondary" href="/rh">
              Réinitialiser
            </Link>
          </div>
        </form>

        <table className="table">
          <thead>
            <tr>
              {canWrite ? <th></th> : null}
              <th>Période</th>
              <th>Agent</th>
              <th>Type</th>
              <th>Libellé</th>
              <th>Montant</th>
              <th>Statut</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paiements.length === 0 ? (
              <tr>
                <td colSpan={canWrite ? 8 : 7} className="muted">
                  Aucun élément pour ces filtres.
                </td>
              </tr>
            ) : (
              paiements.map((p) => (
                <tr key={p.id}>
                  {canWrite ? (
                    <td>
                      <input
                        type="checkbox"
                        disabled={p.statut !== "valide" || !!p.ecriture_id}
                        checked={selected.includes(p.id)}
                        onChange={() => toggle(p.id)}
                      />
                    </td>
                  ) : null}
                  <td>{p.periode}</td>
                  <td>
                    {p.agent_code} — {p.agent_nom}
                  </td>
                  <td>
                    {RH_ELEMENT_TYPE_LABELS[
                      p.type_element as keyof typeof RH_ELEMENT_TYPE_LABELS
                    ] || p.type_element}
                  </td>
                  <td>{p.libelle}</td>
                  <td>{Number(p.montant).toLocaleString("fr-FR")}</td>
                  <td>
                    <span
                      className={`badge ${
                        p.statut === "paye"
                          ? "ok"
                          : p.statut === "annule"
                            ? "warn"
                            : ""
                      }`}
                    >
                      {RH_STATUT_LABELS[p.statut as RhStatut] || p.statut}
                    </span>
                    {p.ecriture_id ? (
                      <>
                        {" "}
                        <Link href={`/ecritures/${p.ecriture_id}`}>écriture</Link>
                      </>
                    ) : null}
                  </td>
                  <td>
                    {canWrite && p.statut === "prepare" ? (
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => changerStatut(p.id, "valide")}
                      >
                        Valider
                      </button>
                    ) : null}
                    {canWrite && p.statut === "valide" && !p.ecriture_id ? (
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => changerStatut(p.id, "paye")}
                      >
                        Marquer payé
                      </button>
                    ) : null}
                    {canWrite &&
                    (p.statut === "prepare" || p.statut === "valide") ? (
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => changerStatut(p.id, "annule")}
                      >
                        Annuler
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => {
                        const a = agents.find((x) => x.id === p.agent_id);
                        if (a) ouvrirFiche(a);
                        else setFicheId(p.agent_id);
                        setBulletinPeriode(p.periode);
                      }}
                    >
                      Bulletin
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {canWrite ? (
          <>
            <h3 style={{ marginTop: "1rem" }}>
              Élément ponctuel (hors ordre masse)
            </h3>
            <p className="muted">
              Préférez « Paiement du mois » ci-dessus. Ici : prime / exception —
              le montant se préremplit depuis la fiche si type Salaire.
            </p>
            <form className="grid-form" onSubmit={creerPaiement}>
              <label>
                Agent
                <select
                  name="agentId"
                  required
                  defaultValue=""
                  onChange={(e) => {
                    const a = actifs.find((x) => x.id === e.target.value);
                    if (!a) return;
                    const form = e.currentTarget.form;
                    if (!form) return;
                    const per =
                      (form.elements.namedItem("periode") as HTMLInputElement)
                        ?.value || currentPeriode();
                    const net = calculerBulletin({
                      agent: agentNums(a),
                      periode: per,
                      joursPointes: a.jours_ouvrables_defaut || 26,
                    }).netAPayer;
                    const lib = form.elements.namedItem(
                      "libelle"
                    ) as HTMLInputElement;
                    const mont = form.elements.namedItem(
                      "montant"
                    ) as HTMLInputElement;
                    const typ = form.elements.namedItem(
                      "typeElement"
                    ) as HTMLSelectElement;
                    if (typ?.value === "salaire") {
                      if (lib && !lib.value) lib.value = `Salaire ${per}`;
                      if (mont && net > 0) mont.value = String(net);
                    }
                  }}
                >
                  <option value="" disabled>
                    Choisir…
                  </option>
                  {actifs.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.nom}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Période
                <input
                  name="periode"
                  required
                  defaultValue={currentPeriode()}
                  placeholder="AAAA-MM"
                />
              </label>
              <label>
                Type
                <select name="typeElement" defaultValue="salaire">
                  <option value="salaire">Salaire</option>
                  <option value="prime">Prime</option>
                  <option value="autre">Autre</option>
                </select>
              </label>
              <label>
                Libellé
                <input name="libelle" required placeholder="Salaire novembre" />
              </label>
              <label>
                Montant
                <input
                  name="montant"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                />
              </label>
              <label>
                Date prévue
                <input name="datePrevue" type="date" />
              </label>
              <label>
                Notes
                <input name="notes" placeholder="optionnel" />
              </label>
              <div className="actions">
                <button className="btn" type="submit" disabled={busyPaiement}>
                  {busyPaiement ? "Préparation…" : "Préparer"}
                </button>
              </div>
            </form>

            <h3 style={{ marginTop: "1rem" }}>
              Comptabiliser la sélection (validés)
            </h3>
            <form className="grid-form" onSubmit={comptabiliser}>
              <label>
                Compte de charge (débit)
                <select
                  name="compteChargeId"
                  required
                  defaultValue={
                    charges.some((c) => c.id === defCharge) ? defCharge : ""
                  }
                >
                  <option value="" disabled>
                    Choisir…
                  </option>
                  {charges.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.numero} — {c.libelle}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Compte de règlement (crédit)
                <select
                  name="compteReglementId"
                  required
                  defaultValue={
                    reglements.some((c) => c.id === defReglement)
                      ? defReglement
                      : ""
                  }
                >
                  <option value="" disabled>
                    Choisir…
                  </option>
                  {reglements.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.numero} — {c.libelle}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Date d’écriture
                <input
                  name="dateEcriture"
                  type="date"
                  required
                  defaultValue={todayIso()}
                />
              </label>
              {axesProjet.length > 0 ? (
                <label>
                  Axe projet
                  <select
                    name="axeProjetId"
                    required
                    defaultValue={axesProjet[0]?.id || ""}
                  >
                    {axesProjet.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} — {a.libelle}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <div className="actions">
                <button
                  className="btn"
                  type="submit"
                  disabled={!selected.length || busyCompta}
                >
                  {busyCompta
                    ? "Comptabilisation…"
                    : `Comptabiliser (${selected.length})`}
                </button>
              </div>
            </form>
          </>
        ) : null}
      </div>
    </>
  );
}
