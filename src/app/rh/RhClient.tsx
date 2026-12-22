"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  RH_ELEMENT_TYPE_LABELS,
  RH_STATUT_LABELS,
  calculerBulletin,
  type RhBulletinLigne,
  type RhStatut,
} from "@/lib/rh";
import { libelleAffectationPersonnel } from "@/lib/rh-personnel";
import {
  alerteSousSmig,
  isSmigDefined,
  salairesDepuisCoeff,
  type RhSmig,
} from "@/lib/rh-smig";
import { beginSubmit, endSubmit } from "@/lib/submit-guard";
import { formatMontantDevise, formatPaireMontants, normalizeDevise } from "@/lib/currency";
import { equivalentUsdAuTauxVente } from "@/lib/rh-paie-rdc";
import { journalLibelleAvecCode } from "@/lib/saisie-journal";
import { ThTri, useTriTableau } from "@/components/TriTableau";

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
  devise?: string | null;
  axe_projet_id?: string | null;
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
  devise?: string | null;
  axe_projet_id?: string | null;
  projet_libelle?: string | null;
};

function affectationFiche(
  projetId: string | null | undefined,
  axes: Axe[],
  projetLibelle?: string | null
) {
  if (projetLibelle) return libelleAffectationPersonnel(projetLibelle);
  const projet = axes.find((a) => a.id === projetId);
  return libelleAffectationPersonnel(
    projet ? `${projet.code} — ${projet.libelle}` : ""
  );
}

type Compte = { id: string; numero: string; libelle: string };
type Axe = { id: string; code: string; libelle: string; type_axe: string };
type EcritureJournal = {
  id: string;
  numero: number;
  date_ecriture: string;
  libelle: string;
  journal: string;
};

function currentPeriode() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function money(v: number, devise?: string | null) {
  return formatMontantDevise(v, normalizeDevise(devise || "CDF"));
}

function TableauBulletin({
  titre,
  lignes,
  devise,
  extraLibelle,
  extraMontant,
  totalLibelle,
  totalMontant,
  style,
}: {
  titre: string;
  lignes: RhBulletinLigne[];
  devise?: string | null;
  extraLibelle?: string;
  extraMontant?: number;
  totalLibelle: string;
  totalMontant: number;
  style?: { marginTop?: string };
}) {
  const tri = useTriTableau(
    lignes,
    (l, cle) => {
      switch (cle) {
        case "libelle":
          return l.libelle;
        case "montant":
          return l.montant;
        default:
          return "";
      }
    },
    { montant: "nombre" }
  );
  return (
    <table className="table" style={style}>
      <thead>
        <tr>
          <ThTri cle="libelle" tri={tri.tri} onTri={tri.changerTri}>
            {titre}
          </ThTri>
          <ThTri
            cle="montant"
            tri={tri.tri}
            onTri={tri.changerTri}
            className="num"
          >
            Montant
          </ThTri>
        </tr>
      </thead>
      <tbody>
        {tri.lignesTriees.map((l) => (
          <tr key={l.libelle}>
            <td>{l.libelle}</td>
            <td className="num">{money(l.montant, devise)}</td>
          </tr>
        ))}
        {extraLibelle != null && extraMontant != null ? (
          <tr>
            <td>{extraLibelle}</td>
            <td className="num">{money(extraMontant, devise)}</td>
          </tr>
        ) : null}
        <tr>
          <td>
            <strong>{totalLibelle}</strong>
          </td>
          <td className="num">
            <strong>{money(totalMontant, devise)}</strong>
          </td>
        </tr>
      </tbody>
    </table>
  );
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
  axes = [],
  bareme: initialBareme,
  smig,
  tauxVenteUsd,
  periode,
  statut,
  initialAgentId,
  canWrite,
  canValidate = false,
}: {
  agents: Agent[];
  paiements: Paiement[];
  comptes: Compte[];
  axes?: Axe[];
  bareme: BaremeEchelon[];
  smig: RhSmig;
  tauxVenteUsd: number | null;
  periode: string;
  statut: string;
  initialAgentId?: string;
  canWrite: boolean;
  canValidate?: boolean;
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
  const [ecrituresJournal, setEcrituresJournal] = useState<EcritureJournal[]>(
    []
  );

  useEffect(() => {
    if (!canWrite) return;
    let cancelled = false;
    fetch("/api/ecritures")
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const rows = Array.isArray(data?.ecritures) ? data.ecritures : [];
        setEcrituresJournal(
          rows.map((e: EcritureJournal) => ({
            id: String(e.id),
            numero: Number(e.numero),
            date_ecriture: String(e.date_ecriture || ""),
            libelle: String(e.libelle || ""),
            journal: String(e.journal || ""),
          }))
        );
      })
      .catch(() => {
        if (!cancelled) setEcrituresJournal([]);
      });
    return () => {
      cancelled = true;
    };
  }, [canWrite, paiements]);

  const actifs = useMemo(() => agents.filter((a) => a.actif), [agents]);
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
    const deviseFiche = fiche?.devise === "USD" ? "USD" : "CDF";
    const deviseSmig = smig.devise === "USD" ? "USD" : "CDF";
    if (deviseFiche !== deviseSmig) return null;
    return alerteSousSmig({
      baseJour: ficheBaseJour ? Number(ficheBaseJour) : null,
      baseMois: ficheBaseMois ? Number(ficheBaseMois) : null,
      smig,
    });
  }, [fiche, ficheBaseJour, ficheBaseMois, smig, smigOk]);

  const triAgents = useTriTableau(
    agents,
    (a, cle) => {
      switch (cle) {
        case "code":
          return a.code;
        case "nom":
          return a.nom;
        case "fonction":
          return a.fonction || "";
        case "affectation":
          return affectationFiche(a.axe_projet_id, axes);
        case "baseJour":
          return Number(a.salaire_base_jour || 0);
        case "baseMois":
          return Number(a.salaire_base_mois || 0);
        case "statut":
          return a.actif;
        default:
          return "";
      }
    },
    { baseJour: "nombre", baseMois: "nombre" }
  );
  const triPaiements = useTriTableau(
    paiements,
    (p, cle) => {
      switch (cle) {
        case "periode":
          return p.periode;
        case "agent":
          return `${p.agent_code} ${p.agent_nom}`;
        case "affectation":
          return affectationFiche(p.axe_projet_id, axes, p.projet_libelle);
        case "type":
          return (
            RH_ELEMENT_TYPE_LABELS[
              p.type_element as keyof typeof RH_ELEMENT_TYPE_LABELS
            ] || p.type_element
          );
        case "libelle":
          return p.libelle;
        case "montant":
          return Number(p.montant || 0);
        case "statut":
          return RH_STATUT_LABELS[p.statut as RhStatut] || p.statut;
        default:
          return "";
      }
    },
    { montant: "nombre" }
  );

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
    const res = await fetch("/api/rh/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: fd.get("code"),
        nom: fd.get("nom"),
        typeAgent: "agent",
        matricule: fd.get("matricule") || null,
        telephone: fd.get("telephone") || null,
        fonction: fd.get("fonction") || null,
        departement: fd.get("departement") || null,
        axeProjetId: fd.get("axeProjetId") || null,
        salaireBaseJour: fd.get("salaireBaseJour") || null,
        salaireBaseMois: fd.get("salaireBaseMois") || null,
        indemniteLogement: fd.get("indemniteLogement") || 0,
        indemniteTransport: fd.get("indemniteTransport") || 0,
        joursOuvrablesDefaut: fd.get("joursOuvrables") || 26,
        devise: fd.get("devise") || "USD",
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Création de la fiche impossible.");
      return;
    }
    form.reset();
    if (data.agent) setAgents((prev) => [...prev, data.agent].sort((a, b) => a.code.localeCompare(b.code)));
    setMsg("Personnel enregistré — salaire de base saisi sur la fiche.");
    router.refresh();
  }

  async function sauverFiche(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!fiche) return;
    setErreur("");
    setMsg("");
    const fd = new FormData(e.currentTarget);
    const res = await fetch(`/api/rh/agents/${fiche.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nom: fd.get("nom"),
        matricule: fd.get("matricule") || null,
        telephone: fd.get("telephone") || null,
        fonction: fd.get("fonction") || null,
        departement: fd.get("departement") || null,
        axeProjetId: fd.get("axeProjetId") || null,
        baremeId: ficheBaremeId || null,
        salaireBaseJour: ficheBaseJour ? Number(ficheBaseJour) : null,
        salaireBaseMois: ficheBaseMois ? Number(ficheBaseMois) : null,
        indemniteLogement: Number(fd.get("indemniteLogement") || 0),
        indemniteTransport: Number(fd.get("indemniteTransport") || 0),
        joursOuvrablesDefaut: Number(fd.get("joursOuvrables") || 26),
        devise: fd.get("devise") || fiche.devise || "CDF",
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
    if (data.alerteSousSmig) {
      setErreur(String(data.alerteSousSmig));
    }
    setMsg(
      "Fiche enregistrée — salaire = barème (coeff × SMIG) et/ou saisie manuelle. Le pointage s’applique sur ce taux."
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

  async function lierEcriture(e: FormEvent<HTMLFormElement>) {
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
      const res = await fetch("/api/rh/paiements/lier-ecriture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paiementIds: selected,
          ecritureId: String(fd.get("ecritureId") || "").trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Liaison impossible.");
        return;
      }
      setSelected([]);
      setMsg(
        `Lié : ${data.paiements} paiement(s), total ${data.total}. Écriture n°${data.ecriture?.numero}.`
      );
      router.refresh();
    } finally {
      endSubmit(comptaLock, setBusyCompta);
    }
  }

  return (
    <>
      {erreur ? <p className="error no-print">{erreur}</p> : null}
      {msg ? <p className="okmsg no-print">{msg}</p> : null}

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
        ) : null}
        <p className="okmsg" style={{ marginBottom: "0.55rem" }}>
          SMIG enregistré en CDF :{" "}
          {formatPaireMontants(
            equivalentUsdAuTauxVente(smig.montantMois ?? 0, tauxVenteUsd) ?? 0,
            smig.montantMois ?? 0
          )}
          /mois
          {tauxVenteUsd != null && tauxVenteUsd > 0
            ? ` · taux de vente USD ${tauxVenteUsd.toLocaleString("fr-FR")} CDF pour 1 USD`
            : " · taux de vente USD absent"}
        </p>
        <Link className="btn secondary" href="/parametres-rh">
          Ouvrir Paramètres RH
        </Link>
      </div>

      <div className="panel no-print">
        <h2>Personnel — fiches</h2>
        <p className="muted">
          Salaire de base = coefficient × SMIG (barème) + saisie manuelle sur
          fiche (évolutif). Le pointage s’applique sur le taux de la fiche pour
          le paiement.
        </p>
        <table className="table">
          <thead>
            <tr>
              <ThTri cle="code" tri={triAgents.tri} onTri={triAgents.changerTri}>
                Code
              </ThTri>
              <ThTri cle="nom" tri={triAgents.tri} onTri={triAgents.changerTri}>
                Nom
              </ThTri>
              <ThTri
                cle="fonction"
                tri={triAgents.tri}
                onTri={triAgents.changerTri}
              >
                Fonction
              </ThTri>
              <ThTri
                cle="affectation"
                tri={triAgents.tri}
                onTri={triAgents.changerTri}
              >
                Affectation
              </ThTri>
              <ThTri
                cle="baseJour"
                tri={triAgents.tri}
                onTri={triAgents.changerTri}
              >
                Base jour
              </ThTri>
              <ThTri
                cle="baseMois"
                tri={triAgents.tri}
                onTri={triAgents.changerTri}
              >
                Base mois
              </ThTri>
              <ThTri
                cle="statut"
                tri={triAgents.tri}
                onTri={triAgents.changerTri}
              >
                Statut
              </ThTri>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {agents.length === 0 ? (
              <tr>
                <td colSpan={8} className="muted">
                  Aucun personnel — créez la première fiche ci-dessous.
                </td>
              </tr>
            ) : (
              triAgents.lignesTriees.map((a) => (
                <tr key={a.id}>
                  <td>{a.code}</td>
                  <td>{a.nom}</td>
                  <td>{a.fonction || "—"}</td>
                  <td>{affectationFiche(a.axe_projet_id, axes)}</td>
                  <td>
                    {a.salaire_base_jour != null
                      ? money(Number(a.salaire_base_jour), a.devise || smig.devise)
                      : "—"}
                  </td>
                  <td>
                    {a.salaire_base_mois != null
                      ? money(Number(a.salaire_base_mois), a.devise || smig.devise)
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
              Fonction
              <input name="fonction" placeholder="ex. Comptable" />
            </label>
            <label>
              Département
              <input name="departement" placeholder="ex. Finance" />
            </label>
            <label>
              Affectation
              <select name="axeProjetId" defaultValue="">
                <option value="">Personnel de l’organisation</option>
                {axes
                  .filter((a) => a.type_axe === "projet")
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.libelle}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Salaire base / jour
              <input name="salaireBaseJour" type="number" step="0.01" min="0" placeholder="manuel" />
            </label>
            <label>
              Salaire base / mois
              <input name="salaireBaseMois" type="number" step="0.01" min="0" placeholder="manuel" />
            </label>
            <label>
              Devise de paie
              <select name="devise" defaultValue="USD">
                <option value="USD">USD</option>
                <option value="CDF">CDF</option>
              </select>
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
                Ajouter le personnel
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
                  Fonction
                  <input name="fonction" defaultValue={fiche.fonction || ""} key={`f-${fiche.id}`} />
                </label>
                <label>
                  Département
                  <input name="departement" defaultValue={fiche.departement || ""} key={`d-${fiche.id}`} />
                </label>
                <label>
                  Affectation
                  <select
                    name="axeProjetId"
                    defaultValue={fiche.axe_projet_id || ""}
                    key={`p-${fiche.id}`}
                  >
                    <option value="">Personnel de l’organisation</option>
                    {axes
                      .filter((a) => a.type_axe === "projet")
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code} — {a.libelle}
                        </option>
                      ))}
                  </select>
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
                    Sous SMIG : {alerteFicheSmig}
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
                  Devise de paie
                  <select name="devise" defaultValue={fiche.devise === "USD" ? "USD" : "CDF"} key={`dev-${fiche.id}`}>
                    <option value="USD">USD</option>
                    <option value="CDF">CDF</option>
                  </select>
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
                  <button className="btn" type="submit">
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
                {affectationFiche(fiche.axe_projet_id, axes)}{" "}
                · Pointage {bulletin.joursPointes} / {bulletin.joursOuvrables}{" "}
                jours · Base jour{" "}
                {money(bulletin.salaireBaseJour, fiche.devise || smig.devise)} · Base mois{" "}
                {money(bulletin.salaireBaseMois, fiche.devise || smig.devise)}
              </p>
              <TableauBulletin
                titre="Gains"
                lignes={bulletin.lignesGain}
                devise={fiche.devise || smig.devise}
                totalLibelle="Brut"
                totalMontant={bulletin.brut}
              />
              <TableauBulletin
                titre="Retenues"
                lignes={bulletin.lignesRetenue}
                devise={fiche.devise || smig.devise}
                extraLibelle="Base imposable"
                extraMontant={bulletin.baseImposable}
                totalLibelle="Net à payer"
                totalMontant={bulletin.netAPayer}
                style={{ marginTop: "0.75rem" }}
              />
              <p className="etat-formel-foot">
                {bulletin.note} Le bulletin validé se réédite tel quel depuis
                Paie du mois.
              </p>
            </div>
          ) : null}
        </>
      ) : null}

      <div className="panel no-print">
        <h2>Préparation des paiements</h2>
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
              <ThTri
                cle="periode"
                tri={triPaiements.tri}
                onTri={triPaiements.changerTri}
              >
                Période
              </ThTri>
              <ThTri
                cle="agent"
                tri={triPaiements.tri}
                onTri={triPaiements.changerTri}
              >
                Personnel
              </ThTri>
              <ThTri
                cle="affectation"
                tri={triPaiements.tri}
                onTri={triPaiements.changerTri}
              >
                Affectation
              </ThTri>
              <ThTri
                cle="type"
                tri={triPaiements.tri}
                onTri={triPaiements.changerTri}
              >
                Type
              </ThTri>
              <ThTri
                cle="libelle"
                tri={triPaiements.tri}
                onTri={triPaiements.changerTri}
              >
                Libellé
              </ThTri>
              <ThTri
                cle="montant"
                tri={triPaiements.tri}
                onTri={triPaiements.changerTri}
              >
                Montant
              </ThTri>
              <ThTri
                cle="statut"
                tri={triPaiements.tri}
                onTri={triPaiements.changerTri}
              >
                Statut
              </ThTri>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paiements.length === 0 ? (
              <tr>
                <td colSpan={canWrite ? 9 : 8} className="muted">
                  Aucun élément pour ces filtres.
                </td>
              </tr>
            ) : (
              triPaiements.lignesTriees.map((p) => (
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
                  <td>{affectationFiche(p.axe_projet_id, axes, p.projet_libelle)}</td>
                  <td>
                    {RH_ELEMENT_TYPE_LABELS[
                      p.type_element as keyof typeof RH_ELEMENT_TYPE_LABELS
                    ] || p.type_element}
                  </td>
                  <td>{p.libelle}</td>
                  <td>{money(Number(p.montant), p.devise || "USD")}</td>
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
                    {canValidate && p.statut === "prepare" ? (
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => changerStatut(p.id, "valide")}
                      >
                        Valider
                      </button>
                    ) : null}
                    {p.statut === "valide" && !p.ecriture_id ? (
                      <span className="muted">Paiement par liaison d’écriture</span>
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
            <h3 style={{ marginTop: "1rem" }}>Nouvel élément</h3>
            <form className="grid-form" onSubmit={creerPaiement}>
              <label>
                Personnel
                <select name="agentId" required defaultValue="">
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
                <select name="typeElement" defaultValue="prime">
                  <option value="prime">Prime</option>
                  <option value="autre">Autre</option>
                  <option value="acompte">Acompte</option>
                  <option value="rappel">Rappel</option>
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

            {canValidate ? (
              <>
                <h3 style={{ marginTop: "1rem" }}>
                  Lier la sélection à une écriture du journal
                </h3>
                <p className="muted">
                  Le préparateur prépare le paiement. L’ordonnateur ou le validateur
                  le valide, puis lie une écriture de trésorerie déjà dans le journal.
                  L’écriture se saisit uniquement dans{" "}
                  <Link href="/saisie-assistee">Saisie des écritures</Link>
                  {" "}
                  — <strong>Sorties de trésorerie</strong>, opération{" "}
                  <strong>Paiement</strong> :
                  taxes calculées en CDF, paiement proposé en USD au taux de
                  vente USD du jour. Un paiement seulement en USD arrondi est
                  refusé par le journal. Le résidu CDF doit sortir avec l’USD.
                  Les positions 478 équilibrent alors chaque devise native, sans
                  contrevaleur fictive. La saisie du journal applique encore le
                  taux direction, pas le taux de vente : cette RH ne poste pas. L’ordonnateur et le
                  validateur posent et lient le paiement. Le préparateur ne le
                  fait pas. La pièce de projet porte le projet de la fiche. La
                  pièce du personnel de l’organisation reste sans projet. La
                  ligne et la devise du salaire restent obligatoires, ou les deux
                  devises en cas de paiement mixte.
                </p>
                <form className="grid-form" onSubmit={lierEcriture}>
                  <label>
                    Écriture déjà saisie dans le journal
                    <select name="ecritureId" required defaultValue="">
                      <option value="" disabled>
                        Choisir une pièce…
                      </option>
                      {ecrituresJournal.map((e) => (
                        <option key={e.id} value={e.id}>
                          {journalLibelleAvecCode(e.journal)} n°{e.numero} · {e.date_ecriture} — {e.libelle}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="actions">
                    <button
                      className="btn"
                      type="submit"
                      disabled={!selected.length || busyCompta}
                    >
                      {busyCompta
                        ? "Liaison…"
                        : `Lier l’écriture (${selected.length})`}
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <p className="muted">
                Le préparateur prépare le paiement. La validation et la liaison
                de l’écriture sont faites par l’ordonnateur ou le validateur.
              </p>
            )}
          </>
        ) : null}
      </div>
    </>
  );
}
